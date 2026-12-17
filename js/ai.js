/* Local AI: detect engines installed on this PC and turn a story idea into a structured script. */
(function (global) {
'use strict';
const { smartFetch } = Net;

const TARGETS = [
  { name: 'Ollama',          type: 'ollama', base: 'http://localhost:11434', path: '/api/tags' },
  { name: 'LM Studio',       type: 'openai', base: 'http://localhost:1234',  path: '/v1/models' },
  { name: 'llama.cpp',       type: 'openai', base: 'http://localhost:8080',  path: '/v1/models' },
  { name: 'KoboldCpp',       type: 'openai', base: 'http://localhost:5001',  path: '/v1/models' },
  { name: 'text-gen-webui',  type: 'openai', base: 'http://localhost:5000',  path: '/v1/models' },
  { name: 'Jan',             type: 'openai', base: 'http://localhost:1337',  path: '/v1/models' },
  { name: 'GPT4All',         type: 'openai', base: 'http://localhost:4891',  path: '/v1/models' }
];

const norm = b => b.replace(/\/+$/, '').replace(/\/v1$/, '');

async function probe(t, key) {
  try {
    const r = await smartFetch(norm(t.base) + t.path, { signal: AbortSignal.timeout(1800), headers: key ? { Authorization: 'Bearer ' + key } : {} });
    if (!r.ok) return [];
    const j = await r.json();
    const names = t.type === 'ollama' ? (j.models || []).map(m => m.name) : (j.data || []).map(m => m.id);
    return names.filter(n => !/embed|rerank|whisper|tts/i.test(n)).map(n => ({ label: `${t.name}: ${n}`, type: t.type, base: t.base, model: n }));
  } catch (e) { return []; }
}
async function scan() { return (await Promise.all(TARGETS.map(t => probe(t)))).flat(); }

function buildMessages(S) {
  const n = +S.nScenes, words = Math.max(8, Math.round(S.targetSec / n * 2.3));
  const sys =
`You are an award-winning screenwriter for short AI-made videos. Reply with ONE valid JSON object and nothing else (no markdown fences, no commentary).
Schema:
{"title":"short catchy video title","subtitle":"one short line","end_text":"short closing line","scenes":[{"narration":"...","caption":"...","icon":"one emoji","bg":"aurora|flow|particles|geometric|waves|grid|bokeh|stars|rays|matrix"}]}
Rules:
- Write title, subtitle, end_text, narration and caption in ${S.lang}.
- Exactly ${n} scenes. Each narration is about ${words} words, natural spoken language for a voice-over, no stage directions, no scene numbers, no emojis inside the text.
- caption is a punchy on-screen phrase of at most 8 words in the same language.
- icon is a single emoji that matches the scene.
- bg is the visual mood that fits the scene (aurora=dreamy, waves=calm or sea, grid=tech or retro, stars=night or wonder, particles=hope, geometric=ideas, bokeh=warm city lights, rays=triumph or faith, matrix=hacking or data, flow=energy).
- Video type: ${S.genre}. Tone: ${S.tone}. The story must have a clear hook in scene 1 and a satisfying ending in the last scene.`;
  const noThink = '';
  return [{ role: 'system', content: sys }, { role: 'user', content: `Story idea:\n${S.story}\n\nWrite the JSON now.` }];
}

async function generate(pick, messages, onTok, signal) {
  const base = norm(pick.base);
  const isQwen3 = /qwen3/i.test(pick.model || '');
  if (isQwen3) messages = messages.map((m, i) => i === messages.length - 1 ? { ...m, content: m.content + ' /no_think' } : m);
  let out = '';
  const headers = { 'Content-Type': 'application/json' };
  if (pick.key) headers.Authorization = 'Bearer ' + pick.key;
  let r;
  if (pick.type === 'ollama') {
    r = await smartFetch(base + '/api/chat', { method: 'POST', headers, signal, body: JSON.stringify({ model: pick.model, messages, stream: true, format: 'json', options: { temperature: .8, num_ctx: 8192 } }) });
  } else {
    r = await smartFetch(base + '/v1/chat/completions', { method: 'POST', headers, signal, body: JSON.stringify({ model: pick.model, messages, stream: true, temperature: .8, max_tokens: 4096 }) });
  }
  if (!r.ok) throw new Error(`AI server answered ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '';
  for (;;) {
    const { done, value } = await rd.read(); if (done) break;
    buf += dec.decode(value, { stream: true });
    let k; while ((k = buf.indexOf('\n')) >= 0) {
      let line = buf.slice(0, k).trim(); buf = buf.slice(k + 1);
      if (!line) continue;
      if (line.startsWith('data:')) line = line.slice(5).trim();
      if (line === '[DONE]') continue;
      try {
        const j = JSON.parse(line);
        const piece = pick.type === 'ollama' ? (j.message && j.message.content) : (j.choices && j.choices[0] && j.choices[0].delta && j.choices[0].delta.content);
        if (piece) { out += piece; onTok && onTok(out.length); }
      } catch (e) { /* partial line */ }
    }
  }
  return out;
}

function parse(text, S) {
  text = text.replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/```json|```/gi, '');
  const a = text.indexOf('{'), b = text.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  let j = null, s = text.slice(a, b + 1);
  try { j = JSON.parse(s); } catch (e) {
    try { j = JSON.parse(s.replace(/,\s*([}\]])/g, '$1').replace(/[\u201C\u201D]/g, '"')); } catch (e2) { return null; }
  }
  const arr = j.scenes || j.Scenes || [];
  if (!Array.isArray(arr) || !arr.length) return null;
  const scenes = arr.map(x => ({
    narration: String(x.narration || x.text || x.voiceover || '').trim(),
    caption: String(x.caption || '').trim(),
    icon: String(x.icon || x.emoji || '').trim(),
    aiBg: String(x.bg || '').trim().toLowerCase()
  })).filter(x => x.narration);
  if (!scenes.length) return null;
  return { title: String(j.title || ''), subtitle: String(j.subtitle || ''), end_text: String(j.end_text || j.outro || ''), scenes };
}

/* No AI? Split the user's own text into scenes. */
function splitText(text, n) {
  const sentences = text.replace(/\r/g, '').split(/(?<=[।.!?\u061F])\s+|\n+/).map(s => s.trim()).filter(Boolean);
  if (!sentences.length) return [];
  const per = Math.max(1, Math.ceil(sentences.length / Math.min(n, sentences.length)));
  const out = [];
  for (let i = 0; i < sentences.length; i += per) out.push({ narration: sentences.slice(i, i + per).join(' '), caption: '', icon: '', aiBg: '' });
  return out;
}

global.AI = { scan, buildMessages, generate, parse, splitText, norm };
})(window);

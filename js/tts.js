/* Voice generation: Cartesia (documented REST API) and a configurable Vosu endpoint. */
(function (global) {
'use strict';
const { smartFetch } = Net;
const CARTESIA_VERSION = '2026-03-01';

async function cartesia(text, o) {
  if (!o.key) throw new Error('Cartesia API key is missing');
  if (!o.voice) throw new Error('Pick or paste a Cartesia voice ID first');
  const body = {
    model_id: o.model || 'sonic-3.5', transcript: text,
    voice: { mode: 'id', id: o.voice }, language: o.lang || 'bn',
    output_format: { container: 'wav', encoding: 'pcm_s16le', sample_rate: 44100 }
  };
  if (o.speed && Math.abs(o.speed - 1) > .01) body.generation_config = { speed: o.speed };
  const r = await smartFetch('https://api.cartesia.ai/tts/bytes', {
    method: 'POST', headers: { 'X-API-Key': o.key, 'Cartesia-Version': CARTESIA_VERSION, 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  if (!r.ok) throw new Error(`Cartesia ${r.status}: ${(await r.text()).slice(0, 220)}`);
  return await r.arrayBuffer();
}

async function cartesiaVoices(o) {
  if (!o.key) throw new Error('Enter your Cartesia API key first');
  const r = await smartFetch('https://api.cartesia.ai/voices?limit=100&language=' + encodeURIComponent(o.lang || 'bn'), {
    headers: { 'X-API-Key': o.key, 'Cartesia-Version': CARTESIA_VERSION }
  });
  if (!r.ok) throw new Error(`Cartesia ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const j = await r.json(); const list = Array.isArray(j) ? j : (j.data || []);
  return list.map(v => ({ id: v.id, name: `${v.name || v.id}${v.language ? ' [' + v.language + ']' : ''}` }));
}

async function vosu(text, o) {
  if (!o.url) throw new Error('Enter the Vosu speech endpoint URL');
  const headers = { 'Content-Type': 'application/json' };
  if (o.key) { headers.Authorization = 'Bearer ' + o.key; headers['X-API-Key'] = o.key; }
  const r = await smartFetch(o.url, { method: 'POST', headers, body: JSON.stringify({ text, voice: o.voice || undefined, model: o.model || undefined, language: o.lang || 'bn', speed: o.speed || 1 }) });
  if (!r.ok) throw new Error(`Vosu ${r.status}: ${(await r.text()).slice(0, 220)}`);
  const ct = r.headers.get('content-type') || '';
  if (ct.startsWith('audio/') || ct.includes('octet-stream')) return await r.arrayBuffer();
  const j = await r.json();
  const u = j.audio_url || j.url || j.audioUrl || (j.data && (j.data.audio_url || j.data.url));
  if (u) { const a = await smartFetch(u); if (!a.ok) throw new Error('Could not download Vosu audio'); return await a.arrayBuffer(); }
  const b64 = j.audio || j.audio_base64 || (j.data && j.data.audio);
  if (b64) { const bin = atob(b64.replace(/^data:[^,]*,/, '')); const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); return u8.buffer; }
  throw new Error('Vosu reply had no audio. Adjust js/tts.js to match its response format.');
}

async function synth(text, S) {
  const common = { key: S.ttsKey, lang: S.ttsLang, speed: +S.voiceSpeed };
  if (S.ttsProv === 'cartesia') return cartesia(text, { ...common, model: S.cModelId, voice: S.voiceId });
  if (S.ttsProv === 'vosu') return vosu(text, { ...common, url: S.vosuUrl, voice: S.vosuVoice, model: S.vosuModel });
  throw new Error('Voice provider is set to "none"');
}

global.TTS = { synth, cartesiaVoices };
})(window);

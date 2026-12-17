/* Story2Video UI controller */
(() => {
'use strict';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const E = Engine, LS = 's2v_v1';

const DEF = {
  story: '', lang: 'Bangla (Bengali script)', genre: 'Emotional storytelling', nScenes: 8, targetSec: 60, tone: 'warm',
  aiPick: '', cType: 'openai', cBase: 'http://localhost:8080', cModel: '', cKey: '',
  titleText: '', subText: '',
  ttsProv: 'cartesia', ttsKey: '', rememberKeys: true, cModelId: 'sonic-3.5', ttsLang: 'bn', voiceId: '',
  vosuUrl: '', vosuVoice: '', vosuModel: '', voiceSpeed: 1, pad: .5, voiceVol: 1, music: 'calm', musicVol: .18,
  aspect: '9:16', res: '1080', fps: '30',
  theme: 'neon', bgStyle: 'aurora', font: 'Noto Sans Bengali', capStyle: 'karaoke', capPos: 'bottom', capAnim: 'word', capSrc: 'narr',
  capSize: 6, bgSpeed: 1, density: 1, kenburns: 1, transition: 'fade', transDur: .7, grade: 'none', letterbox: '0',
  showIcon: true, vignette: true, grain: false, progress: true, titleCard: true, outro: true, outroText: '', watermark: '',
  dim: .35, mime: '', mbps: 12
};
const DEMO = [
  { narration: 'ভোর হলো ঢাকার রাস্তায়, আর রিকশাওয়ালা করিম নতুন একটি দিন শুরু করল।', icon: '🌅', aiBg: 'aurora' },
  { narration: 'একদিন সে সিটের নিচে একটি পুরনো ডায়েরি খুঁজে পেল।', icon: '📖', aiBg: 'bokeh' },
  { narration: 'ডায়েরিটা ফেরত দিতে গিয়ে সে বুঝল, সততার দাম টাকায় মাপা যায় না।', icon: '🤝', aiBg: 'rays' }
];

let S = { ...DEF }, scenes = [], TL = { items: [], total: 0 }, curT = 0, assets = { bgImg: null }, musicBuf = null;
function mkScene(o = {}) {
  const s = { narration: o.narration || '', caption: o.caption || '', icon: o.icon || '', bg: o.bg || 'auto', aiBg: o.aiBg || '', dur: +o.dur || 0, imgData: o.imgData || null, _img: null, _buf: null, _key: '' };
  if (s.imgData) { const im = new Image(); im.onload = () => refresh(); im.src = s.imgData; s._img = im; }
  return s;
}
try { const j = JSON.parse(localStorage.getItem(LS) || '{}'); Object.assign(S, j.S || {}); scenes = (j.scenes || []).map(mkScene); } catch (e) {}
if (!scenes.length) { scenes = DEMO.map(mkScene); if (!S.titleText) S.titleText = 'করিমের ডায়েরি'; if (!S.subText) S.subText = 'একটি ছোট গল্প'; }

function save() {
  try {
    const s = { ...S }; if (!S.rememberKeys) { s.ttsKey = ''; s.cKey = ''; }
    localStorage.setItem(LS, JSON.stringify({ S: s, scenes: scenes.map(({ narration, caption, icon, bg, aiBg, dur }) => ({ narration, caption, icon, bg, aiBg, dur })) }));
  } catch (e) {}
}
const setStatus = (id, msg, cls = '') => { const el = $('#' + id); el.textContent = msg; el.className = 'status ' + cls; };

/* ---------- canvas + rendering ---------- */
const cv = $('#cv'), R = new E.Renderer(cv);
function dims(exportMode) {
  const [aw, ah] = S.aspect.split(':').map(Number), short = +S.res;
  let W, H; if (aw < ah) { W = short; H = Math.round(short * ah / aw); } else { H = short; W = Math.round(short * aw / ah); }
  const f = exportMode ? 1 : Math.min(1, 540 / Math.min(W, H));
  return [Math.round(W * f / 2) * 2, Math.round(H * f / 2) * 2];
}
function applySize(exportMode) { const [W, H] = dims(exportMode); R.setSize(W, H); cv.style.aspectRatio = `${W} / ${H}`; draw(curT); }
function draw(t) { try { R.draw(t, S, TL, assets); } catch (e) { console.error(e); } }
function ensureFont() {
  const f = S.font; Promise.all([document.fonts.load(`700 40px "${f}"`, 'অআক'), document.fonts.load(`700 40px "${f}"`, 'Abc')]).catch(() => {}).then(() => draw(curT));
}

/* ---------- settings binding ---------- */
function fillSelects() {
  $('#themeSel').innerHTML = Object.entries(E.PALETTES).map(([k, p]) => `<option value="${k}">${p.name}</option>`).join('');
  $('#swatches').innerHTML = Object.entries(E.PALETTES).map(([k, p]) => `<i data-th="${k}" title="${p.name}" style="background:linear-gradient(135deg,${p.bg[1]} 0%,${p.ac[0]} 55%,${p.ac[1]} 100%)"></i>`).join('');
  const M = [['video/mp4;codecs=avc1.640028,mp4a.40.2', 'MP4 (H.264 + AAC)'], ['video/mp4', 'MP4'], ['video/webm;codecs=vp9,opus', 'WebM (VP9)'], ['video/webm;codecs=vp8,opus', 'WebM (VP8)'], ['video/webm', 'WebM']];
  const ok = window.MediaRecorder ? M.filter(m => MediaRecorder.isTypeSupported(m[0])) : [];
  $('#mimeSel').innerHTML = ok.map(m => `<option value="${m[0]}">${m[1]}</option>`).join('') || '<option value="">Recording not supported</option>';
  if (!ok.some(m => m[0] === S.mime)) S.mime = ok.length ? ok[0][0] : '';
}
function updateOutputs() { $$('[data-o]').forEach(o => { const v = S[o.dataset.o]; o.textContent = typeof v === 'number' ? (Math.abs(v) < 10 && v % 1 ? v.toFixed(2).replace(/0$/, '') : v) : v; }); }
function syncUI() {
  $$('[data-k]').forEach(el => { const k = el.dataset.k; if (el.type === 'checkbox') el.checked = !!S[k]; else el.value = S[k]; });
  updateOutputs(); toggles(); swatchSel();
}
function toggles() {
  $('#cartBox').classList.toggle('hidden', S.ttsProv !== 'cartesia');
  $('#vosuBox').classList.toggle('hidden', S.ttsProv !== 'vosu');
  $('#customAI').classList.toggle('hidden', S.aiPick !== 'custom');
  $('#musicFileBox').classList.toggle('hidden', S.music !== 'file');
}
function swatchSel() { $$('#swatches i').forEach(i => i.classList.toggle('on', i.dataset.th === S.theme)); }
function bindInputs() {
  $$('[data-k]').forEach(el => {
    const k = el.dataset.k;
    el.addEventListener('input', () => {
      S[k] = el.type === 'checkbox' ? el.checked : (el.type === 'range' || el.type === 'number') ? +el.value : el.value;
      onChange(k);
    });
  });
  $('#swatches').addEventListener('click', e => { const t = e.target.closest('i'); if (!t) return; S.theme = t.dataset.th; $('#themeSel').value = S.theme; onChange('theme'); });
}
function onChange(k) {
  save(); updateOutputs(); toggles();
  if (k === 'voiceId') { $('#voiceManual').value = S.voiceId; const o = [...$('#voiceSel').options].find(x => x.value === S.voiceId); $('#voiceSel').value = o ? S.voiceId : ''; }
  if (k === 'theme') swatchSel();
  if (k === 'font') ensureFont();
  if (k === 'aspect' || k === 'res') applySize(false);
  refresh();
}

/* ---------- scenes editor ---------- */
const BGOPT = ['auto', ...E.BGLIST];
function renderScenes() {
  const box = $('#scenes'); box.innerHTML = '';
  scenes.forEach((sc, i) => {
    const d = document.createElement('div'); d.className = 'sc'; d.dataset.i = i;
    d.innerHTML = `<div class="n">${i + 1}</div><div>
      <textarea data-f="narration" placeholder="Narration (voice-over text)"></textarea>
      <div class="meta"><input data-f="icon" type="text" placeholder="emoji"><input data-f="caption" type="text" placeholder="short caption"><select data-f="bg">${BGOPT.map(b => `<option>${b}</option>`).join('')}</select><input data-f="dur" type="number" min="0" step="0.5" placeholder="secs"></div>
      <div class="acts"><button class="sm" data-a="up">Up</button><button class="sm" data-a="down">Down</button><button class="sm" data-a="img">Image</button><button class="sm" data-a="clrimg">No image</button><button class="sm" data-a="voice">Voice</button><button class="sm danger" data-a="del">Delete</button><span class="dur"></span></div></div>`;
    const q = f => d.querySelector(`[data-f=${f}]`);
    q('narration').value = sc.narration; q('icon').value = sc.icon; q('caption').value = sc.caption; q('bg').value = sc.bg; q('dur').value = sc.dur || '';
    box.appendChild(d);
  });
  markScenes();
}
function markScenes() {
  const cur = TL.items.find(it => it.kind === 'scene' && curT >= it.start && curT < it.start + it.dur);
  $$('#scenes .sc').forEach((d, i) => {
    d.classList.toggle('active', !!cur && cur.idx === i);
    const it = TL.items.find(x => x.kind === 'scene' && x.idx === i), sc = scenes[i];
    d.querySelector('.dur').textContent = it ? `${it.dur.toFixed(1)}s ${sc._buf ? 'voice ready' : (S.ttsProv === 'none' ? '' : 'no voice yet')}${sc.imgData ? ' + image' : ''}` : '';
  });
}
$('#scenes').addEventListener('input', e => {
  const d = e.target.closest('.sc'); if (!d) return; const sc = scenes[+d.dataset.i], f = e.target.dataset.f; if (!f) return;
  sc[f] = f === 'dur' ? (+e.target.value || 0) : e.target.value;
  if (f === 'narration') { sc._buf = null; sc._key = ''; }
  save(); refresh(false);
});
let imgTarget = -1; const imgIn = document.createElement('input'); imgIn.type = 'file'; imgIn.accept = 'image/*';
imgIn.onchange = () => { const f = imgIn.files[0]; if (!f || imgTarget < 0) return; const fr = new FileReader(); fr.onload = () => { const sc = scenes[imgTarget]; sc.imgData = fr.result; const im = new Image(); im.onload = () => refresh(false); im.src = fr.result; sc._img = im; }; fr.readAsDataURL(f); imgIn.value = ''; };
$('#scenes').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.closest('.sc'), i = +d.dataset.i, a = b.dataset.a;
  if (a === 'up' && i > 0) [scenes[i - 1], scenes[i]] = [scenes[i], scenes[i - 1]];
  else if (a === 'down' && i < scenes.length - 1) [scenes[i + 1], scenes[i]] = [scenes[i], scenes[i + 1]];
  else if (a === 'del') scenes.splice(i, 1);
  else if (a === 'img') { imgTarget = i; imgIn.click(); return; }
  else if (a === 'clrimg') { scenes[i].imgData = null; scenes[i]._img = null; }
  else if (a === 'voice') { await genVoice(i); const it = TL.items.find(x => x.kind === 'scene' && x.idx === i); if (it) play(it.start); return; }
  save(); renderScenes(); refresh(false);
});
$('#btnAddScene').onclick = () => { scenes.push(mkScene({ narration: '', icon: '✨' })); save(); renderScenes(); refresh(false); };
$('#btnClear').onclick = () => { if (confirm('Delete all scenes?')) { scenes = []; save(); renderScenes(); refresh(false); } };

/* ---------- timeline / info ---------- */
const fmtT = t => { t = Math.max(0, t); return `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`; };
function renderTL() {
  const tl = $('#tl'); tl.innerHTML = '';
  TL.items.forEach(it => {
    const d = document.createElement('div'); d.style.flex = it.dur; d.className = it.kind === 'scene' ? (it.buf ? 'v' : '') : 't';
    d.textContent = it.kind === 'scene' ? it.idx + 1 : (it.kind === 'title' ? 'T' : 'End'); d.title = it.kind; d.onclick = () => seekTo(it.start);
    tl.appendChild(d);
  });
}
function updateTime() { $('#timeLbl').textContent = `${fmtT(curT)} / ${fmtT(TL.total)}`; if (!seeking) $('#seek').value = TL.total ? Math.round(curT / TL.total * 1000) : 0; }
function updateInfo() {
  const [W, H] = dims(true), have = scenes.filter(s => s._buf).length;
  $('#infoLbl').textContent = `Export: ${W}x${H} at ${S.fps} fps, ${fmtT(TL.total)} long. Voice ready for ${have} of ${scenes.length} scenes.` + (S.ttsProv !== 'none' && have < scenes.length ? ' Scenes without voice play silent with estimated timing.' : '');
}
function refresh(rebuildList = false) {
  TL = E.buildTimeline(S, scenes); curT = Math.min(curT, TL.total);
  renderTL(); updateTime(); draw(curT); updateInfo(); markScenes();
}

/* ---------- audio, playback ---------- */
let AC = null, raf = 0, nodes = [], t0 = 0, playing = false, exporting = false, aborted = false, seeking = false;
const ensureAC = () => (AC = AC || new (window.AudioContext || window.webkitAudioContext)());
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
const CH = { calm: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]], hope: [[48, 52, 55], [55, 59, 62], [57, 60, 64], [53, 57, 60]], dark: [[45, 52, 57], [45, 52, 56], [43, 50, 55], [45, 52, 57]], pulse: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]] };
function startMusic(ac, out, offset) {
  const st = S.music; if (st === 'none' || !TL.total) return;
  const end = t0 + TL.total, now = ac.currentTime;
  out.gain.setValueAtTime(+S.musicVol, Math.max(now, end - 1.4)); out.gain.linearRampToValueAtTime(0, end + .2);
  if (st === 'file') {
    if (!musicBuf) return; const s = ac.createBufferSource(); s.buffer = musicBuf; s.loop = true; s.connect(out); s.start(now, offset % musicBuf.duration); s.stop(end + .4); nodes.push(s); return;
  }
  const prog = CH[st], per = 4, lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = st === 'dark' ? 520 : 1500; lp.connect(out); nodes.push(lp);
  for (let k = 0; k * per < TL.total + per; k++) {
    const s0 = t0 + k * per, e0 = s0 + per + .9; if (e0 < now) continue; const ch = prog[k % prog.length];
    if (st === 'pulse') {
      for (let j = 0; j < per / .5; j++) {
        const ts = s0 + j * .5; if (ts < now) continue;
        const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = mtof(ch[j % 3] + 12);
        g.gain.setValueAtTime(0, ts); g.gain.linearRampToValueAtTime(.35, ts + .02); g.gain.exponentialRampToValueAtTime(.001, ts + .45);
        o.connect(g); g.connect(lp); o.start(ts); o.stop(ts + .5); nodes.push(o);
      }
    }
    const from = Math.max(s0, now);
    ch.forEach((m, j) => {
      for (const det of [-6, 6]) {
        const o = ac.createOscillator(), g = ac.createGain(); o.type = st === 'dark' ? 'sawtooth' : 'triangle'; o.frequency.value = mtof(st === 'dark' ? m - 12 : m); o.detune.value = det + j * 2;
        const lev = (st === 'pulse' ? .03 : .09) / 2;
        g.gain.setValueAtTime(0, from); g.gain.linearRampToValueAtTime(lev, from + Math.min(1.2, (e0 - from) / 2)); g.gain.setValueAtTime(lev, Math.max(from, e0 - 1)); g.gain.linearRampToValueAtTime(0, e0);
        o.connect(g); g.connect(lp); o.start(from); o.stop(e0 + .05); nodes.push(o);
      }
    });
  }
}
function stopPlay() {
  cancelAnimationFrame(raf);
  nodes.forEach(n => { try { n.stop && n.stop(); } catch (e) {} try { n.disconnect(); } catch (e) {} }); nodes = [];
  playing = false; $('#btnPlay').textContent = 'Play';
}
async function play(offset = 0, opts = {}) {
  stopPlay(); const ac = ensureAC(); await ac.resume();
  const master = ac.createGain(); master.connect(ac.destination); nodes.push(master);
  let dst = null; if (opts.record) { dst = ac.createMediaStreamDestination(); master.connect(dst); }
  const vg = ac.createGain(); vg.gain.value = +S.voiceVol; vg.connect(master);
  const mg = ac.createGain(); mg.gain.value = +S.musicVol; mg.connect(master); nodes.push(vg, mg);
  t0 = ac.currentTime + (opts.record ? .4 : .08) - offset; const now = ac.currentTime;
  for (const it of TL.items) {
    if (!it.buf) continue; const when = t0 + it.start + it.delay; if (when + it.buf.duration <= now) continue;
    const src = ac.createBufferSource(); src.buffer = it.buf; src.connect(vg); if (when >= now) src.start(when); else src.start(now, now - when); nodes.push(src);
  }
  startMusic(ac, mg, offset);
  playing = true; $('#btnPlay').textContent = 'Pause';
  if (opts.onReady) opts.onReady(dst);
  const tick = () => {
    const t = ac.currentTime - t0;
    if (t >= TL.total) { cancelAnimationFrame(raf); curT = TL.total; draw(TL.total - .001); updateTime(); opts.onTick && opts.onTick(TL.total); setTimeout(() => { opts.onEnd ? opts.onEnd() : stopPlay(); }, opts.record ? 700 : 0); return; }
    curT = Math.max(0, t); draw(curT); updateTime(); markScenesLite(); opts.onTick && opts.onTick(curT);
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
}
let lastActive = -2;
function markScenesLite() {
  const cur = TL.items.find(it => curT >= it.start && curT < it.start + it.dur), id = cur ? TL.items.indexOf(cur) : -1;
  if (id !== lastActive) { lastActive = id; markScenes(); }
}
function seekTo(t) { const was = playing && !exporting; curT = Math.max(0, Math.min(TL.total, t)); if (was) play(curT); else { stopPlay(); draw(curT); updateTime(); markScenes(); } }
$('#btnPlay').onclick = () => { if (exporting) return; if (playing) { stopPlay(); } else play(curT >= TL.total - .05 ? 0 : curT); };
const seek = $('#seek');
seek.addEventListener('input', () => { seeking = true; seekTo(seek.value / 1000 * TL.total); });
seek.addEventListener('change', () => { seeking = false; });
document.addEventListener('keydown', e => { if (e.code === 'Space' && !/INPUT|TEXTAREA|SELECT|BUTTON/.test(e.target.tagName)) { e.preventDefault(); $('#btnPlay').click(); } });

/* ---------- AI script ---------- */
let detected = [], aiCtl = null;
async function scanAI() {
  const pill = $('#pillAI'); pill.textContent = 'AI: scanning...'; pill.className = 'pill';
  detected = await AI.scan();
  const sel = $('#aiPick');
  sel.innerHTML = detected.map(d => `<option value='${JSON.stringify({ type: d.type, base: d.base, model: d.model })}'>${d.label}</option>`).join('')
    + '<option value="custom">Custom endpoint...</option><option value="manual">No AI (I write the script)</option>';
  const has = [...sel.options].some(o => o.value === S.aiPick);
  if (!has) S.aiPick = detected.length ? sel.options[0].value : 'manual';
  sel.value = S.aiPick; toggles(); save();
  pill.textContent = detected.length ? `AI: ${detected.length} model${detected.length > 1 ? 's' : ''} found` : 'AI: none found';
  pill.className = 'pill ' + (detected.length ? 'ok' : 'bad');
  Net.hasProxy().then(p => { const pp = $('#pillProxy'); pp.textContent = p ? 'proxy: on' : 'proxy: off'; pp.className = 'pill ' + (p ? 'ok' : ''); pp.title = p ? '' : 'Start with start.bat so blocked local requests can be proxied'; });
}
function getPick() {
  const v = S.aiPick; if (v === 'custom') return S.cModel ? { type: S.cType, base: S.cBase, model: S.cModel, key: S.cKey } : null;
  if (!v || v === 'manual') return null; try { return JSON.parse(v); } catch (e) { return null; }
}
function applyScript(p) {
  if (p.title) S.titleText = p.title; if (p.subtitle) S.subText = p.subtitle; if (p.end_text) S.outroText = p.end_text;
  scenes = p.scenes.slice(0, 30).map(s => mkScene({ ...s, icon: s.icon || '✨' }));
  save(); syncUI(); renderScenes(); curT = 0; refresh();
}
$('#btnGen').onclick = async () => {
  const btn = $('#btnGen');
  if (aiCtl) { aiCtl.abort(); return; }
  if (!S.story.trim()) { setStatus('genStatus', 'Type your story idea first.', 'err'); return; }
  const pick = getPick();
  if (!pick) { setStatus('genStatus', 'No AI engine selected. Start Ollama or LM Studio and press Rescan, or use "Use my text as script".', 'err'); return; }
  aiCtl = new AbortController(); btn.textContent = 'Stop'; $('#genBar').style.width = '3%'; setStatus('genStatus', `Asking ${pick.model}...`);
  try {
    const expected = S.nScenes * 260;
    const text = await AI.generate(pick, AI.buildMessages(S), n => { $('#genBar').style.width = Math.min(95, 3 + n / expected * 92) + '%'; setStatus('genStatus', `Writing... ${n} characters`); }, aiCtl.signal);
    const p = AI.parse(text, S);
    if (!p) throw new Error('The model did not return usable JSON. Try again, pick a larger model, or use "Use my text as script".');
    applyScript(p); $('#genBar').style.width = '100%'; setStatus('genStatus', `Done: ${p.scenes.length} scenes. Edit anything, then generate the voice.`, 'ok');
  } catch (e) {
    $('#genBar').style.width = '0'; setStatus('genStatus', e.name === 'AbortError' ? 'Stopped.' : 'AI error: ' + e.message, 'err');
  } finally { aiCtl = null; btn.textContent = 'Generate script with AI'; }
};
$('#btnScan').onclick = scanAI;
$('#btnSplit').onclick = () => {
  const parts = AI.splitText(S.story, S.nScenes);
  if (!parts.length) { setStatus('genStatus', 'Type or paste your script in the story box first.', 'err'); return; }
  scenes = parts.map(p => mkScene({ ...p, icon: '✨' })); save(); renderScenes(); curT = 0; refresh(); setStatus('genStatus', `Split into ${scenes.length} scenes.`, 'ok');
};

/* ---------- voice ---------- */
async function loadVoices() {
  try {
    setStatus('voiceStatus', 'Loading voices...');
    const v = await TTS.cartesiaVoices({ key: S.ttsKey, lang: S.ttsLang });
    $('#voiceSel').innerHTML = '<option value="">Choose a voice</option>' + v.map(x => `<option value="${x.id}">${x.name.replace(/</g, '')}</option>`).join('');
    $('#voiceSel').value = S.voiceId; setStatus('voiceStatus', `${v.length} voices loaded.`, 'ok');
  } catch (e) { setStatus('voiceStatus', e.message, 'err'); }
}
$('#btnVoices').onclick = loadVoices;
let voiceBusy = false;
async function genVoice(only = null) {
  if (voiceBusy) return;
  if (S.ttsProv === 'none') { setStatus('voiceStatus', 'Voice provider is "none". Pick Cartesia or Vosu.', 'err'); return; }
  voiceBusy = true; const ac = ensureAC();
  const idx = only != null ? [only] : scenes.map((_, i) => i);
  try {
    for (let n = 0; n < idx.length; n++) {
      const sc = scenes[idx[n]]; $('#voiceBar').style.width = (n / idx.length * 100) + '%';
      if (!sc.narration.trim()) continue;
      const key = [S.ttsProv, S.voiceId, S.vosuVoice, S.vosuUrl, S.voiceSpeed, S.cModelId, S.ttsLang, sc.narration].join('|');
      if (sc._buf && sc._key === key) continue;
      setStatus('voiceStatus', `Voicing scene ${idx[n] + 1} of ${scenes.length}...`);
      const ab = await TTS.synth(sc.narration, S);
      sc._buf = await ac.decodeAudioData(ab.slice(0)); sc._key = key; refresh();
    }
    $('#voiceBar').style.width = '100%'; setStatus('voiceStatus', 'Voice ready. Press Play to preview.', 'ok');
  } catch (e) { setStatus('voiceStatus', e.message, 'err'); $('#voiceBar').style.width = '0'; }
  finally { voiceBusy = false; }
}
$('#btnVoice').onclick = () => genVoice();
$('#btnVoiceOne').onclick = async () => {
  const it = TL.items.find(x => x.kind === 'scene' && curT >= x.start && curT < x.start + x.dur) || TL.items.find(x => x.kind === 'scene');
  if (!it) return; await genVoice(it.idx); play(it.start);
};
$('#musicFile').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { musicBuf = await ensureAC().decodeAudioData(await f.arrayBuffer()); setStatus('voiceStatus', 'Music loaded.', 'ok'); } catch (err) { setStatus('voiceStatus', 'Could not read that audio file.', 'err'); } };
$('#bgImgFile').onchange = e => { const f = e.target.files[0]; if (!f) { assets.bgImg = null; refresh(); return; } const im = new Image(); im.onload = () => { assets.bgImg = im; refresh(); }; im.src = URL.createObjectURL(f); };

/* ---------- export ---------- */
let rec = null;
async function exportVideo() {
  if (exporting) return;
  if (!window.MediaRecorder || !S.mime) { setStatus('expStatus', 'This browser cannot record video. Use Chrome or Edge.', 'err'); return; }
  if (!TL.total) { setStatus('expStatus', 'Nothing to render yet.', 'err'); return; }
  exporting = true; aborted = false; stopPlay(); applySize(true); $('#btnExport').disabled = true; $('#btnStopExport').classList.remove('hidden');
  const missing = S.ttsProv !== 'none' ? scenes.filter(s => !s._buf).length : 0;
  setStatus('expStatus', 'Recording in real time... keep this tab visible.' + (missing ? ` (${missing} scene(s) have no voice)` : ''));
  const stream = cv.captureStream(+S.fps), chunks = [];
  await play(0, {
    record: true,
    onReady: dst => {
      dst.stream.getAudioTracks().forEach(t => stream.addTrack(t));
      rec = new MediaRecorder(stream, { mimeType: S.mime, videoBitsPerSecond: S.mbps * 1e6, audioBitsPerSecond: 192000 });
      rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
      rec.onstop = () => {
        exporting = false; $('#btnExport').disabled = false; $('#btnStopExport').classList.add('hidden'); $('#expBar').style.width = aborted ? '0' : '100%';
        if (!aborted && chunks.length) {
          const blob = new Blob(chunks, { type: S.mime.split(';')[0] }), a = document.createElement('a');
          a.href = URL.createObjectURL(blob); a.download = `story2video-${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '')}.${S.mime.startsWith('video/mp4') ? 'mp4' : 'webm'}`; document.body.appendChild(a); a.click(); a.remove();
          setStatus('expStatus', `Saved ${(blob.size / 1048576).toFixed(1)} MB to your Downloads folder.`, 'ok');
        } else setStatus('expStatus', aborted ? 'Export stopped.' : 'Nothing was recorded.', aborted ? '' : 'err');
        applySize(false);
      };
      rec.start(500);
    },
    onTick: t => { $('#expBar').style.width = (t / TL.total * 100) + '%'; },
    onEnd: () => { stopPlay(); if (rec && rec.state !== 'inactive') rec.stop(); }
  });
}
$('#btnExport').onclick = exportVideo;
$('#btnStopExport').onclick = () => { aborted = true; stopPlay(); if (rec && rec.state !== 'inactive') rec.stop(); };

/* ---------- project file ---------- */
$('#btnSaveProj').onclick = () => {
  const s = { ...S, ttsKey: '', cKey: '' };
  const blob = new Blob([JSON.stringify({ v: 1, S: s, scenes: scenes.map(({ narration, caption, icon, bg, aiBg, dur, imgData }) => ({ narration, caption, icon, bg, aiBg, dur, imgData })) })], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'story2video-project.json'; a.click();
};
$('#btnLoadProj').onclick = () => $('#fileProj').click();
$('#fileProj').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  try { const j = JSON.parse(await f.text()); const keep = { ttsKey: S.ttsKey, cKey: S.cKey }; S = { ...DEF, ...j.S, ...keep }; scenes = (j.scenes || []).map(mkScene); save(); syncUI(); renderScenes(); curT = 0; applySize(false); refresh(); setStatus('genStatus', 'Project loaded. Voice must be generated again.', 'ok'); }
  catch (err) { setStatus('genStatus', 'Could not read that project file.', 'err'); }
  e.target.value = '';
};

/* ---------- init ---------- */
fillSelects(); bindInputs(); syncUI(); renderScenes(); applySize(false); refresh(); ensureFont();
$('#voiceSel').innerHTML = '<option value="">Press "Load voices" or paste an ID below</option>';
$('#voiceManual').value = S.voiceId;
scanAI();
window.__s2v = { get S() { return S; }, get scenes() { return scenes; }, get TL() { return TL; }, R, draw, seekTo, applySize, refresh };
})();

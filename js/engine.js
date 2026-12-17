/* Story2Video code-driven video engine.
   Everything on screen is drawn by code from a pure function of time: draw(t).
   The same function drives the live preview and the recorded export. */
(function (global) {
'use strict';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const easeOut = t => 1 - Math.pow(1 - t, 3);
const easeInOut = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const easeBack = t => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
const hash = n => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
function rng(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
function hexA(h, a) { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; }
const seg = (typeof Intl !== 'undefined' && Intl.Segmenter) ? new Intl.Segmenter('bn', { granularity: 'grapheme' }) : null;
const graphemes = s => seg ? Array.from(seg.segment(s), x => x.segment) : Array.from(s);

const PALETTES = {
  neon:   { name: 'Neon Night',  bg: ['#0b0720', '#1d0c45'], ac: ['#ff2e93', '#00e5ff', '#8a5cff'], text: '#ffffff', cap: 'rgba(10,6,30,.66)', hi: '#ffd54a' },
  sunset: { name: 'Sunset',      bg: ['#2b0a3d', '#7a2540'], ac: ['#ffb347', '#ff5e62', '#ffd1a1'], text: '#fff6ee', cap: 'rgba(40,8,30,.62)', hi: '#ffd166' },
  ocean:  { name: 'Deep Ocean',  bg: ['#021b33', '#0a4d68'], ac: ['#00c2ff', '#1de9b6', '#7ad7f0'], text: '#f0fbff', cap: 'rgba(2,20,40,.62)', hi: '#7dffd4' },
  forest: { name: 'Forest',      bg: ['#06180c', '#1e5631'], ac: ['#7ed957', '#c6f68d', '#2ecc71'], text: '#f4fff0', cap: 'rgba(5,25,12,.62)', hi: '#e8ff7a' },
  gold:   { name: 'Royal Gold',  bg: ['#120e08', '#2e220d'], ac: ['#e8c26a', '#b88a2f', '#fff1c1'], text: '#fff8e6', cap: 'rgba(20,14,5,.66)', hi: '#ffd76a' },
  noir:   { name: 'Mono Noir',   bg: ['#070707', '#262626'], ac: ['#ffffff', '#9a9a9a', '#5d5d5d'], text: '#ffffff', cap: 'rgba(0,0,0,.6)', hi: '#ffe14d' },
  paper:  { name: 'Paper (light)', bg: ['#f6f0e4', '#e3d7bd'], ac: ['#d9534f', '#2f6f7e', '#e0a030'], text: '#1f1a14', cap: 'rgba(255,250,240,.78)', hi: '#c0392b' },
  candy:  { name: 'Candy Pop',   bg: ['#2a1038', '#5a1f86'], ac: ['#ff7eb6', '#7afcff', '#fff740'], text: '#ffffff', cap: 'rgba(30,8,45,.62)', hi: '#fff740' },
  desert: { name: 'Desert',      bg: ['#3a2112', '#b5712f'], ac: ['#ffd9a0', '#ff9d4d', '#8a3b12'], text: '#fff7ec', cap: 'rgba(45,22,8,.6)', hi: '#ffe08a' },
  cyber:  { name: 'Cyber Teal',  bg: ['#04110f', '#0b3b38'], ac: ['#00ffd0', '#00a2ff', '#ff3d81'], text: '#eafffb', cap: 'rgba(2,16,15,.66)', hi: '#00ffd0' },
  bd:     { name: 'Bangladesh',  bg: ['#00352a', '#006a4e'], ac: ['#f42a41', '#ffd166', '#ffffff'], text: '#ffffff', cap: 'rgba(0,30,22,.66)', hi: '#ffd166' }
};
const BGLIST = ['aurora', 'flow', 'particles', 'geometric', 'waves', 'grid', 'bokeh', 'stars', 'rays', 'matrix', 'plain'];
const MIX = ['aurora', 'particles', 'waves', 'bokeh', 'geometric', 'flow', 'stars', 'rays'];
const TR_LIST = ['fade', 'slide', 'zoom', 'wipe', 'circle', 'glitch', 'flash'];
const GRADES = {
  none: '', warm: 'sepia(.25) saturate(1.2) contrast(1.05)', cool: 'hue-rotate(-14deg) saturate(1.1) brightness(.98)',
  noir: 'grayscale(1) contrast(1.2)', vivid: 'saturate(1.45) contrast(1.08)', vintage: 'sepia(.5) contrast(.95) saturate(.9)'
};

const cache = {};
function objs(key, n, fn, seed) {
  if (!cache[key]) {
    if (Object.keys(cache).length > 300) for (const k in cache) delete cache[k];
    const r = rng(seed * 7919 + n);
    cache[key] = Array.from({ length: n }, () => fn(r));
  }
  return cache[key];
}

/* ---------- procedural backgrounds: (ctx, W, H, t, palette, seed, {speed, density}) ---------- */
const BG = {
  plain() {},
  aurora(c, W, H, t, P, seed, o) {
    const tt = t * o.speed, n = Math.round(4 * o.density) + 1;
    c.globalCompositeOperation = 'screen';
    for (let i = 0; i < n; i++) {
      const ph = seed * .37 + i * 1.9;
      const x = W * (.5 + .42 * Math.sin(tt * .23 + ph)), y = H * (.5 + .38 * Math.cos(tt * .19 + ph * 1.3));
      const r = Math.max(W, H) * (.38 + .12 * Math.sin(tt * .31 + ph * 2));
      const g = c.createRadialGradient(x, y, 0, x, y, r), col = P.ac[i % 3];
      g.addColorStop(0, hexA(col, .55)); g.addColorStop(1, hexA(col, 0));
      c.fillStyle = g; c.fillRect(0, 0, W, H);
    }
    c.globalCompositeOperation = 'source-over';
  },
  flow(c, W, H, t, P, seed, o) {
    const tt = t * o.speed, d = Math.hypot(W, H);
    c.globalCompositeOperation = 'screen';
    for (let i = 0; i < 3; i++) {
      c.save(); c.translate(W / 2, H / 2); c.rotate(tt * .07 * (i + 1) * (i % 2 ? -1 : 1) + seed + i * 1.1);
      const off = Math.sin(tt * .4 + i) * d * .16, col = P.ac[i % 3];
      const g = c.createLinearGradient(0, off - d * .15, 0, off + d * .15);
      g.addColorStop(0, hexA(col, 0)); g.addColorStop(.5, hexA(col, .42)); g.addColorStop(1, hexA(col, 0));
      c.fillStyle = g; c.fillRect(-d, off - d * .15, d * 2, d * .3); c.restore();
    }
    c.globalCompositeOperation = 'source-over';
  },
  particles(c, W, H, t, P, seed, o) {
    const u = Math.min(W, H), tt = t * o.speed, n = Math.round(46 * o.density);
    const A = objs('p' + seed + '_' + n, n, r => ({ x: r(), y: r(), s: r(), v: .02 + r() * .06, ph: r() * 6.28, ci: Math.floor(r() * 3) }), seed);
    for (const p of A) {
      const y = 1 - ((p.y + tt * p.v) % 1), x = (p.x + Math.sin(tt * .3 + p.ph) * .03 + 1) % 1;
      c.globalAlpha = .25 + .5 * (.5 + .5 * Math.sin(tt * 1.5 + p.ph));
      c.fillStyle = P.ac[p.ci]; c.beginPath(); c.arc(x * W, y * H, u * (.004 + p.s * .014), 0, 6.283); c.fill();
    }
    c.globalAlpha = 1;
  },
  geometric(c, W, H, t, P, seed, o) {
    const u = Math.min(W, H), tt = t * o.speed, n = Math.round(14 * o.density);
    const A = objs('g' + seed + '_' + n, n, r => ({ x: r(), y: r(), s: .05 + r() * .2, k: 3 + Math.floor(r() * 4), rv: (r() - .5) * .6, ph: r() * 6.28, f: r() < .35, ci: Math.floor(r() * 3) }), seed);
    for (const g of A) {
      const cx = g.x * W + Math.sin(tt * .2 + g.ph) * u * .05, cy = g.y * H + Math.cos(tt * .17 + g.ph) * u * .05, R = g.s * u, rot = g.ph + tt * g.rv;
      c.beginPath();
      for (let i = 0; i < g.k; i++) { const a = rot + i * 6.283 / g.k, px = cx + Math.cos(a) * R, py = cy + Math.sin(a) * R; i ? c.lineTo(px, py) : c.moveTo(px, py); }
      c.closePath(); c.lineWidth = u * .004; c.strokeStyle = hexA(P.ac[g.ci], .5); c.stroke();
      if (g.f) { c.fillStyle = hexA(P.ac[g.ci], .09); c.fill(); }
    }
  },
  waves(c, W, H, t, P, seed, o) {
    const u = Math.min(W, H), tt = t * o.speed, L = Math.max(3, Math.round(4 * o.density)), step = Math.max(6, W / 80);
    for (let i = 0; i < L; i++) {
      const base = H * (.52 + .4 * i / L), amp = u * (.025 + .012 * i), fr = 2 + i * .6, ph = tt * (.5 + .18 * i) + seed + i;
      c.beginPath(); c.moveTo(0, H);
      for (let x = 0; x <= W + step; x += step) c.lineTo(x, base + Math.sin(x / W * fr * 6.283 + ph) * amp + Math.sin(x / W * fr * 13.2 - ph * .7) * amp * .5);
      c.lineTo(W, H); c.closePath(); c.fillStyle = hexA(P.ac[i % 3], .16 + .05 * i); c.fill();
    }
  },
  grid(c, W, H, t, P, seed, o) {
    const tt = t * o.speed, hz = H * .62, u = Math.min(W, H), sr = u * .3, sx = W / 2, sy = hz - sr * .15;
    const g = c.createLinearGradient(0, sy - sr, 0, sy + sr); g.addColorStop(0, P.ac[2]); g.addColorStop(1, P.ac[0]);
    c.save(); c.beginPath(); c.arc(sx, sy, sr, 0, 6.283); c.clip(); c.fillStyle = g; c.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
    c.fillStyle = P.bg[0]; for (let i = 0; i < 7; i++) c.fillRect(sx - sr, sy + sr * (-.05 + i * .15), sr * 2, sr * .012 * (i + 1));
    c.restore();
    c.fillStyle = hexA(P.bg[0], .92); c.fillRect(0, hz, W, H - hz);
    c.strokeStyle = hexA(P.ac[1], .75); c.lineWidth = Math.max(1, u * .003);
    for (let k = -24; k <= 24; k++) { c.beginPath(); c.moveTo(W / 2 + k * W * .012, hz); c.lineTo(W / 2 + k * W * .22, H); c.stroke(); }
    const n = 14;
    for (let i = 0; i < n; i++) { const f = (i + ((tt * .5) % 1)) / n, y = hz + (H - hz) * f * f; c.globalAlpha = .25 + .75 * f; c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
    c.globalAlpha = 1;
  },
  bokeh(c, W, H, t, P, seed, o) {
    const u = Math.min(W, H), tt = t * o.speed, n = Math.round(16 * o.density);
    const A = objs('b' + seed + '_' + n, n, r => ({ x: r(), y: r(), s: .05 + r() * .14, v: .01 + r() * .03, ph: r() * 6.28, ci: Math.floor(r() * 3) }), seed);
    c.globalCompositeOperation = 'screen';
    for (const b of A) {
      const x = ((b.x + tt * b.v * .5) % 1) * W, y = (b.y + Math.sin(tt * .3 + b.ph) * .05) * H, r = b.s * u * 1.6;
      const g = c.createRadialGradient(x, y, r * .1, x, y, r);
      g.addColorStop(0, hexA(P.ac[b.ci], .38)); g.addColorStop(.8, hexA(P.ac[b.ci], .18)); g.addColorStop(1, hexA(P.ac[b.ci], 0));
      c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 6.283); c.fill();
    }
    c.globalCompositeOperation = 'source-over';
  },
  stars(c, W, H, t, P, seed, o) {
    const u = Math.min(W, H), tt = t * o.speed, n = Math.round(140 * o.density);
    const A = objs('s' + seed + '_' + n, n, r => ({ x: r(), y: r(), s: r(), ph: r() * 6.28, sp: .5 + r() * 2 }), seed);
    c.fillStyle = P.text;
    for (const s of A) {
      const x = ((s.x + tt * .004 * (.3 + s.s)) % 1) * W;
      c.globalAlpha = .25 + .75 * (.5 + .5 * Math.sin(tt * s.sp + s.ph));
      c.beginPath(); c.arc(x, s.y * H, u * (.0015 + s.s * .003), 0, 6.283); c.fill();
    }
    c.globalAlpha = 1;
    const cyc = (tt * .22 + seed * .13) % 1;
    if (cyc < .1) {
      const p = cyc / .1, x = W * (.15 + .55 * ((seed * .37) % 1)) + p * W * .35, y = H * .08 + p * H * .22, L = u * .25;
      const g = c.createLinearGradient(x, y, x - L, y - L * .6); g.addColorStop(0, hexA(P.ac[1], .9)); g.addColorStop(1, hexA(P.ac[1], 0));
      c.strokeStyle = g; c.lineWidth = u * .004; c.beginPath(); c.moveTo(x, y); c.lineTo(x - L, y - L * .6); c.stroke();
    }
  },
  rays(c, W, H, t, P, seed, o) {
    const tt = t * o.speed, cx = W / 2, cy = H * .42, R = Math.hypot(W, H), n = Math.max(8, Math.round(14 * o.density)), rot = tt * .06;
    c.globalCompositeOperation = 'screen';
    for (let i = 0; i < n; i++) { const a0 = rot + i * 6.283 / n; c.beginPath(); c.moveTo(cx, cy); c.arc(cx, cy, R, a0, a0 + 3.14159 / n); c.closePath(); c.fillStyle = hexA(P.ac[i % 3], .1); c.fill(); }
    const g = c.createRadialGradient(cx, cy, 0, cx, cy, Math.min(W, H) * .6);
    g.addColorStop(0, hexA(P.ac[0], .35)); g.addColorStop(1, hexA(P.ac[0], 0)); c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.globalCompositeOperation = 'source-over';
  },
  matrix(c, W, H, t, P, seed, o) {
    const u = Math.min(W, H), tt = t * o.speed, fs = Math.max(14, u * .045), cols = Math.floor(W / fs), rows = Math.ceil(H / fs);
    const CH = 'অআইউএওকখগঘচছজঝটঠডঢণতথদধনপফবভমযরলশষসহ০১২৩৪৫৬৭৮৯01';
    c.font = `${fs * .9}px "Noto Sans Bengali","Nirmala UI",monospace`; c.textAlign = 'center'; c.textBaseline = 'middle';
    const step = Math.max(1, Math.round(2 / o.density));
    for (let i = 0; i < cols; i++) {
      if ((i * 7 + seed) % step) continue;
      const h = hash(i * 31 + seed), head = (tt * (3 + h * 7) + h * rows * 3) % (rows + 14), len = 8 + Math.floor(h * 10);
      for (let k = 0; k < len; k++) {
        const row = Math.floor(head) - k; if (row < 0 || row >= rows) continue;
        const ch = CH[Math.floor(hash(i * 131 + row * 17 + (k === 0 ? Math.floor(tt * 8) : 0)) * CH.length)];
        c.globalAlpha = (1 - k / len) * .8; c.fillStyle = k === 0 ? P.text : P.ac[0]; c.fillText(ch, i * fs + fs / 2, row * fs + fs / 2);
      }
    }
    c.globalAlpha = 1;
  }
};

/* ---------- text layout ---------- */
function layout(c, text, fs, maxW, fontFn) {
  c.font = fontFn(fs);
  const words = text.split(/\s+/).filter(Boolean), sp = c.measureText(' ').width, lines = [];
  let cur = [], w = 0;
  for (const wd of words) {
    const ww = c.measureText(wd).width;
    if (cur.length && w + sp + ww > maxW) { lines.push({ words: cur, w }); cur = []; w = 0; }
    w += (cur.length ? sp : 0) + ww; cur.push({ t: wd, w: ww });
  }
  if (cur.length) lines.push({ words: cur, w });
  return { lines, sp };
}
function roundRect(c, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2); c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
function drawCover(c, img, W, H) {
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height; if (!iw || !ih) return;
  const s = Math.max(W / iw, H / ih), w = iw * s, h = ih * s; c.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
}

/* ---------- timeline ---------- */
function pickBg(S, s, i) {
  if (s && s.bg && s.bg !== 'auto') return s.bg;
  if (S.bgStyle === 'mix') return MIX[i % MIX.length];
  if (S.bgStyle === 'ai') return (s && BGLIST.includes(s.aiBg)) ? s.aiBg : MIX[i % MIX.length];
  return S.bgStyle;
}
function estDur(s, S) {
  const words = (s.narration || '').split(/\s+/).filter(Boolean).length;
  return clamp(words / (2.3 * (S.voiceSpeed || 1)), 2, 40);
}
function buildTimeline(S, scenes) {
  const items = []; let cur = 0, n = 0;
  const push = o => { o.start = cur; o.seed = n * 977 + 13; cur += o.dur; n++; items.push(o); };
  if (S.titleCard && S.titleText) push({ kind: 'title', cap: S.titleText, sub: S.subText, dur: 2.6, bg: pickBg(S, null, 0), delay: 0 });
  scenes.forEach((s, i) => {
    const hasAudio = S.ttsProv !== 'none' && s._buf;
    let dur = s.dur > 0 ? s.dur : (hasAudio ? s._buf.duration + .25 + S.pad : estDur(s, S) + .25 + S.pad);
    dur = Math.max(1.5, dur);
    const cap = S.capSrc === 'off' ? '' : (S.capSrc === 'short' && s.caption ? s.caption : s.narration);
    push({ kind: 'scene', idx: i, cap, narr: s.narration, icon: s.icon, img: s._img || null, bg: pickBg(S, s, i), dur, delay: .25, buf: hasAudio ? s._buf : null });
  });
  if (S.outro && S.outroText) push({ kind: 'outro', cap: S.outroText, sub: S.watermark, dur: 2.8, bg: pickBg(S, null, items.length), delay: 0 });
  return { items, total: cur };
}

/* ---------- renderer ---------- */
class Renderer {
  constructor(canvas) {
    this.cv = canvas; this.c = canvas.getContext('2d');
    this.off = document.createElement('canvas'); this.offc = this.off.getContext('2d');
    this.layer = document.createElement('canvas'); this.lc = this.layer.getContext('2d');
    const n = document.createElement('canvas'); n.width = n.height = 200;
    const x = n.getContext('2d'), d = x.createImageData(200, 200);
    for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = Math.random() * 255; d.data[i + 3] = 255; }
    x.putImageData(d, 0, 0); this.noise = n;
  }
  setSize(W, H) { for (const k of [this.cv, this.off, this.layer]) { k.width = W; k.height = H; } this.W = W; this.H = H; }
  draw(t, S, tl, assets) {
    const filt = GRADES[S.grade] || '';
    if (filt && 'filter' in this.c) {
      this.frame(this.offc, t, S, tl, assets);
      const c = this.c; c.save(); c.filter = filt; c.drawImage(this.off, 0, 0); c.restore();
    } else this.frame(this.c, t, S, tl, assets);
  }
  frame(c, t, S, tl, assets) {
    const P = PALETTES[S.theme] || PALETTES.neon, { items, total } = tl, W = this.W, H = this.H;
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    if (!items.length) { c.fillStyle = P.bg[0]; c.fillRect(0, 0, W, H); return; }
    t = clamp(t, 0, Math.max(0, total - .001));
    let i = 0; while (i + 1 < items.length && items[i + 1].start <= t) i++;
    const it = items[i], lt = t - it.start;
    const type = S.transition === 'random' ? TR_LIST[i % TR_LIST.length] : S.transition;
    const tr = Math.min(+S.transDur, it.dur * .45);
    if (i > 0 && type !== 'none' && lt < tr) {
      const prev = items[i - 1];
      this.item(c, prev, t - prev.start, S, P, assets);
      this.item(this.lc, it, lt, S, P, assets);
      this.trans(c, type, easeInOut(lt / tr), i);
    } else this.item(c, it, lt, S, P, assets);
    this.overlay(c, t, total, S, P);
  }
  trans(c, type, p, seed) {
    const W = this.W, H = this.H, L = this.layer, port = H > W;
    c.save();
    switch (type) {
      case 'fade': c.globalAlpha = p; c.drawImage(L, 0, 0); break;
      case 'flash': c.globalAlpha = p; c.drawImage(L, 0, 0); c.globalAlpha = Math.pow(Math.max(0, 1 - Math.abs(2 * p - 1)), 2) * .75; c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); break;
      case 'slide': c.drawImage(L, port ? 0 : (1 - p) * W, port ? (1 - p) * H : 0); break;
      case 'zoom': c.globalAlpha = p; c.translate(W / 2, H / 2); c.scale(1.3 - .3 * p, 1.3 - .3 * p); c.drawImage(L, -W / 2, -H / 2); break;
      case 'wipe': c.beginPath(); port ? c.rect(0, 0, W, H * p) : c.rect(0, 0, W * p, H); c.clip(); c.drawImage(L, 0, 0); break;
      case 'circle': c.beginPath(); c.arc(W / 2, H / 2, p * Math.hypot(W, H) / 2, 0, 6.283); c.clip(); c.drawImage(L, 0, 0); break;
      case 'glitch': {
        const n = 12, sh = H / n;
        for (let k = 0; k < n; k++) {
          const h = hash(k * 13 + seed * 7 + Math.floor(p * 9));
          if (h > p * 1.25) continue;
          const dx = (hash(k * 5 + seed) - .5) * W * .16 * (1 - p);
          c.drawImage(L, 0, k * sh, W, sh, dx, k * sh, W, sh);
        }
        if (p > .9) c.drawImage(L, 0, 0);
        break;
      }
    }
    c.restore();
  }
  item(c, it, lt, S, P, assets) {
    const W = this.W, H = this.H, u = Math.min(W, H), prog = clamp(lt / it.dur, 0, 1);
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    const ang = .9 + Math.sin(lt * .1 + it.seed) * .3, d = Math.hypot(W, H) / 2;
    const g = c.createLinearGradient(W / 2 - Math.cos(ang) * d, H / 2 - Math.sin(ang) * d, W / 2 + Math.cos(ang) * d, H / 2 + Math.sin(ang) * d);
    g.addColorStop(0, P.bg[0]); g.addColorStop(1, P.bg[1]); c.fillStyle = g; c.fillRect(0, 0, W, H);
    // camera layer
    c.save();
    const kb = +S.kenburns;
    if (kb > 0) {
      const dir = it.seed % 2 ? prog : 1 - prog, sc = 1 + .12 * kb * dir, pan = (prog - .5) * W * .025 * kb * ((it.seed % 3) - 1);
      c.translate(W / 2 + pan, H / 2); c.scale(sc, sc); c.translate(-W / 2, -H / 2);
    }
    const img = it.img || (it.kind === 'scene' ? assets.bgImg : null);
    const o = { speed: +S.bgSpeed, density: +S.density };
    if (img) {
      drawCover(c, img, W, H); c.fillStyle = `rgba(0,0,0,${S.dim})`; c.fillRect(-W, -H, W * 3, H * 3);
      BG.particles(c, W, H, lt, P, it.seed, { speed: o.speed, density: o.density * .6 });
    } else (BG[it.bg] || BG.aurora)(c, W, H, lt, P, it.seed, o);
    c.restore();
    // emoji icon
    if (it.kind === 'scene' && S.showIcon && it.icon) {
      const sz = u * .26, iy = S.capPos === 'top' ? H * .66 : S.capPos === 'center' ? H * .22 : H * (H > W ? .3 : .33);
      const pop = easeBack(clamp(lt / .7, 0, 1)), bob = Math.sin(lt * 1.8) * u * .012;
      const gl = c.createRadialGradient(W / 2, iy, 0, W / 2, iy, sz * 1.3);
      gl.addColorStop(0, hexA(P.ac[0], .32)); gl.addColorStop(1, hexA(P.ac[0], 0)); c.fillStyle = gl; c.fillRect(0, 0, W, H);
      c.font = `${Math.max(8, sz * pop)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(it.icon, W / 2, iy + bob);
    }
    this.caption(c, it, lt, S, P);
    c.restore();
  }
  caption(c, it, lt, S, P) {
    const W = this.W, H = this.H, u = Math.min(W, H), text = (it.cap || '').trim();
    const isScene = it.kind === 'scene', font = f => `700 ${f}px "${S.font}","Nirmala UI","Noto Sans Bengali","Segoe UI",sans-serif`;
    const lbH = H * (+S.letterbox) / 100;
    if (it.kind !== 'scene' && it.sub) {
      c.font = font(u * .045); c.fillStyle = hexA(P.ac[1], 1);
    }
    if (!text) return;
    const rtl = /[\u0600-\u06FF]/.test(text);
    let fs = u * S.capSize / 100 * (isScene ? 1 : 1.6);
    const maxW = W * (H > W ? .84 : .76), maxH = H * (isScene ? .32 : .5);
    let L;
    for (let k = 0; k < 12; k++) { L = layout(c, text, fs, maxW, font); if (L.lines.length * fs * 1.38 <= maxH) break; fs *= .9; }
    const lh = fs * 1.38, totH = L.lines.length * lh;
    let cy;
    if (!isScene) cy = H * .47;
    else if (S.capPos === 'top') cy = H * .15 + lbH + totH / 2;
    else if (S.capPos === 'center') cy = H * .5;
    else cy = H * (H > W ? .8 : .91) - lbH - totH / 2;
    // word timing
    const all = []; let totalCh = 0;
    for (const ln of L.lines) for (const w of ln.words) totalCh += w.t.length + 1;
    let acc = 0;
    L.lines.forEach((ln, li) => {
      let x = W / 2 - ln.w / 2; const ws = rtl ? ln.words.slice().reverse() : ln.words;
      if (rtl) ws.forEach(w => w.__i = ln.words.indexOf(w));
      ln.words.forEach(w => { w.f0 = acc / totalCh; acc += w.t.length + 1; w.f1 = acc / totalCh; });
      for (const w of ws) { w.x = x; w.li = li; x += w.w + L.sp; }
    });
    const s0 = .15, s1 = Math.max(.6, it.dur - .4), p = clamp((lt - s0) / (s1 - s0), 0, 1);
    const anim = isScene ? S.capAnim : 'pop';
    let alpha = 1, yoff = 0, xoff = 0, sc = 1;
    const a = clamp(lt / (anim === 'pop' ? .45 : .5), 0, 1);
    if (anim === 'fade') { alpha = easeOut(a); yoff = (1 - easeOut(a)) * fs * .8; }
    else if (anim === 'pop') { alpha = Math.min(1, a * 3); sc = .8 + .2 * easeBack(a); }
    else if (anim === 'slide') { alpha = easeOut(a); xoff = -(1 - easeOut(a)) * W * .2; }
    else if (anim === 'word' || anim === 'type') alpha = Math.min(1, lt / .15);
    c.save();
    c.translate(W / 2 + xoff, cy + yoff); c.scale(sc, sc); c.translate(-W / 2, -cy);
    const style = S.capStyle;
    if (style === 'box' || !isScene) {
      const mw = Math.max(...L.lines.map(l => l.w)), pad = fs * .55;
      c.globalAlpha = alpha * (style === 'box' ? 1 : .55); c.fillStyle = P.cap;
      roundRect(c, W / 2 - mw / 2 - pad, cy - totH / 2 - pad * .7, mw + pad * 2, totH + pad * 1.4, fs * .5); c.fill();
    }
    c.font = font(fs); c.textAlign = 'left'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    for (const ln of L.lines) for (const w of ln.words) {
      const y = cy - totH / 2 + w.li * lh + lh / 2;
      let txt = w.t, vis = 1, col = P.text;
      if (anim === 'word') vis = clamp((p - w.f0) * 16, 0, 1);
      else if (anim === 'type') {
        const gr = graphemes(w.t), k = clamp((p - w.f0) / (w.f1 - w.f0), 0, 1);
        txt = gr.slice(0, Math.ceil(gr.length * k)).join(''); vis = txt ? 1 : 0;
      }
      if (!vis) continue;
      if (style === 'karaoke' && isScene) col = p >= w.f1 ? P.hi : (p >= w.f0 ? P.hi : P.text);
      if (style === 'karaoke' && isScene && p < w.f0) c.globalAlpha = alpha * vis * .7; else c.globalAlpha = alpha * vis;
      if (style === 'outline' || style === 'karaoke') {
        c.strokeStyle = 'rgba(0,0,0,.92)'; c.lineWidth = fs * .17; c.strokeText(txt, w.x, y);
      } else if (style === 'neon' && isScene) {
        c.shadowColor = P.ac[1]; c.shadowBlur = fs * .6; c.fillStyle = col; c.fillText(txt, w.x, y); c.fillText(txt, w.x, y); c.shadowBlur = 0;
      } else if (style === 'plain') { c.shadowColor = 'rgba(0,0,0,.75)'; c.shadowBlur = fs * .22; c.shadowOffsetY = fs * .05; }
      c.fillStyle = col; c.fillText(txt, w.x, y); c.shadowBlur = 0; c.shadowOffsetY = 0;
    }
    // subtitle for title and end cards
    if (!isScene && it.sub) {
      c.globalAlpha = alpha * easeOut(clamp((lt - .3) / .5, 0, 1));
      c.font = font(u * .045); c.fillStyle = P.ac[1]; c.textAlign = 'center';
      c.fillText(it.sub, W / 2, cy + totH / 2 + u * .09);
      const bw = u * .28 * easeOut(clamp(lt / .9, 0, 1));
      c.fillStyle = P.ac[0]; c.fillRect(W / 2 - bw / 2, cy - totH / 2 - u * .07, bw, Math.max(3, u * .008));
    }
    c.restore();
  }
  overlay(c, t, total, S, P) {
    const W = this.W, H = this.H, u = Math.min(W, H);
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    if (S.vignette) {
      const g = c.createRadialGradient(W / 2, H / 2, u * .3, W / 2, H / 2, Math.hypot(W, H) * .56);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.62)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    }
    if (S.grain) {
      const f = Math.floor(t * S.fps), ox = (f * 53) % 200, oy = (f * 97) % 200;
      c.save(); c.globalAlpha = .08; c.globalCompositeOperation = 'overlay'; c.translate(-ox, -oy);
      c.fillStyle = c.createPattern(this.noise, 'repeat'); c.fillRect(0, 0, W + 200, H + 200); c.restore();
    }
    const lb = H * (+S.letterbox) / 100;
    if (S.watermark) {
      c.globalAlpha = .7; c.font = `700 ${u * .032}px "${S.font}","Nirmala UI",sans-serif`; c.fillStyle = P.text; c.textAlign = 'right'; c.textBaseline = 'middle';
      c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowBlur = 6; c.fillText(S.watermark, W - u * .05, lb + u * .06 + (H > W ? H * .02 : 0)); c.shadowBlur = 0; c.globalAlpha = 1;
    }
    if (S.progress && total > 0) {
      const bh = Math.max(4, H * .006); c.fillStyle = 'rgba(255,255,255,.14)'; c.fillRect(0, H - bh - lb, W, bh);
      c.fillStyle = P.ac[0]; c.fillRect(0, H - bh - lb, W * clamp(t / total, 0, 1), bh);
    }
    if (lb > 0) { c.fillStyle = '#000'; c.fillRect(0, 0, W, lb); c.fillRect(0, H - lb, W, lb); }
    c.restore();
  }
}

global.Engine = { PALETTES, BGLIST, Renderer, buildTimeline, estDur, clamp };
})(window);

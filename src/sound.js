/* いろよせ — 音源・自動演奏・効果音。音声ファイルは使わず、すべてその場で作る。譜面は songs.js */
'use strict';
{
const PC = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
const KINDS = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], M7: [0, 4, 7, 11], sus: [0, 5, 7], o: [0, 3, 6] };
const WHITE = Object.values(PC); // 白鍵
const pitch = s => { const m = /^([a-g])([#b]?)(\d)$/.exec(s); return PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12 * (+m[3] + 1); };
const chord = s => { const m = /^([A-G])([#b]?)(.*)$/.exec(s), root = (PC[m[1].toLowerCase()] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12; return { root, iv: KINDS[m[3]] }; };
const PINCH = { k: 'x...x...x...x...', s: '....x..x....x.xx', h: 'xxxxxxxxxxxxxxxx', bass: 'r.o.r.o.r.o.r.n.', arp: '0121012101210121' }; // ピンチのとき、同じ曲にかぶせる伴奏
const FILL = { s: '........x.x.xxxx', t: '....x.x.........' };

/* 譜面 → 16分音符ごとの「鳴らすもの」の列 */
function parseSong(song) {
  const steps = []; let loop = 0; const list = [...song.order];
  list.forEach((name, n) => {
    if (n === (song.loop || 0)) loop = steps.length;
    const p = song.parts[name], chs = p.ch.split(' ').map(b => b.split(',').map(chord)), base = steps.length, at = i => { const b = chs[i >> 4]; return b[b.length > 1 && i % 16 >= 8 ? 1 : 0]; }, total = chs.length * 16;
    const next = i => (i + 1 < total ? at(i + 1) : chord(song.parts[list[n + 1] || list[song.loop || 0]].ch.split(/[ ,]/)[0]));
    const bassOf = (pat, i) => { // 低音。「-」が続くぶんのばす
      const q = pat && pat[i % 16]; if (!q || q === '.' || q === '-') return null;
      const c = at(i), low = r => (r < 4 ? r + 48 : r + 36); let len = 1; while (i % 16 + len < 16 && pat[i % 16 + len] === '-') len++;
      const r = low(c.root), nx = low(next(i - i % 4 + 3).root); return [q === 'r' ? r : q === 'f' ? r + c.iv[2] - (r > 47 ? 12 : 0) : q === 'o' ? r + 12 : nx === r ? r + c.iv[2] - 12 : nx > r ? nx - (WHITE.includes((nx + 11) % 12) ? 1 : 2) : nx + (WHITE.includes((nx + 1) % 12) ? 1 : 2), len];
    };
    const arpOf = (pat, i) => { const q = pat && pat[i % 16]; if (!q || q === '.') return 0; const c = at(i), k = +q; return 60 + c.root - (c.root > 7 ? 12 : 0) + c.iv[k % c.iv.length] + 12 * Math.floor(k / c.iv.length); };
    for (let i = 0; i < total; i++) {
      const c = at(i), s = { tones: c.iv.map(v => (c.root + v) % 12), tone: p.tone, bass: bassOf(p.bass, i), arp: arpOf(p.arp, i), hot: { bass: bassOf(PINCH.bass, i), arp: arpOf(PINCH.arp, i) }, drums: '' };
      const last = i >= total - 16 && !song.once, j = i % 16; if (i === 0 && !song.once) s.drums += 'c';
      if (last && j >= 8 && p.s) { for (const d of 'ks') if ((d === 'k' ? p.k : FILL.s)[j] === 'x') s.drums += d; } else for (const d of 'ksho') if (p[d] && p[d][j] === 'x') s.drums += d;
      if (last && p.s && FILL.t[j] === 'x') s.drums += 't';
      s.hot.drums = 'ksh'.split('').filter(d => PINCH[d][j] === 'x').join('') + (i === 0 ? 'c' : '');
      if (p.comp && p.comp[j] === 'x') s.comp = c.iv.slice(0, 3).map(v => 60 + (c.root + v) % 12).sort((a, b) => a - b);
      steps.push(s);
    }
    let i = base; for (const w of p.lead.replace(/\|/g, ' ').trim().split(/\s+/)) {
      const [a, len] = w.split(':'); if (a !== '-') {
        const m = pitch(a), s = steps[i]; s.lead = [m, +len];
        if (p.duo) for (let d = 3; d < 13; d++) if (s.tones.includes((m - d) % 12)) { s.duo = m - d; break; } // 下のハモリは、和音の中でいちばん近い音
      } i += +len;
    }
  });
  return { steps, loop };
}

/* 音色。[波形の幅, 音量, 減衰後の割合, 減衰の速さ, 高音の削り] */
const TONES = { lead: [.25, .2, .62, .09, 5200], warm: [.5, .19, .7, .12, 3600], soft: [.5, .19, .45, .16, 2600], bell: [.125, .22, .12, .22, 6000] };
const PENTA = [0, 2, 4, 7, 9], deg = n => PENTA[((n % 5) + 5) % 5] + 12 * Math.floor(n / 5); // 曲の調に必ず合う5音。効果音はこの上で鳴らす
const hz = m => 440 * 2 ** ((m - 69) / 12);
// 対戦相手の声。[波形の幅, 高さ, 攻撃のふし, あせり, 負け]
const VOICES = [null, [.5, 17, [0, 4, 7], [5, 3], [4, 2, 0, -3]], [.25, 24, [7, 12], [7, 6, 7], [12, 7, 3, 0]], [.5, 12, [0, 0, 5], [3, 0, 3], [5, 3, 0, -5]], [.25, 19, [0, 7, 12, 7], [8, 7], [7, 5, 3, 0]], [.125, 24, [0, 2, 4, 7, 9], [9, 7, 9], [9, 7, 4, 2, 0]],
  [.5, 0, [0, 0], [1, 0], [0, -2, -5]], [.25, 12, [0, 3, 6], [6, 5], [6, 3, 0, -3]], [.125, 7, [0, 12, 0, 12], [12, 0, 12], [12, 0, -5, -12]], [.25, 14, [0, 5, 9, 12], [9, 8], [12, 9, 5, 0]], [.5, 5, [0, 7, 12, 19], [7, 6, 5], [12, 7, 3, 0, -5, -12]]];

class Sound {
  constructor() { this.ac = null; this.bgm = 5; this.fx = 8; this.want = null; this.now = null; this.parsed = {}; this.key = -5; this.gate = {}; this.held = false; this.asked = 0; this.hot = false; this.pace = 1; }

  /* ---- 土台 ---- */
  attach(ac) { // 音楽と効果音を別々の音量にし、最後に音割れ止めを通す
    this.ac = ac; const g = (v, to) => { const n = ac.createGain(); n.gain.value = v; n.connect(to); return n; };
    const lim = ac.createDynamicsCompressor(); lim.threshold.value = -9; lim.knee.value = 6; lim.ratio.value = 14; lim.attack.value = .003; lim.release.value = .14; lim.connect(g(.78, ac.destination)); // 音割れ止めのあとにも余裕を残す
    this.out = g(.9, lim); this.music = g(0, this.out); this.duckG = g(1, this.music); this.se = g(0, this.out); this.level();
    const len = ac.sampleRate, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0); let seed = 9, v = 0; // ざらついた昔風の雑音（同じ値を少しの間たもつ）
    const hold = Math.max(1, Math.round(ac.sampleRate / 16000)); for (let i = 0; i < len; i++) { if (i % hold === 0) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; v = seed / 0x3fffffff - 1; } d[i] = v; } this.noise = buf;
    this.waves = {}; for (const w of [.125, .25, .5]) { const n = 26, re = new Float32Array(n), im = new Float32Array(n); for (let k = 1; k < n; k++) re[k] = 2 / (k * Math.PI) * Math.sin(k * Math.PI * w) * (1 - (k / n) ** 2 * .7); this.waves[w] = ac.createPeriodicWave(re, im); }
  }
  level() { if (!this.ac) return; const t = this.ac.currentTime, c = v => (v / 10) ** 1.6; this.music.gain.setTargetAtTime(c(this.bgm) * 1.05, t, .02); this.se.gain.setTargetAtTime(c(this.fx) * 2, t, .02); }
  volume(bgm, fx) { this.bgm = bgm; this.fx = fx; this.level(); }
  wake() { // 画面に触れたときに呼ぶ。ブラウザは触れるまで音を出させてくれない
    if (!this.bgm && !this.fx) return;
    try {
      if (!this.ac) { try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch { /* 対応していない端末 */ } this.attach(new (window.AudioContext || window.webkitAudioContext)()); this.ac.onstatechange = () => this.run(); this.timer = setInterval(() => this.run(), 40); }
      if (this.ac.state !== 'running' && !document.hidden) { this.asked = performance.now(); this.ac.resume().then(() => this.run(), () => {}); }
    } catch { this.ac = null; }
  }
  sleep(on) { if (!this.ac) return; if (on) this.ac.suspend().catch(() => {}); else this.wake(); }
  get on() { return !!this.ac && (this.ac.state === 'running' || performance.now() - this.asked < 250); }

  /* ---- 音の部品 ---- */
  tone(bus, t, m, dur, o = {}) { // o: w波形の幅 or 種類, v音量, s減衰後の割合, d減衰の速さ, to終わりの高さ, vib, det, a立ち上がり
    const ac = this.ac, osc = ac.createOscillator(), g = ac.createGain(), v = o.v || .1, a = o.a || .003, end = t + dur + .05, w = o.w || .25;
    if (typeof w === 'string') osc.type = w; else osc.setPeriodicWave(this.waves[w]);
    osc.frequency.setValueAtTime(hz(m), t); if (o.to !== undefined) osc.frequency.exponentialRampToValueAtTime(hz(o.to), t + dur); if (o.det) osc.detune.value = o.det;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.setTargetAtTime(v * (o.s === undefined ? .001 : o.s), t + a, o.d || dur / 3.5); g.gain.setTargetAtTime(0, t + dur, .012);
    if (o.vib) { const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 5.6; lg.gain.setValueAtTime(0, t + .16); lg.gain.linearRampToValueAtTime(o.vib, t + .34); l.connect(lg).connect(osc.detune); l.start(t); l.stop(end); }
    osc.connect(g).connect(bus); osc.start(t); osc.stop(end); return g;
  }
  hiss(bus, t, dur, v, type, f, to, q = .8) { // 雑音。f から to へこもり方を動かせる
    const ac = this.ac, n = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain(); n.buffer = this.noise; n.loop = true; fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f, t); if (to) fl.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0008, t + dur); n.connect(fl).connect(g).connect(bus); n.start(t, (t * 7.3) % .9); n.stop(t + dur + .02); return g;
  }
  pan(x) { const k = 'p' + x; if (!this[k]) { if (!this.ac.createStereoPanner) return this.se; const p = this.ac.createStereoPanner(); p.pan.value = x; p.connect(this.se); this[k] = p; } return this[k]; }
  drum(p, t, d, hot) {
    const b = p.drums, v = hot ? 1.08 : 1;
    if (d === 'k') { this.tone(b, t, 57, .13, { w: 'sine', v: .34 * v, to: 28, d: .055 }); this.tone(b, t, 69, .04, { w: 'triangle', v: .16 * v, to: 45 }); this.hiss(b, t, .014, .14, 'highpass', 1500); }
    else if (d === 's') { this.hiss(b, t, .13, .4 * v, 'bandpass', 2600, 1700, .6); this.tone(b, t, 57, .07, { w: 'triangle', v: .22, to: 47 }); }
    else if (d === 'h') this.hiss(b, t, .035, (p.pos % 4 === 0 ? .15 : .1) * v, 'highpass', 7500);
    else if (d === 'o') this.hiss(b, t, .16, .09, 'highpass', 6500);
    else if (d === 't') this.tone(b, t, p.pos % 8 < 6 ? 55 : 50, .16, { w: 'triangle', v: .34, to: 38 });
    else if (d === 'c') this.hiss(b, t, .9, .17, 'highpass', 4200, 6500);
  }

  /* ---- 自動演奏 ---- */
  play(id, o = {}) { // 曲を頭から。端末がまだ音を許していなければ、許された時点で始める
    if (this.want && this.want.id === id && !o.again && this.now && this.now.id === id) return;
    this.want = { id, ...o }; this.held = false; this.halt(o.fade === undefined ? .06 : o.fade); this.hot = !!o.hot; this.pace = o.pace || 1; this.key = SONG(id).key + (o.key || 0); this.run();
  }
  stop(fade = .25) { this.want = null; this.held = false; this.halt(fade); }
  halt(fade) { const p = this.now; this.now = null; if (!p) return; const t = this.ac.currentTime; p.bus.gain.cancelScheduledValues(t); p.bus.gain.setTargetAtTime(0, t, Math.max(.008, fade / 3)); setTimeout(() => { try { p.bus.disconnect(); } catch { /* 済み */ } }, fade * 1000 + 700); }
  hold(on) { // 一時停止。止めた小節の頭から続ける
    if (on === this.held) return; this.held = on; const p = this.now; if (on && p) { this.halt(.05); this.want = { ...this.want, from: p.pos - p.pos % 16, lap: p.lap }; } else if (!on) this.run();
  }
  mood(hot, pace = 1) { this.hot = hot; this.pace = pace; }
  begin(w, t) {
    const ac = this.ac, s = SONG(w.id), c = this.parsed[w.id] || (this.parsed[w.id] = parseSong(s)), bus = ac.createGain(); bus.gain.value = (s.vol || 1) * .8; bus.connect(this.duckG);
    const mk = (v, freq, x) => { const g = ac.createGain(); g.gain.value = v; let n = g; if (freq) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq; f.Q.value = .4; n = n.connect(f); } if (x && ac.createStereoPanner) { const q = ac.createStereoPanner(); q.pan.value = x; n = n.connect(q); } n.connect(bus); return g; };
    const p = { id: w.id, s, c, bus, t, pos: w.from || 0, lap: w.lap || 0, key: s.key + (w.key || 0), bpm: s.bpm * (w.rate || 1), hot: this.hot, lead: {}, drums: mk(.8), bass: mk(1, 1300), arp: mk(1, 4200, -.32), comp: mk(1, 3000, .3), duo: mk(1, 3600, .22) };
    for (const k in TONES) p.lead[k] = null; p.mk = mk;
    const dl = ac.createDelay(1), fb = ac.createGain(), lp = ac.createBiquadFilter(), wet = ac.createGain(); dl.delayTime.value = Math.min(.9, 45 / p.bpm); fb.gain.value = .28; lp.type = 'lowpass'; lp.frequency.value = 2200; wet.gain.value = .2; dl.connect(lp); lp.connect(fb).connect(dl); lp.connect(wet).connect(bus); p.echo = dl;
    return p;
  }
  run() { // 少し先の分まで予約する。40msごとに呼ばれる
    const ac = this.ac; if (!ac || ac.state !== 'running' || !this.want || this.held || !this.bgm) { if (this.now && !this.bgm) this.hush(); return; }
    if (!this.now) { this.now = this.begin(this.want, ac.currentTime + .05 + (this.want.wait || 0)); this.key = this.now.key + this.mod(this.now); }
    const p = this.now; if (p.t < ac.currentTime - .02) p.t = ac.currentTime + .03;
    while (this.now === p && p.t < ac.currentTime + .17) this.advance(p);
  }
  hush() { const p = this.now; this.halt(.05); this.want = { ...this.want, from: p.pos - p.pos % 16, lap: p.lap }; }
  mod(p) { return p.s.mod ? p.s.mod[p.lap % p.s.mod.length] : 0; } // 1周ごとに転調して、長く遊んでも飽きにくくする
  advance(p) {
    if (p.pos >= p.c.steps.length) { if (p.s.once) { const n = this.want && this.want.then; this.now = null; this.want = n ? { id: n } : null; if (n) { this.now = this.begin(this.want, p.t + .35); this.key = this.now.key; } return; } p.pos = p.c.loop; p.lap++; this.key = p.key + this.mod(p); }
    if (p.pos % 4 === 0 && p.hot !== this.hot && !p.s.once) { p.hot = this.hot; if (p.hot) this.drum(p, p.t, 'c'); }
    const sp = 15 / (p.bpm * (p.s.once ? 1 : this.pace) * (p.hot ? 1.12 : 1)), sw = p.s.swing && !p.hot && p.pos % 4 === 2 ? sp * p.s.swing * 2 : 0; this.step(p, p.c.steps[p.pos], p.t + sw, sp); p.t += sp; p.pos++;
  }
  step(p, s, t, sp) {
    const hot = p.hot && !p.s.once, k = p.key + this.mod(p), q = hot ? s.hot : s;
    for (const d of q.drums) this.drum(p, t, d, hot);
    if (q.bass) { const [m, n] = q.bass, d = n * sp * .86; this.tone(p.bass, t, m + k, d, { w: 'triangle', v: .19, s: .8, d: .1 }); this.tone(p.bass, t, m + k, d, { w: .5, v: hot ? .16 : .12, s: .5, d: .08 }); }
    if (q.arp) this.tone(p.arp, t, q.arp + k + (hot ? 12 : 0), sp * (hot ? .8 : 1.5), { w: hot ? .125 : .5, v: hot ? .11 : .085 });
    if (s.comp && !hot) for (const m of s.comp) this.tone(p.comp, t, m + k, sp * 1.3, { w: .5, v: .055 });
    if (s.lead) {
      const [m, n] = s.lead, [w, v, su, de, cut] = TONES[s.tone], d = n * sp * (n > 1 ? .93 : .8), vv = v * (hot ? 1.22 : 1); if (!p.lead[s.tone]) { p.lead[s.tone] = p.mk(1, cut); p.lead[s.tone].connect(p.echo); } const b = p.lead[s.tone], vib = n >= 4 ? 16 : 0;
      this.tone(b, t, m + k, d, { w, v: vv, s: su, d: de, vib }); this.tone(b, t, m + k, d, { w, v: vv * .35, s: su, d: de, det: 9, vib });
      if (s.duo) this.tone(p.duo, t, s.duo + k, d, { w: .25, v: .085, s: .6, d: .1 });
    }
  }
  duck(to, sec) { if (!this.ac) return; const t = this.ac.currentTime, g = this.duckG.gain; g.cancelScheduledValues(t); g.setTargetAtTime(to, t, .015); g.setTargetAtTime(1, t + sec, .12); } // 大きな音のあいだ曲を少し引っこめる

  /* ---- 効果音 ---- */
  fire(name, ...a) { if (this.fx && this.on) try { const t = this.ac.currentTime + .004; FX[name].call(this, t, ...a); } catch (e) { this.err = name + ': ' + e.message; } } // 音が出なくても遊べる
  often(k, sec, t) { if (t - (this.gate[k] || -9) < sec) return true; this.gate[k] = t; return false; } // 同じ音の重なりすぎを防ぐ
  run5(t, list, gap, o, root = 72 + this.key) { list.forEach((n, i) => this.tone(o.bus || this.se, t + i * gap, root + deg(n), o.len || .16, { s: .3, d: .05, ...o })); }
}

const FX = {
  /* 手元 */
  grab(t) { this.tone(this.se, t, 79 + this.key, .03, { w: 'triangle', v: .2 }); },
  swap(t) { const up = this.flip = !this.flip; this.hiss(this.se, t, .022, .2, 'highpass', 3800); this.tone(this.se, t, 72 + this.key + (up ? 7 : 4), .035, { w: .25, v: .11 }); this.tone(this.se, t + .03, 72 + this.key + (up ? 12 : 9), .04, { w: .25, v: .1 }); },
  land(t) { if (this.often('land', .05, t)) return; this.tone(this.se, t, 64, .06, { w: 'triangle', v: .22, to: 47 }); this.hiss(this.se, t, .025, .16, 'bandpass', 900); },
  raise(t) { const n = this.lift = t - (this.liftAt || -9) < .5 ? Math.min(7, (this.lift || 0) + 1) : 0; this.liftAt = t; this.tone(this.se, t, 67 + this.key + deg(n), .06, { w: .5, v: .1, to: 69 + this.key + deg(n) }); this.hiss(this.se, t, .03, .08, 'bandpass', 1300); },
  deny(t) { for (const d of [0, .08]) this.tone(this.se, t + d, 45, .06, { w: .5, v: .11, to: 43 }); },
  /* 消える */
  match(t, size, chain) { this.tone(this.se, t, 84 + this.key + deg(Math.min(5, chain)), .05, { w: .125, v: .12 }); this.tone(this.se, t + .045, 91 + this.key, .12, { w: .125, v: .11 }); this.hiss(this.se, t, .12, .08 + Math.min(.07, size * .008), 'highpass', 6000, 9000); },
  pop(t, idx, chain) { // 1枚ごとに音階を上がる。連鎖が進むほど、始まりの音も高い
    const n = Math.min(13, idx - 1 + Math.max(0, chain - 1)), m = 72 + this.key + deg(n), hi = Math.min(1, chain * .2); this.tone(this.se, t, m, .13, { w: .25, v: .24 }); this.tone(this.se, t, m + 12, .07, { w: 'triangle', v: .16 + hi * .08 }); this.hiss(this.se, t, .03, .14, 'highpass', 5000);
    if (chain > 3) this.tone(this.se, t + .04, m + 7, .09, { w: .125, v: .05 });
  },
  combo(t, n) { if (n > 6) { for (let i = 0; i < 10; i++) this.tone(this.se, t + i * .024, 72 + this.key + deg(i + 2), .1, { w: .125, v: .07 }); this.hiss(this.se, t, .3, .1, 'bandpass', 1500, 7000); } else this.run5(t, n === 4 ? [5, 7] : n === 5 ? [5, 7, 9] : [4, 5, 7, 9], .055, { w: .25, v: .09, len: .14 }); },
  chain(t, n) { // 連鎖の数だけ音が増え、厚くなる
    const k = Math.min(n, 9), list = Array.from({ length: Math.min(7, k + 1) }, (_, i) => k - 2 + i * (i > 3 ? 1 : 2) - (i > 3 ? -4 : 0)).map(v => Math.min(14, v)); this.run5(t, list, .048, { w: .5, v: n > 4 ? .055 : .075, len: .2 }); if (n > 2) this.run5(t + .012, list.map(v => v - 2), .048, { w: .25, v: .032, len: .2 });
    if (n > 3) { this.duck(.62, .35); this.tone(this.se, t, 45 + this.key, .3, { w: 'triangle', v: .17, to: 33 + this.key }); this.hiss(this.se, t, .3, .07 + k * .008, 'bandpass', 900, 5200); }
    if (n > 6) for (let i = 0; i < 6; i++) this.tone(this.se, t + .3 + i * .05, 96 + this.key + (i % 2 ? 7 : 0), .06, { w: .125, v: .045 });
  },
  praise(t, n) { // 連鎖が終わったごほうび。3段階
    const b = 72 + this.key, hit = (at, ms, len, v) => ms.forEach(m => this.tone(this.se, t + at, b + m, len, { w: .25, v, s: .4, d: .1 }));
    if (n < 5) { hit(0, [7, 4], .09, .07); hit(.1, [12, 7], .28, .08); }
    else if (n < 7) { this.duck(.5, .7); hit(0, [7, 4], .08, .07); hit(.09, [9, 4], .08, .07); hit(.18, [12, 7], .08, .07); hit(.3, [16, 12, 7], .45, .075); }
    else { this.duck(.4, 1.1); [[7, 4], [7, 4], [7, 4]].forEach((c, i) => hit(i * .07, c, .06, .07)); hit(.24, [12, 7, 4], .14, .07); hit(.4, [14, 9, 5], .14, .07); hit(.56, [19, 16, 12, 7], .7, .07); this.hiss(this.se, t + .56, .8, .09, 'highpass', 5000, 8000); for (let i = 0; i < 8; i++) this.tone(this.se, t + .6 + i * .05, b + deg(8 + i % 5), .08, { w: .125, v: .035 }); }
  },
  /* 進行 */
  count(t) { this.tone(this.se, t, 72 + this.key, .1, { w: .5, v: .13 }); this.tone(this.se, t, 84 + this.key, .05, { w: 'triangle', v: .1 }); },
  go(t) { for (const m of [79, 84, 88]) this.tone(this.se, t, m + this.key, .38, { w: .25, v: .08, s: .4, d: .12 }); this.hiss(this.se, t, .4, .1, 'highpass', 4000, 8000); },
  level(t) { this.run5(t, [0, 2, 3, 5, 7], .055, { w: .25, v: .085, len: .14 }); },
  wave(t) { [0, .13, .26].forEach((d, i) => { this.tone(this.se, t + d, 57 + this.key + i * 3, .16, { w: .5, v: .1, s: .4 }); this.tone(this.se, t + d, 69 + this.key + i * 3, .12, { w: .25, v: .05 }); }); this.hiss(this.se, t, .45, .09, 'bandpass', 500, 2600); },
  line(t) { this.run5(t, [5, 8, 7, 10], .07, { w: .5, v: .08, len: .2 }); this.hiss(this.se, t + .2, .4, .05, 'highpass', 6000, 9000); },
  last(t, n) { const m = n < 4 ? 84 : 79; this.tone(this.se, t, m + this.key, .07, { w: .5, v: .11 }); if (n < 4) this.tone(this.se, t + .1, m + this.key, .07, { w: .5, v: .08 }); },
  timeup(t) { this.duck(0, .6); for (let i = 0; i < 6; i++) this.tone(this.se, t + i * .07, 88 + this.key, .06, { w: .125, v: .09 }); this.tone(this.se, t + .44, 84 + this.key, .5, { w: .25, v: .1, s: .3 }); },
  alarm(t) { this.tone(this.se, t, 69 + this.key, .1, { w: .5, v: .075 }); this.tone(this.se, t + .13, 65 + this.key, .12, { w: .5, v: .075 }); },
  hit(t, dmg) { const h = Math.min(1, dmg / 20); this.tone(this.se, t, 50 + h * 6, .22 + h * .15, { w: .5, v: .16, to: 33 }); this.hiss(this.se, t, .16 + h * .2, .2 + h * .1, 'bandpass', 3000, 500, 1); for (const r of [0, 6.2, 13.1]) this.tone(this.se, t, 81 + r, .2, { w: 'triangle', v: .04 }); },
  /* おじゃま */
  warn(t) { [0, .13].forEach(d => this.tone(this.se, t + d, 81 + this.key, .09, { w: .5, v: .075, to: 79 + this.key })); },
  thud(t, n, metal, side) { // 大きいほど低く長い。鉄は金属の響き
    const b = side ? this.pan(.6) : this.se, z = Math.min(1, n / 24), v = side ? .3 : 1; this.tone(b, t, 47 - z * 6, .2 + z * .32, { w: 'sine', v: (.2 + z * .1) * v, to: 26 }); this.tone(b, t, 50 - z * 4, .09 + z * .08, { w: 'triangle', v: (.24 + z * .06) * v, to: 36 }); this.hiss(b, t, .12 + z * .3, (.36 + z * .14) * v, 'lowpass', 3200, 420);
    if (metal) [0, 8.9, 17.6, 25.3].forEach((r, i) => this.tone(b, t, 74 + r, .5 - i * .09, { w: i ? 'sine' : 'triangle', v: (.09 - i * .015) * v }));
    if (!side) { this.duck(.7 - z * .35, .12 + z * .25); if (n > 11) for (let i = 0; i < 5; i++) this.hiss(b, t + .16 + i * .06, .03, .07 - i * .01, 'bandpass', 900 + i * 260, 0, 3); }
  },
  crack(t) { for (let i = 0; i < 4; i++) this.hiss(this.se, t + i * .035, .03, .3 - i * .03, 'bandpass', 1500 + i % 2 * 1400, 0, 2.5); this.tone(this.se, t, 55, .1, { w: .5, v: .07, to: 43 }); },
  crumble(t, idx, chain, metal) { const n = Math.min(13, (idx - 1) % 10 + Math.max(0, chain - 1)), m = 60 + this.key + deg(n); this.tone(this.se, t, m, .09, { w: .5, v: .15 }); this.tone(this.se, t, m + 12, .06, { w: metal ? .125 : 'triangle', v: .12 }); this.hiss(this.se, t, .04, .2, 'bandpass', metal ? 4200 : 1700, 0, 1.6); },
  bang(t) { for (let i = 0; i < 3; i++) { this.tone(this.se, t + i * .08, 76 + this.key, .06, { w: .125, v: .1 }); this.tone(this.se, t + i * .08, 82 + this.key, .06, { w: .125, v: .07 }); } },
  attack(t, n) { const z = Math.min(1, n / 24); this.tone(this.se, t + .05, 60 + this.key, .34, { w: .25, v: .07 + z * .03, to: 84 + this.key + z * 7, s: .6 }); this.hiss(this.se, t, .42, .14 + z * .1, 'bandpass', 500, 5200, 1.2); this.tone(this.pan(.6), t + .7, 55, .12, { w: 'triangle', v: .16 + z * .14, to: 36 }); this.hiss(this.pan(.6), t + .7, .1, .09 + z * .09, 'bandpass', 1600); },
  incoming(t, n) { const z = Math.min(1, n / 24); this.tone(this.se, t, 84 + this.key, .4, { w: .25, v: .06 + z * .03, to: 57 + this.key, s: .6 }); this.hiss(this.se, t, .45, .1 + z * .08, 'bandpass', 4200, 600, 1.2); if (n > 6) [.45, .58, .71].forEach(d => this.tone(this.se, t + d, 64 + this.key, .08, { w: .5, v: .08 })); },
  voice(t, n, mood) { const v = VOICES[n]; if (!v) return; const [w, h, ...m] = v, list = m[mood], slow = mood === 2; list.forEach((x, i) => this.tone(this.pan(.45), t + .02 + i * (slow ? .13 : .065), 60 + h + x + this.key, slow ? .13 : .06, { w, v: .075, to: 60 + h + x + this.key + (slow ? -2 : 1), s: .6 })); },
  /* 画面 */
  tap(t) { this.tone(this.se, t, 79 + this.key, .05, { w: .25, v: .09 }); this.tone(this.se, t + .05, 84 + this.key, .1, { w: .25, v: .09 }); },
  back(t) { this.tone(this.se, t, 79 + this.key, .05, { w: .25, v: .08 }); this.tone(this.se, t + .05, 72 + this.key, .09, { w: .25, v: .08 }); },
  start(t) { this.run5(t, [0, 2, 3, 5], .05, { w: .25, v: .09, len: .13 }); this.hiss(this.se, t, .25, .07, 'bandpass', 900, 5000); },
  toggle(t) { this.tone(this.se, t, 84 + this.key, .04, { w: .5, v: .07 }); },
  ask(t) { [0, .09].forEach(d => this.tone(this.se, t + d, 69 + this.key, .06, { w: .5, v: .09 })); },
  pause(t) { [84, 79, 84, 79].forEach((m, i) => this.tone(this.se, t + i * .06, m + this.key, .05, { w: .5, v: .08 })); },
  tally(t) { if (this.often('tally', .045, t)) return; this.tone(this.se, t, 91 + this.key, .025, { w: .125, v: .05 }); },
  zoom(t) { this.hiss(this.se, t, .34, .2, 'bandpass', 500, 4200, 1.2); this.tone(this.se, t, 60 + this.key, .3, { w: .25, v: .07, to: 79 + this.key, s: .6 }); }, // 相手の盤面が中央へ
  smash(t) { this.duck(.45, .35); this.hiss(this.se, t, .4, .4, 'bandpass', 3600, 500); this.tone(this.se, t, 57, .3, { w: 'triangle', v: .3, to: 33 }); for (let i = 0; i < 8; i++) { this.tone(this.se, t + .06 + i * .07, 72 + this.key + deg(7 - i), .07, { w: .125, v: .07 }); this.hiss(this.se, t + .06 + i * .07, .04, .16 - i * .012, 'bandpass', 2600 - i * 200, 0, 2); } },
  fall(t, big) { // 負け。崩れ落ちる
    this.duck(0, .5); this.tone(this.se, t, 72 + this.key, .75, { w: .5, v: .12, to: 40, s: .7 }); this.tone(this.se, t, 65 + this.key, .75, { w: .25, v: .08, to: 33, s: .7 }); this.hiss(this.se, t, .8, .24, 'bandpass', 3200, 250);
    for (let i = 0; i < 7; i++) this.hiss(this.se, t + .1 + i * .08, .06, .2 - i * .02, 'bandpass', 1900 - i * 190, 0, 2);
  },
  record(t) { this.duck(.35, 1.2); this.run5(t, [0, 2, 3, 5, 7, 8, 10], .07, { w: .25, v: .08, len: .2 }); for (const m of [84, 88, 91]) this.tone(this.se, t + .52, m + this.key, .6, { w: .25, v: .06, s: .4, d: .15 }); this.hiss(this.se, t + .5, .8, .07, 'highpass', 5500, 9000); },
};
const SONG = id => (typeof SONGS !== 'undefined' ? SONGS : require('./songs.js').SONGS)[id];
if (typeof window !== 'undefined') { window.Sound = Sound; window.SOUND_FX = Object.keys(FX); }
if (typeof module !== 'undefined') module.exports = { parseSong, Sound, FX };
}

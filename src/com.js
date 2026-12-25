/* いろよせ — 対戦相手の頭脳。人と同じ「つかんで横へ動かす」「せりあげ」だけで遊ぶ。
 * 見える盤面だけを使い、消えたあとの落ち方を先読みして、いちばん得な1手（強い相手は2手）を選ぶ */
'use strict';
if (typeof require !== 'undefined' && typeof W === 'undefined') Object.assign(globalThis, (({ W, H }) => ({ W, H }))(require('./engine.js')));
// gap: 1手の間隔(f) / miss: 見落とす率 / look: 0 目先だけ 1 連鎖も読む 2 二手読む / live: 消えている間も手を出す確率 / rise: 山の高さの目安 / lv: 開始の速さ
const FOES = [
  { name: 'まめた', gap: 84, miss: 0.4, look: 0, live: 0, rise: 4, lv: 3 },
  { name: 'しずく', gap: 74, miss: 0.32, look: 0, live: 0, rise: 5, lv: 4 },
  { name: 'コロ', gap: 66, miss: 0.26, look: 1, live: 0.05, rise: 5, lv: 5 },
  { name: 'ひだね', gap: 58, miss: 0.21, look: 1, live: 0.15, rise: 6, lv: 6 },
  { name: 'つむじ', gap: 52, miss: 0.17, look: 1, live: 0.3, rise: 6, lv: 7 },
  { name: 'ガンコ', gap: 46, miss: 0.13, look: 2, live: 0.4, rise: 6, lv: 9 },
  { name: 'よるこ', gap: 40, miss: 0.1, look: 2, live: 0.55, rise: 7, lv: 11 },
  { name: 'テツオ', gap: 34, miss: 0.07, look: 2, live: 0.7, rise: 7, lv: 13 },
  { name: 'かがり', gap: 28, miss: 0.04, look: 2, live: 0.85, rise: 7, lv: 15 },
  { name: 'いろぬし', gap: 18, miss: 0.01, look: 2, live: 1, rise: 8, lv: 18 },
];
const PACE = [1.35, 1, .78]; // 難易度ごとの手の速さ
const foeOpt = n => ({ lv: FOES[n - 1].lv, rows: 6, gaps: 9, vs: true });
const SENDS = [0, 0, 0, 0, 3, 4, 5, 6, 7, 8, 10, 11, 12, 18];

/* 盤面の写し。g: 色(負はおじゃま) k: 連鎖の権利 v: もうすぐ消える s: 動かせない p: 元のパネル */
function scan(E) {
  const top = Math.min(E.rows.length - 1, H + 3), n = (top + 1) * W, S = { top, g: Array(n).fill(0), k: Array(n).fill(0), v: Array(n).fill(0), s: Array(n).fill(0), p: Array(n).fill(null), b: [], chain: E.chain, live: false };
  for (let r = 1; r <= top; r++) for (let c = 0; c < W; c++) {
    const p = E.rows[r][c], i = r * W + c; if (!p.color) { if (p.state === 'swap') S.s[i] = 1; continue; } if (p.gid) continue;
    S.g[i] = p.color; S.p[i] = p; S.k[i] = p.chaining ? 1 : 0;
    if (p.state === 'match' || p.state === 'popping' || p.state === 'popped') { S.v[i] = 1; S.live = true; } else if (!E.movable(p)) S.s[i] = 1;
  }
  for (const b of E.blocks) {
    const hue = b.state === 'match' ? E.cells(b).filter(p => !p.gy).map(p => (b.t <= p.pt ? p.next : 8)) : null; if (hue) S.live = true; // 8: まだ見えていない色
    S.b.push({ r: b.r, c: b.c, w: b.w, h: b.h, metal: b.metal, hue });
    for (let y = 0; y < b.h && b.r + y <= top; y++) for (let x = 0; x < b.w; x++) S.g[(b.r + y) * W + b.c + x] = -S.b.length;
  }
  return S;
}
function slide(S, r, c, to) { const d = Math.sign(to - c); for (let x = c; x !== to; x += d) for (const a of [S.g, S.k, S.p]) if (a) { const i = r * W + x, t = a[i]; a[i] = a[i + d]; a[i + d] = t; } }
function drop(S, link) { // 下から順に落とす。link なら落ちたパネルに連鎖の権利が付く
  const { g, k, v, p, b, top } = S;
  for (let r = 2; r <= top; r++) for (let c = 0; c < W; c++) {
    let i = r * W + c; const q = g[i]; if (!q) continue;
    if (q > 0) {
      if (v[i]) continue; let j = i; while (j - W >= W && !g[j - W]) j -= W;
      if (j !== i) { g[j] = q; g[i] = 0; k[j] = link ? 1 : k[i]; k[i] = 0; if (p) { p[j] = p[i]; p[i] = null; } } continue;
    }
    const o = b[-q - 1]; if (o.r !== r || o.c !== c || !o.h) continue;
    while (o.r > 1) { let free = true; for (let x = 0; x < o.w; x++) if (g[(o.r - 1) * W + c + x]) free = false; if (!free) break;
      for (let x = 0; x < o.w; x++) { g[(o.r - 1) * W + c + x] = q; const t = o.r + o.h - 1; if (t <= top) g[t * W + c + x] = 0; } o.r--; }
  }
}
function lines({ g, v, top }) {
  const hit = new Set(), T = Math.min(top, H), ok = i => g[i] > 0 && g[i] < 8 && !v[i];
  for (let r = 1; r <= T; r++) for (let c = 0; c < W; c++) { const i = r * W + c; if (!ok(i)) continue;
    if (c < W - 2 && g[i + 1] === g[i] && g[i + 2] === g[i] && ok(i + 1) && ok(i + 2)) { hit.add(i); hit.add(i + 1); hit.add(i + 2); }
    if (r < T - 1 && g[i + W] === g[i] && g[i + 2 * W] === g[i] && ok(i + W) && ok(i + 2 * W)) { hit.add(i); hit.add(i + W); hit.add(i + 2 * W); } }
  return hit;
}
// 1手動かしたあと、全部落ち着くまで進めて、送れる量・崩せる量・残る高さを見積もる
function foresee(S0, r, c, to, look) {
  const S = { top: S0.top, g: S0.g.slice(), k: S0.k.slice(), v: S0.v.slice(), b: S0.b.map(b => ({ ...b })) }, { g, k, v, b, top } = S;
  if (r) slide(S, r, c, to); drop(S, false);
  let chain = S0.chain, sent = 0, total = 0, broke = 0, bang = 0;
  for (let step = 0; step < 12; step++) {
    const hit = lines(S); if (!hit.size && !v.includes(1) && !b.some(o => o.hue)) break;
    if (hit.size) {
      let link = false; for (const i of hit) { if (k[i]) link = true; if (g[i] === 6) bang++; }
      if (step && !look) break; if (link) chain = Math.max(1, chain) + 1; total += hit.size; sent += SENDS[Math.min(13, hit.size)];
      const near = o => { for (const i of hit) { const y = Math.floor(i / W), x = i % W; if ((x >= o.c && x < o.c + o.w && (y === o.r - 1 || y === o.r + o.h)) || (y >= o.r && y < o.r + o.h && (x === o.c - 1 || x === o.c + o.w))) return true; } return false; };
      for (const o of b) if (o.h && !o.hue && o.r <= H && near(o)) { o.hue = Array(o.w).fill(8); broke += o.w * o.h; }
      for (let more = true; more;) { more = false; for (const a of b) if (a.hue && a.h) for (const o of b) if (o.h && !o.hue && a.metal === o.metal && ((a.c < o.c + o.w && o.c < a.c + a.w && (a.r + a.h === o.r || o.r + o.h === a.r)) || (a.r < o.r + o.h && o.r < a.r + a.h && (a.c + a.w === o.c || o.c + o.w === a.c)))) { o.hue = Array(o.w).fill(8); broke += o.w * o.h; more = true; } }
    }
    k.fill(0); for (const i of hit) g[i] = 0;
    for (let i = 0; i < g.length; i++) if (v[i]) { g[i] = 0; v[i] = 0; }
    for (const o of b) if (o.hue && o.h) { if (o.r <= top) for (let x = 0; x < o.w; x++) { g[o.r * W + o.c + x] = o.hue[x]; k[o.r * W + o.c + x] = 1; } o.r++; o.h--; o.hue = null; }
    drop(S, true);
  }
  let high = 0; for (let c2 = 0; c2 < W; c2++) for (let y = top; y > high; y--) if (g[y * W + c2]) { high = y; break; }
  if (chain > Math.max(1, S0.chain)) sent += W * (chain - Math.max(1, S0.chain));
  if (bang > 2) sent += 6 * (bang - 2);
  return { sent, total, broke, high, chain, val: total ? sent * 10 + total * 2 + broke * 5 : 0 };
}
function options(S) { // 動かせる手の一覧
  const { g, v, s, top } = S, o = [], T = Math.min(top, H), free = i => g[i] >= 0 && !v[i] && !s[i];
  for (let r = 1; r <= T; r++) for (let c = 0; c < W; c++) { const i = r * W + c; if (g[i] <= 0 || g[i] > 7 || !free(i)) continue;
    for (const d of [-1, 1]) for (let to = c + d; to >= 0 && to < W; to += d) { const j = r * W + to; if (!free(j)) break; o.push({ r, c, to }); if (!g[j] && r > 1 && !g[j - W]) break; } }
  return o;
}
function maybe(S, { r, c, to }) { // そろう見込みのない手を、軽い計算だけで落とす
  const { g } = S, i = r * W + c, j = r * W + to, q = g[i], d = Math.sign(to - c); for (let x = c; x !== to + d; x += d) if (!g[r * W + x]) return true;
  const seen = (x, y) => (y === r ? (x === to ? q : d > 0 ? (x >= c && x < to ? g[r * W + x + 1] : g[r * W + x]) : (x <= c && x > to ? g[r * W + x - 1] : g[r * W + x])) : g[y * W + x]);
  const at = (x, y) => (x >= 0 && x < W && y > 0 && y <= S.top ? seen(x, y) : 0);
  for (let x = Math.min(c, to); x <= Math.max(c, to); x++) { const z = at(x, r); if (z <= 0) continue; const L = at(x - 1, r) === z, R = at(x + 1, r) === z, U = at(x, r + 1) === z, D = at(x, r - 1) === z;
    if ((L && R) || (L && at(x - 2, r) === z) || (R && at(x + 2, r) === z) || (U && D) || (U && at(x, r + 2) === z) || (D && at(x, r - 2) === z)) return true; }
  return j < 0;
}

class Com {
  constructor(E, foe, pace = 1, seed = 1) { this.E = E; this.o = { ...foe, gap: foe.gap * pace }; this.seed = seed; this.wait = 70; this.up = 0; this.job = null; this.next = null; }
  rnd() { this.seed = (this.seed * 1103515245 + 12345) & 0x7fffffff; return this.seed / 0x7fffffff; }
  step() { // 毎フレーム1回。考える計算は数フレームに分ける
    const E = this.E; if (E.over) return;
    if (this.up && --this.up === 0) E.setRaise(false);
    if (this.wait > 0) this.wait--;
    if (this.wait > 14) return;
    if (!this.job) this.job = this.think();
    const { done, value } = this.job.next(); if (!done) return;
    if (this.wait > 0) { this.job = (function* () { return value; })(); return; }
    this.job = null; this.act(value);
  }
  act(m) {
    const E = this.E, slow = this.o.gap * (.75 + this.rnd() * .5); this.wait = slow;
    if (!m) { this.wait = slow * .5; return; }
    if (m.raise) { if (!E.topped()) { E.setRaise(true); this.up = 2; } this.wait = Math.max(18, slow * .5); return; }
    if (E.grab(m.p.r, m.p.c)) { E.drag(m.to); E.release(); this.wait += Math.abs(m.to - m.p.c) * 3; if (m.then) { this.next = m.then; this.wait = slow * .7; } }
  }
  *think() {
    const E = this.E, o = this.o; let n = 0;
    if (this.next) { const m = this.next; this.next = null; const S = scan(E), i = m.p.r * W + m.p.c; if (S.p[i] === m.p && !S.s[i] && !S.v[i] && options(S).some(q => q.r === m.p.r && q.c === m.p.c && q.to === m.to) && foresee(S, m.p.r, m.p.c, m.to, o.look).val >= m.val * .7) return m; }
    const S = scan(E), all = options(S), base = foresee(S, 0, 0, 0, o.look); if (S.live && this.rnd() >= o.live) return null;
    const full = Array(W).fill(0), tall = Array(W).fill(0); for (let r = 1; r <= S.top; r++) for (let c = 0; c < W; c++) { const q = S.g[r * W + c]; if (q) full[c] = r; if (q > 0) tall[c] = r; }
    const high = Math.max(...full), load = E.queue.reduce((a, q) => a + q.h, 0), risk = high + Math.min(3, load) >= 9;
    let best = null;
    for (const m of all) {
      if (!S.live && !maybe(S, m)) continue; if (++n % 12 === 0) yield;
      const f = foresee(S, m.r, m.c, m.to, o.look); let val = f.val - (S.live ? base.val : 0); if (val <= 0) continue;
      if (S.live && f.chain <= base.chain && f.total - base.total < 3) continue;
      if (risk) val += f.broke * 8 + (high - f.high) * 6; val += S.live ? 0 : -Math.abs(m.to - m.c) + m.r * .4 * (risk ? 1 : 0);
      if (!best || val > best.val) best = { p: S.p[m.r * W + m.c], to: m.to, val, sent: f.sent };
    }
    if (this.rnd() < o.miss) return null;
    if (S.live) return best;
    if (o.look > 1 && !risk && (!best || best.sent < 12)) { // 仕込みの1手 → 大きく消す1手
      const set = all.filter(m => !maybe(S, m)), tries = 34 - 3 * Math.max(0, high - 6); let two = null;
      for (let t = 0; t < tries && set.length; t++) {
        const m = set.splice(Math.floor(this.rnd() * set.length), 1)[0], Z = { ...S, g: S.g.slice(), k: S.k.slice(), p: S.p.slice() }; slide(Z, m.r, m.c, m.to);
        for (const q of options(Z)) { if (!maybe(Z, q)) continue; if (++n % 12 === 0) yield; const f = foresee(Z, q.r, q.c, q.to, 1); if (f.sent > 0 && (!two || f.val > two.f.val)) two = { m, f, q: { p: Z.p[q.r * W + q.c], to: q.to, val: f.val } }; }
      }
      if (two && two.f.val > (best ? best.val * 1.5 : 0)) return { p: S.p[two.m.r * W + two.m.c], to: two.m.to, then: two.q };
    }
    if (best && (best.sent > 0 || best.val > 40 || risk || high >= o.rise || !this.E.lock)) if (best.sent || risk || high >= o.rise - 1) return best;
    if (high < o.rise && !load) return { raise: true };
    if (best) return best;
    const lo = Math.min(...full), from = tall.indexOf(Math.max(...tall)), r = tall[from], d = full.indexOf(lo) < from ? -1 : 1, i = r * W + from; // 高い列を低い方へならす
    if (r - lo >= 2 && S.g[i] > 0 && !S.s[i]) { let to = from + d; while (to + d >= 0 && to + d < W && full[to] >= r) to += d; if (to >= 0 && to < W && full[to] < r) return { p: S.p[i], to }; }
    if (all.length) { const m = all[Math.floor(this.rnd() * all.length)]; return { p: S.p[m.r * W + m.c], to: m.to }; }
    return null;
  }
}
if (typeof module !== 'undefined') module.exports = { FOES, PACE, foeOpt, Com, scan, foresee, options };

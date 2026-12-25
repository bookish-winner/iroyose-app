// ステージの難しさの目安を測る自動プレイヤー（ゲーム本体では使わない）
const { Engine, stageOpt, rainOpt, W, H } = require('../src/engine.js');
function move(E) { // 1回のなぞりで消せる手 → なければ山を平らに → なければせりあげ
  const G = []; for (let r = 0; r <= H + 2; r++) G[r] = Array.from({ length: W }, (_, c) => { const p = E.at(r, c); return !p || !r ? 0 : !p.color ? 0 : p.gid ? -900 - p.gid : p.state === 'normal' || p.state === 'land' ? p.color : -1 - r * 10 - c; });
  const h = G[0].map((_, c) => { let r = H; while (r && (!G[r][c] || G[r][c] <= -900)) r--; return r; }), full = G[0].map((_, c) => { let r = H; while (r && !G[r][c]) r--; return r; });
  let bestV = -1, bm = null;
  for (let r = 1; r <= H; r++) for (let c = 0; c < W; c++) { const v = G[r][c]; if (v <= 0) continue;
    for (const d of [1, -1]) for (let to = c + d; to >= 0 && to < W; to += d) {
      if (G[r][to] < 0) break; if (!G[r][to] && r > 1 && !G[r - 1][to]) break;
      const row = G[r].slice(); row.splice(c, 1); row.splice(to, 0, v); const S = r2 => (r2 === r ? row : G[r2] || []);
      let a = to, b = to; while (a > 0 && row[a - 1] === v) a--; while (b < W - 1 && row[b + 1] === v) b++;
      let lo = r, hi = r; while (lo > 1 && S(lo - 1)[to] === v) lo--; while (hi < H && S(hi + 1)[to] === v) hi++;
      const n = (b - a >= 2 ? b - a + 1 : 0) + (hi - lo >= 2 ? hi - lo + 1 : 0); if (!n) continue;
      let near = 0; if (E.blocks.length) { const g = (y, x) => (S(y)[x] || 0) <= -900; for (let x = b - a >= 2 ? a : to; x <= (b - a >= 2 ? b : to); x++) if (g(r + 1, x) || g(r - 1, x) || g(r, x - 1) || g(r, x + 1)) near = 1; if (hi - lo >= 2) for (let y = lo; y <= hi; y++) if (g(y, to - 1) || g(y, to + 1) || g(hi + 1, to)) near = 1; }
      const val = n * 10 + near * 40 + r - Math.abs(to - c); if (val > bestV) { bestV = val; bm = { r, c, to }; }
    } }
  if (bm) return bm;
  const top = h.indexOf(Math.max(...h)), low = Math.min(...h), r = h[top];
  if (r - low >= 2 && G[r][top] > 0) { const d = Math.sign(h.indexOf(low) - top) || 1; let to = top + d; while (to + d >= 0 && to + d < W && h[to] >= r - 1) to += d; return { r, c: top, to }; }
  if (Math.max(...full) < 7) return 'raise';
  const c = E.rnd(W) - 1; return { r: Math.max(1, h[c] - 1), c, to: Math.max(0, Math.min(W - 1, c + (E.clock % 2 ? 1 : -1))) };
}
// gap: 1手の間隔(f)。miss: 消せる手を見落として何もしない確率。せりあげは1段ずつ
function play(opt, seed, gap, miss, max = 18000) {
  const E = new Engine({}, { ...opt, seed }); let s = seed + 1, up = 0; const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let t = 0; t < max && !E.over; t++) {
    if (up && --up === 0) E.setRaise(false);
    if (t % gap === 0 && t > 0) { E.release(); if (rnd() >= miss) { const m = move(E); if (m === 'raise') { E.setRaise(true); up = 2; } else if (E.grab(m.r, m.c)) { E.drag(m.to); E.release(); } } }
    E.tick(); E.events.length = 0;
  }
  return E;
}
module.exports = { move, play };
// node bot.js <間隔f> <見落とし率> <開始面> <終了面> [回数]
if (require.main === module) {
  if (process.argv[2] === 'rain') { // node bot.js rain <難易度> <間隔f> <見落とし率> [回数]
    const [d, gap, miss, N = 16] = process.argv.slice(3).map(Number), R = Array.from({ length: N }, (_, i) => play(rainOpt(d), 500 + i, gap, miss, 36000)), mid = f => R.map(f).sort((x, y) => x - y)[N >> 1];
    console.log(`難易度${d} 間隔${gap} 見落とし${miss}: 生存 中央${(mid(E => E.clock) / 60).toFixed(0)}s 最短${(Math.min(...R.map(E => E.clock)) / 60).toFixed(0)}s ウェーブ${mid(E => E.rain.wave)} 崩し${mid(E => E.broken)} 得点${mid(E => E.score)} 10分到達${R.filter(E => !E.over).length}/${N}`); process.exit();
  }
  const [gap, miss, a, b, N = 12] = process.argv.slice(2).map(Number);
  for (let n = a; n <= b; n++) {
    const o = stageOpt(n), done = Array.from({ length: N }, (_, i) => play(o, n * 1000 + i, gap, miss)).filter(E => E.over === 'clear').map(E => E.clock / 60).sort((x, y) => x - y);
    console.log(String(n).padStart(2), n % 5 ? 'line ' + o.goal.line : 'hp ' + o.goal.hp, 'LV' + o.lv, `${done.length}/${N}`, done.length ? `${done[done.length >> 1].toFixed(0)}s` : '-');
  }
}

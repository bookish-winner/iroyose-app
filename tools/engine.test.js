// 実行: node engine.test.js
const assert = require('assert');
const { Engine, W, H, STAGES, stageOpt, rainOpt, rainStep, RAIN_SET, trade, TRAVEL, SPEEDUP, BANG } = require('../src/engine.js');
const { FOES, PACE, foeOpt, Com } = require('../src/com.js');
const mk = (board, cfg, opt) => new Engine(cfg, Object.assign({ seed: 1, board, lv: 1 }, opt));
const run = (e, n) => { for (let i = 0; i < n; i++) e.tick(); };
const until = (e, f, max = 3000) => { let n = 0; while (!f()) { e.tick(); if (++n > max) throw Error('timeout'); } return n; };
const t = (name, f) => { f(); console.log('ok  ' + name); };

t('3個消し: 揃ってから空くまで 88f、得点30', () => {
  const e = mk(['110100', '232323']); // 1 1 _ 1 → 右の1を左へ
  e.grab(2, 3); e.drag(2);
  until(e, () => e.at(2, 0).state === 'match');
  const n = until(e, () => !e.at(2, 0).color);
  assert.equal(n, 88); // 点滅44 + 顔17 + 弾け9×3
  assert.equal(e.score, 30); assert.equal(e.chain, 0);
});
t('落下は1段につき fall フレーム', () => {
  for (const fall of [1, 2, 3, 4]) {
    const e = mk(['100000', '200000', '300000', '400000', '500000'], { fall });
    const p = e.at(5, 0); e.grab(5, 0); e.drag(1);
    until(e, () => p.state === 'fall');
    assert.equal(until(e, () => p.state === 'land'), 4 * fall); assert.equal(p.r, 1);
  }
});
t('2連鎖: 上のパネルが落ちて横に揃う', () => {
  for (const fall of [1, 2, 3, 4]) {
    const b = mk(['200000', '100000', '100000', '122000'], { fall }); // 縦の1が消え、2が落ちて横に揃う
    until(b, () => b.maxChain === 2); until(b, () => !b.chain);
    assert.equal(b.cleared, 6); assert.equal(b.score, 60 + 50);
  }
});
t('アクティブ連鎖: 消えている間に土台を動かして繋ぐ', () => {
  for (const fall of [2, 3, 4]) {
    const e = mk(['200000', '100000', '100000', '102023'], { fall }); // 2 が落ちてくる段に 2 2 を用意する
    until(e, () => e.at(1, 0).state === 'match'); // 縦1消し
    e.grab(1, 4); e.drag(3); run(e, 8); e.release(); // 2 を列4→3 に
    e.grab(1, 3); e.drag(2); run(e, 8); e.release(); // 3段目: 列2 の 2 と隣接させる
    // 盤面: _ 0 2 2 … → 列2,3 の 2 を列1,2 へ
    e.grab(1, 2); e.drag(1); run(e, 8); e.release();
    e.grab(1, 3); e.drag(2); run(e, 8); e.release();
    until(e, () => e.maxChain === 2, 400); assert.equal(e.maxChain, 2);
  }
});
t('連鎖の権利は揃わなければ消える', () => {
  const e = mk(['200000', '100000', '100000', '100000']);
  until(e, () => e.cleared === 3); until(e, () => !e.active); run(e, 3);
  assert.equal(e.chain, 0); assert(!e.at(1, 0).chaining); assert.equal(e.at(1, 0).color, 2);
});
t('同時消し8個: ボーナス70と停止120', () => {
  const e = mk(['120000', '120000', '210000', '120000']);
  // 列0: 1 2 1 1 / 列1: 2 1 2 2 → 2段目を入れ替えて 1×4 と 2×4
  e.grab(2, 0); e.drag(1);
  until(e, () => e.maxCombo > 0); assert.equal(e.maxCombo, 8); assert.equal(e.stop, 120);
  until(e, () => e.cleared === 8); assert.equal(e.score, 80 + 70);
});
t('穴の上へ動かすと落ちて、つかみが外れる', () => {
  const e = mk(['100000', '230000']); const p = e.at(2, 0);
  e.grab(2, 0); e.drag(5); until(e, () => p.r === 1);
  assert.equal(p.c, 2); until(e, () => p.state === 'normal'); run(e, 20); assert.equal(p.c, 2); assert.equal(e.hold, null);
});
t('手動せり上げ: 1段16f・1点・停止時間は消える', () => {
  const e = mk(['123123']); e.stop = 100; e.setRaise(true); run(e, 16); e.setRaise(false);
  assert.equal(e.at(2, 0).color, 1); assert.equal(e.score, 1); assert.equal(e.stop, 0);
});
t('自動せり上がり: LV1 は約942f/段', () => {
  const e = mk(['123123']); const p = e.at(1, 0); const n = until(e, () => p.r === 2); assert(Math.abs(n - 942) <= 2, n);
});
t('最上段に詰まると猶予後に終了、押しっぱなしでは死なない', () => {
  const col = Array.from({ length: 12 }, (_, i) => (i % 2 ? '1' : '2') + '00000');
  let e = mk(col); assert.equal(until(e, () => e.over), 60); assert.equal(e.over, 'top');
  e = mk(col.slice(1)); e.setRaise(true); until(e, () => e.topped()); run(e, 30); assert(!e.over);
  e.setRaise(false); e.setRaise(true); e.tick(); assert.equal(e.over, 'raise');
});
t('払った直後に次をつかんでも、前の移動は最後まで続く', () => {
  for (const gap of [1, 2, 4, 6, 9]) {
    const e = mk(['232323', '123451']); const p = e.at(1, 0), q = e.at(2, 1);
    e.grab(1, 0); e.drag(5); run(e, 1); e.release(); run(e, gap); e.grab(2, 1); run(e, 40);
    assert.equal(p.c, 5); assert.equal(q.c, 1); assert.equal(e.hold.p, q); assert.equal(e.tails.length, 0);
  }
});
t('同じ段で移動がぶつかっても、入れ替え合いにならない', () => {
  const e = mk(['123451']); const p = e.at(1, 0), q = e.at(1, 5);
  e.grab(1, 0); e.drag(5); run(e, 2); e.release(); e.grab(1, 5); run(e, 60);
  assert.equal(p.c, 5); assert.equal(q.c, 4); let n = 0; e.events.length = 0; run(e, 60); n = e.events.length; assert.equal(n, 0);
});
t('ふさがっていた道が空くと、指の位置まで進む。離していれば止まる', () => {
  for (const up of [false, true]) {
    const e = mk(['100000', '100000', '100200']); const p = e.at(1, 3); run(e, 3);
    e.grab(1, 3); e.drag(0); if (up) e.release(); run(e, 60); assert.equal(p.c, 1); run(e, 200); assert.equal(p.c, up ? 1 : 0);
  }
});
t('浮いている間に触っても、動けるようになったらつかめる', () => {
  for (const flick of [false, true]) {
    const e = mk(['200000', '100000', '100000', '100000', '345345']); const p = e.at(5, 0);
    until(e, () => p.state === 'hover'); assert(e.grab(p.r, 0)); e.drag(1); if (flick) e.release();
    until(e, () => p.c === 1, 60); run(e, 60); assert.equal(p.c, 1); assert.equal(p.r, 2);
  }
});
t('時間切れ: 連鎖が終わるまで待ち、その間は操作できない', () => {
  const b = ['200000', '100000', '100000', '122000'], full = mk(b); run(full, 600); assert.equal(full.score, 110);
  for (const limit of [5, 40, 100, 150, 200]) { const e = mk(b, {}, { limit }); run(e, limit); assert(!e.grab(1, 2)); run(e, 600); assert.equal(e.over, 'time'); assert.equal(e.score, 110); assert.equal(e.clock, limit); }
  const still = mk(['123123'], {}, { limit: 100 }); assert(until(still, () => still.over) <= 104);
});
t('ステージ: ラインより上が空になると、落ち着いてからクリア', () => {
  const e = mk(['110100', '232323'], {}, { goal: { line: 1 } }); assert.equal(e.left(), 3);
  run(e, 30); assert(!e.won); e.grab(2, 3); e.drag(2); until(e, () => e.over, 300); assert.equal(e.over, 'clear'); assert.equal(e.left(), 0); assert.equal(e.lv, 1);
});
t('ステージ: ラインの下の穴へ落としてもクリアになる', () => {
  const e = mk(['100000', '230000'], {}, { goal: { line: 1 } }); e.grab(2, 0); e.drag(2); until(e, () => e.over, 200); assert.equal(e.over, 'clear');
});
t('ステージ: ラインはせり上がりと一緒に動き、出てくるまでは空でもクリアしない', () => {
  const e = mk(['000000'], {}, { goal: { line: -2 } }); assert.equal(e.left(), 12); run(e, 100); assert(!e.won);
  e.setRaise(true); until(e, () => e.line === 0); e.setRaise(false); assert.equal(e.left(), 12); assert(e.events.some(v => v.type === 'line')); run(e, 50); assert(!e.won);
});
t('ステージ: 特別な面はパワーが0でクリア。連鎖は大きく削る', () => {
  const b = ['200000', '100000', '100000', '122000']; // 3個消し=3、2連鎖=3+8
  let e = mk(b, {}, { goal: { hp: 100 } }); run(e, 600); assert.equal(e.hp, 100 - 3 - 11); assert(!e.over);
  e = mk(b, {}, { goal: { hp: 3 } }); run(e, 600); assert.equal(e.over, 'clear'); assert.equal(e.score, 110); // 残りの連鎖も最後まで
});
t('ステージ: 詰まれば失敗。30面すべての設定が有効', () => {
  const col = Array.from({ length: 12 }, (_, i) => (i % 2 ? '1' : '2') + '00000');
  const e = mk(col, {}, { goal: { line: 1 } }); until(e, () => e.over); assert.equal(e.over, 'top');
  for (let n = 1; n <= STAGES; n++) { const o = stageOpt(n), g = new Engine({}, { seed: n, ...o }); run(g, 5); assert(!g.over && !g.won); assert(n % 5 ? g.left() > 0 : g.hp > 0); assert(!g.topped()); }
});
t('ランダム操作 120ゲーム: 盤面が壊れない', () => {
  let maxChain = 0, ticks = 0;
  for (let g = 0; g < 120; g++) {
    const e = new Engine({ fall: 1 + g % 6, burst: g % 5 === 0, swap: g % 7 === 0 ? 3 : 4 }, { seed: g * 7919 + 1, lv: 1 + g % 35 });
    let s = g + 1; const R = n => (s = (s * 1103515245 + 12345) & 0x7fffffff) % n;
    let quiet = 0;
    for (let i = 0; i < 6000 && !e.over; i++, ticks++) {
      const k = R(12);
      if (k === 0) e.grab(1 + R(H), R(W)); else if (k < 3) e.drag(R(W)); else if (k === 3) e.release();
      const high = e.rows[8].some(p => p.color); if (high) e.setRaise(false); else if (R(100) === 0) e.setRaise(!e.raiseHeld);
      e.tick(); e.events.length = 0;
      let busy = false;
      for (let r = 0; r <= H; r++) for (let c = 0; c < W; c++) {
        const p = e.at(r, c);
        assert(p.r === r && p.c === c, 'position'); assert(Number.isFinite(p.ox) && Number.isFinite(p.oy)); assert(p.oy >= 0 && p.oy <= 2.01, 'oy ' + p.oy);
        if (r && p.state !== 'normal') busy = true;
        if (p.changed && r) busy = true;
      }
      quiet = busy ? 0 : quiet + 1;
      if (quiet > 2) { // 静止時: 浮いたパネルも、消え残りの3つ揃いも無い
        for (let r = 1; r <= H; r++) for (let c = 0; c < W; c++) {
          const v = e.at(r, c).color; if (!v) continue;
          assert(r === 1 || e.at(r - 1, c).color, `floating g${g} i${i}`);
          assert(!(c < 4 && e.at(r, c + 1).color === v && e.at(r, c + 2).color === v), `unmatched row g${g} i${i}`);
          assert(!(r < 11 && e.at(r + 1, c).color === v && e.at(r + 2, c).color === v), `unmatched col g${g} i${i}`);
        }
        assert.equal(e.chain, 0);
      }
      assert(e.tails.length <= 20 && e.tails.every(h => h.released), 'tails');
    }
    maxChain = Math.max(maxChain, e.maxChain);
  }
  console.log(`    ${ticks} フレーム, 最大連鎖 ${maxChain}`);
});
t('中断データから同じ続きになる', () => {
  const a = new Engine({}, { seed: 5, lv: 20 }); run(a, 500); const b = Engine.load(a.save()); run(a, 900); run(b, 900);
  assert.deepEqual(a.save(), b.save());
});

/* ---- おじゃま ---- */
// 盤面の整合: マスと塊の対応、段と列、浮いた塊がないか
function sound(e, tag = '') {
  const seen = new Map();
  e.rows.forEach((row, r) => { assert.equal(row.length, W); row.forEach((p, c) => {
    assert(p.r === r && p.c === c, 'pos ' + tag);
    if (p.gid) { const b = e.block(p.gid); assert(b, 'block ' + tag); assert(p.gx === c - b.c && p.gy === r - b.r && p.gx < b.w && p.gy < b.h, 'cell ' + tag); assert.equal(p.color, 9); assert.equal(p.state, b.state); seen.set(b.id, (seen.get(b.id) || 0) + 1); } else assert(p.color >= 0 && p.color <= (e.vs ? 6 : 5), 'color ' + tag);
  }); });
  assert.equal(seen.size, e.blocks.length); for (const b of e.blocks) assert.equal(seen.get(b.id), b.w * b.h, 'size ' + tag);
}
const drop = (e, ...a) => { e.send(...a); until(e, () => e.blocks.length && e.blocks.every(b => b.state === 'normal') && !e.queue.length); };
t('おじゃま: 落ちて、いちばん高い列に乗る。列は幅ごとに切り替わる', () => {
  const e = mk(['000000', '100000', '200000', '131313'], {}, { goal: { hp: 9 } });
  drop(e, 6); assert.equal(e.blocks[0].r, 4); assert(e.quake > 30); sound(e);
  const f = mk(['121212']); drop(f, 3); drop(f, 3); assert.deepEqual(f.blocks.map(b => [b.r, b.c]), [[2, 0], [2, 3]]); drop(f, 4); assert.equal(f.blocks[2].r, 3); sound(f);
});
t('おじゃま: 動かせない。横のパネルとも入れ替わらない', () => {
  const e = mk(['121212']); drop(e, 3); e.at(2, 3).color = 4; assert.equal(e.grab(2, 1), false); assert(e.grab(2, 3)); e.drag(1); run(e, 20); assert.equal(e.at(2, 3).color, 4); sound(e);
});
t('おじゃま: 接して消すと下の1段だけがパネルになり、右下から順に崩れる', () => {
  const e = mk(['110100', '232323'], { gHover: 21 }, { goal: { hp: 999 } }); drop(e, 6, 3); assert.equal(e.blocks[0].r, 3);
  e.grab(2, 3); e.drag(2); until(e, () => e.at(2, 0).state === 'match'); const order = [];
  assert.equal(e.pre, 44 + 17 + 9 * (3 + 18)); e.events.length = 0;
  const n = until(e, () => { for (const v of e.events) if (v.type === 'crumble') order.push(v.r + '' + v.c); e.events.length = 0; return e.blocks[0].h === 2; });
  assert.equal(n, 44 + 17 + 9 * 21); assert.equal(order.length, 18); assert.deepEqual(order.slice(0, 7), ['35', '34', '33', '32', '31', '30', '45']);
  sound(e); assert.equal(e.at(3, 2).state, 'hover'); assert.equal(e.at(3, 2).t, 21);
  until(e, () => !e.active); sound(e); assert.equal(e.broken, 18); assert.equal(e.blocks[0].h, 2);
});
t('おじゃま: 同じ種類どうしは伝わり、鉄とは伝わらない', () => {
  const go = metal => { const e = mk(['110100', '232323'], {}, { goal: { hp: 999 } }); drop(e, 6); drop(e, 6, 1, metal); e.grab(2, 3); e.drag(2); until(e, () => e.at(2, 0).state === 'match'); return e.blocks.filter(b => b.state === 'match').length; };
  assert.equal(go(false), 2); assert.equal(go(true), 1);
});
t('おじゃま: 離れていれば消しても変わらない', () => {
  const e = mk(['000040', '000050', '110140', '232323'], {}, { goal: { hp: 999 } }); drop(e, 6); assert.equal(e.blocks[0].r, 5); e.grab(2, 3); e.drag(2); until(e, () => e.score); assert.equal(e.blocks[0].state, 'normal');
});
t('おじゃま: 変わったパネルで消すと連鎖になる', () => {
  const e = mk(['110100', '232323'], {}, { goal: { hp: 999 } }); drop(e, 6); e.grab(2, 3); e.drag(2); until(e, () => e.at(3, 0).next); // 崩れて出る色を、下の段と縦にそろうようにする
  e.at(3, 0).next = 5; e.at(3, 1).next = 5; e.at(3, 2).next = 5;
  until(e, () => e.chain === 2); assert.equal(e.maxChain, 2);
});
t('おじゃま: 支えが消えたら、ためずにすぐ落ちる。上のパネルも一緒に落ちる', () => {
  const e = mk(['000100', '000400', '000500', '232323'], {}, { goal: { hp: 999 } }); drop(e, 3); drop(e, 3); // 右の塊だけ柱の上
  const b = e.blocks[1]; assert.equal(b.r, 5); Object.assign(e.at(6, 4), { color: 2 }); const p = e.at(6, 4); run(e, 2);
  for (const r of [2, 3, 4]) e.at(r, 3).color = 0; e.tick();
  assert.equal(b.state, 'fall'); assert.equal(p.state, 'fall'); assert.equal(b.r, 4);
  until(e, () => p.state === 'land'); assert.equal(p.r, b.r + 1); assert.equal(b.r, 2); sound(e);
});
t('おじゃま: 1段は盤面が静まるまで待ち、2段以上は消去中でも落ちる', () => {
  for (const h of [1, 2]) { const e = mk(['110100', '232323'], {}, { goal: { hp: 999 } }); e.grab(2, 3); e.drag(2); until(e, () => e.at(2, 0).state === 'match'); e.send(6, h); run(e, 10); assert.equal(e.blocks.length, h - 1); }
});
t('おじゃま: 詰まっている間は落ちてこない。画面の外にあっても段は保たれる', () => {
  const tall = Array.from({ length: 12 }, (_, i) => (i % 2 ? '120000' : '340000')); const e = mk(tall); e.send(3); run(e, 30); assert.equal(e.blocks.length, 0);
  const f = mk(tall.slice(1), {}, { lv: 50 }); f.send(6, 3); run(f, 40); assert.equal(f.rows.length, 15); sound(f); until(f, () => f.over); assert.equal(f.over, 'top');
});
t('おじゃまチャレンジ: 降り続け、ウェーブが進む。設定はすべて有効', () => {
  for (const d of [0, 1, 2]) for (let n = 0; n < 200; n++) { const g = rainStep(d, n, k => 1 + n * 7 % k); assert(g.w >= 3 && g.w <= 6 && g.h >= 1 && g.h <= 5 && g.wait > 100, JSON.stringify(g)); }
  const e = new Engine({}, { seed: 3, ...rainOpt(1) }); let max = 0;
  for (let i = 0; i < 40000 && e.rain.wave < 3; i++) { e.tick(); for (const b of e.blocks) if (b.state === 'normal') { for (const p of e.cells(b)) Object.assign(p, { color: 0, gid: undefined }); e.blocks = e.blocks.filter(o => o !== b); } e.each(p => { if (p.r > 5 && !p.gid) p.color = 0; }); max = Math.max(max, e.rain.n); }
  assert.equal(e.rain.wave, 3); assert.equal(max, RAIN_SET * 2); assert.equal(e.lv, 8);
});
t('おじゃま入りのランダム操作 150ゲーム: 盤面が壊れず、途中保存から同じ続きになる', () => {
  let s = 77, ticks = 0, broke = 0, chain = 0; const R = n => (s = (s * 1103515245 + 12345) & 0x7fffffff) % n;
  for (let g = 0; g < 150; g++) {
    let e = new Engine({ fall: 1 + g % 4, hover: 1 + g % 12, burst: g % 5 === 0, grace: 4000 }, { seed: g, rain: g % 3, lv: 1 + g % 40, rows: 4, gaps: 4 }), quiet = 0, twin = null;
    for (let i = 0; i < 2600 && !e.over; i++, ticks++) {
      const k = R(12); if (k === 0) e.grab(1 + R(H), R(W)); else if (k < 3) e.drag(R(W)); else if (k === 3) e.release();
      if (R(220) === 0) e.send(1 + R(6), 1 + R(4), R(4) === 0); if (e.rows[8].some(p => p.color)) { e.setRaise(false); // 詰まりを防ぎ、崩れる場面を増やす
        const b = e.blocks.find(b => b.state === 'normal' && b.r <= H); if (b && R(60) === 0 && !e.active) { const r = b.r - 1, n = [1, 1, 1]; if (r > 0) n.forEach((v, j) => { const c = Math.min(3, b.c) + j, p = e.at(r, c); if (!p.gid) { p.color = v; p.state = 'normal'; } }); } }
      e.tick(); e.events.length = 0; sound(e, `g${g} i${i}`); if (i % 700 === 699) { const o = e.save(); twin = Engine.load(o); const a = Engine.load(e.save()); run(a, 60); run(twin, 60); assert.deepEqual(a.save(), twin.save()); }
      quiet = e.active || e.chain ? 0 : quiet + 1;
      if (quiet > 3) for (let r = 2; r < e.rows.length; r++) for (let c = 0; c < W; c++) { const p = e.at(r, c); if (p.color && !p.gid && p.state === 'normal') assert(e.at(r - 1, c).color, `float g${g} i${i}`); }
      if (quiet > 3) for (const b of e.blocks) assert(b.r === 1 || e.rows[b.r - 1].slice(b.c, b.c + b.w).some(p => p.color), 'block float');
    }
    broke += e.broken; chain = Math.max(chain, e.maxChain);
  }
  assert(broke > 200, 'broken ' + broke); console.log(`    ${ticks} フレーム, 崩した ${broke} マス, 最大連鎖 ${chain}`);
});

/* ---- 対戦 ---- */
const shots = e => e.out.map(o => `${o.w}x${o.h}${o.metal ? '鉄' : ''}`).join();
t('対戦: 3個消しは送らず、4個以上の同時消しは決まった幅を送る', () => {
  const go = (b, r, c, to) => { const e = mk(b, {}, { vs: true }); e.grab(r, c); e.drag(to); until(e, () => e.score); return shots(e); };
  assert.equal(go(['110100', '232323'], 2, 3, 2), ''); assert.equal(go(['110110', '232323'], 2, 3, 2), ''); // 4つ目は離れている
  assert.equal(go(['001000', '110110', '232323'], 3, 2, 2), '4x1'); // 落ちて5個同時
  const f = mk(['111100', '232323'], {}, { vs: true }); until(f, () => f.score); assert.equal(shots(f), '3x1'); assert.equal(f.vs.sent, 3);
  const g = mk(['111111', '232323'], {}, { vs: true }); until(g, () => g.score); assert.equal(shots(g), '5x1');
});
t('対戦: 連鎖は終わったときに 幅6×(連鎖数-1) を送る', () => {
  const e = mk(['200000', '100000', '100000', '122000'], {}, { vs: true }); until(e, () => e.chain === 2); assert.equal(e.out.length, 0); until(e, () => !e.chain); assert.equal(shots(e), '6x1');
});
t('対戦: びっくり玉3個で鉄1枚、4個で鉄2枚と通常分。消した枚数に応じて混ざる', () => {
  const e = mk(['666000', '232323'], {}, { vs: true }); until(e, () => e.score); assert.equal(shots(e), '6x1鉄'); const f = mk(['666600', '232323'], {}, { vs: true }); until(f, () => f.score); assert.equal(shots(f), '3x1,6x1鉄,6x1鉄');
  const g = mk(['232323'], {}, { vs: true }); g.vs.bang = 3; let n = 0; for (let i = 0; i < 3; i++) { g.newRow(); n += g.rows[0].filter(p => p.color === BANG).length; } assert(n >= 2 && n <= 3); assert.equal(g.vs.bang, 0);
  const s = mk(['232323']); for (let i = 0; i < 40; i++) { s.newRow(); assert(s.rows[0].every(p => p.color < 6)); s.rows = s.rows.slice(0, 13); s.each(p => { p.color = 0; }); } // 対戦以外には出ない
});
t('対戦: 攻撃は決まった時間のあと相手に落ち、速さは時間で上がる', () => {
  const a = mk(['111111', '232323'], {}, { vs: true }), b = mk(['232323'], {}, { vs: true, seed: 4 }); let n = 0; while (!b.queue.length) { a.tick(); b.tick(); trade(a, b); }
  assert.equal(a.out.length, 0); assert.equal(b.queue[0].w, 5); while (!b.blocks.length) { b.tick(); n++; } assert(n >= TRAVEL && n < TRAVEL + 5, 'n ' + n);
  const c = new Engine({ grace: 1e6 }, { vs: true, lv: 3, rows: 2, gaps: 2 }); while (c.clock < SPEEDUP * 2 + 5) c.tick(); assert.equal(c.lv, 5);
});
t('対戦相手10人: 操作は人と同じ入口だけ。盤面が壊れず、決着がつく', () => {
  let ends = 0, ticks = 0, best = 0;
  for (let g = 0; g < 20; g++) {
    const n = 1 + g % 10, m = 1 + (g * 7 + 3) % 10, A = new Engine({ fall: 2 + g % 3 }, { ...foeOpt(m), seed: g }), B = new Engine({ fall: 2 + g % 3 }, { ...foeOpt(n), seed: g }), ca = new Com(A, FOES[m - 1], PACE[g % 3], g), cb = new Com(B, FOES[n - 1], PACE[g % 3], g + 50);
    for (let i = 0; i < 9000 && !A.over && !B.over; i++, ticks++) { ca.step(); cb.step(); A.tick(); B.tick(); trade(A, B); A.events.length = B.events.length = 0; sound(A, 'A' + g); sound(B, 'B' + g); assert(A.over !== 'raise' && B.over !== 'raise', '自分で負けない'); }
    if (A.over || B.over) ends++; best = Math.max(best, A.maxChain, B.maxChain);
  }
  assert(ends >= 10 && best >= 4); console.log(`    ${ticks} フレーム, 決着 ${ends}/20, 最大連鎖 ${best}`);
});

/* ---- 精査で直した点 ---- */
const wall = n => Array.from({ length: n }, (_, i) => (i % 2 ? '121212' : '343434'));
t('詰まり中のせりあげ: ストップ中とおじゃまが乗った直後は無視、それ以外は終わり', () => {
  const press = (e, n = 1) => { e.setRaise(true); run(e, n); e.setRaise(false); };
  const a = mk(wall(12)); run(a, 3); a.stop = 200; press(a, 30); assert.equal(a.over, null); assert(a.stop > 100, 'ストップは減らされない');
  const b = mk(wall(12)); run(b, 3); press(b); assert.equal(b.over, 'raise');
  const c = mk(wall(9), { grace: 600 }, { vs: true }); c.send(6, 4); until(c, () => c.blocks.length && !c.falling()); const q = c.quake; for (let i = 0; i < q + 55; i++) { c.setRaise(i % 6 < 3); c.tick(); } assert.equal(c.over, null); c.setRaise(false); run(c, 10); press(c); assert.equal(c.over, 'raise');
});
t('崩れている途中のマスを押しておくと、パネルになってすぐ動く。上の段の石はつかめない', () => {
  for (const up of [false, true]) {
    const e = mk(['110100', '232323'], {}, { goal: { hp: 999 } }); drop(e, 6, 2); assert.equal(e.grab(3, 5), false); e.grab(2, 3); e.drag(2); until(e, () => e.at(2, 0).state === 'match'); e.release(); run(e, 5);
    assert.equal(e.grab(4, 5), false); assert.equal(e.grab(3, 5), true); const p = e.at(3, 5); e.drag(4); if (up) e.release(); until(e, () => !p.gid); until(e, () => p.c === 4 || !e.active, 200); assert.equal(p.c, 4); sound(e);
  }
});
t('間の1枚を一気に抜くと、動いている途中の同じ色を待って4つまとめて消える', () => {
  const size = (board, r, c, to, f) => { const e = mk(board); e.grab(r, c); e.drag(to); let m; for (let i = 0; i < 40 && !m; i++) { e.tick(); if (f) f(e); m = e.events.find(x => x.type === 'match'); e.events.length = 0; } return [m.size, e.now, e]; };
  assert.deepEqual(size(['112113'], 1, 2, 4).slice(0, 2), [4, 8]); assert.deepEqual(size(['311211'], 1, 3, 1).slice(0, 2), [4, 8]);
  assert.deepEqual(size(['112113'], 1, 2, 3).slice(0, 2), [3, 5], '隣が動いていなければ待たない');
  let set = false; const [n, , e] = size(['112113'], 1, 2, 4, e => { if (!set && e.at(1, 0).lag) { set = true; e.at(1, 0).chaining = true; } }); assert(set); assert.equal(n, 4); assert.equal(e.chain, 2, '待つ間も連鎖の権利は残る'); sound(e);
});

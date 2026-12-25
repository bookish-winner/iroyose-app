/* いろよせ — ゲームロジック（描画なし、60tick/秒の固定更新）
 * 状態遷移・処理順の参考: Panel Attack (zlib license)。
 * コードは新規に書き起こしたもので、Panel Attack そのものではない。
 * 行は 0 = せり上がり待ち、1 = 最下段 … 12 = 最上段。
 */
'use strict';
const W = 6, H = 12, UNITS = 16;

const RISE = [942,983,838,790,755,695,649,604,570,515,474,444,394,370,347,325,306,289,271,256,
  240,227,213,201,189,178,169,158,148,138,129,120,112,105,99,92,86,82,77,73,69,66,62,59,56,54,52,50,48,47];
const NEED = [9,12,12,12,12,12,15,15,18,18,24,24,24,24,24,24,21,18,18,18];
const need = lv => lv <= 20 ? NEED[lv - 1] : lv <= 30 ? 36 : lv <= 40 ? 39 : 45;
const COMBO = [0,0,0,0,20,30,50,60,70,80,100,140,170,210,250,290,340,390,440,490,550,610,680,750,820,900,980,1060,1150,1240,1330];
const CHAIN = [0,0,50,80,150,300,400,500,700,900,1100,1300,1500,1800];
const MAX_LV = 50;
// おじゃま: 幅ごとの落ちる列（順番に切り替わる）と、着地の揺れの長さ
const DROP = [null, [0,1,2,3,4,5], [0,2,4], [0,3], [0,1,2], [0,1], [0]];
const QUAKE = n => n < 5 ? 18 : n < 6 ? 24 : n < 12 ? 42 : n < 24 ? 66 : 76;
const ROCK = 9; // おじゃまのマスの色番号
const BANG = 6; // びっくり玉の色番号。3個以上そろえると鉄のおじゃまを送る（対戦のみ）
// 対戦: 同時消しの個数 → 送る幅。連鎖は幅6で、高さが 連鎖数-1
const SHOT = [[],[],[],[],[3],[4],[5],[6],[3,4],[4,4],[5,5],[5,6],[6,6],[6,6,6],[6,6,6,6]];
const TRAVEL = 150, SPEEDUP = 600, BANG_EVERY = 40; // 届くまで / 速さが1上がる間隔(フレーム) / びっくり玉が1枚混ざる消去枚数

// 単位はフレーム。ここを差し替えれば手触りが変わる
const DEFAULTS = {
  fall: 3,        // 1段落ちる時間。難易度により変わる唯一の値
  hover: 12, flash: 44, face: 17, pop: 9, swap: 4,
  stopCombo: 120, stopChain: 300, stopDanger: 600,
  grace: 60,      // 最上段に詰まってから負けるまで
  repeat: 3,      // ドラッグ中、次の入れ替えまでの最短間隔
  gHover: 21,     // おじゃまがパネルに変わってから落ち始めるまで。難易度で変える
  colors: 5, burst: false,
};

class Engine {
  constructor(cfg = {}, opt = {}) {
    this.cfg = Object.assign({}, DEFAULTS, cfg);
    this.seed = (opt.seed ?? Math.random() * 2 ** 32) >>> 0;
    this.lv = Math.min(MAX_LV, Math.max(1, opt.lv ?? 1));
    this.limit = opt.limit ?? 0;            // 制限時間(フレーム)。0 は無制限
    this.toNext = need(this.lv);
    this.clock = 0; this.score = 0; this.cleared = 0;
    this.chain = 0; this.maxChain = 0; this.maxCombo = 0;
    this.d = UNITS; this.riseT = RISE[this.lv - 1] / UNITS;
    this.pre = 0; this.stop = 0; this.stopMax = 1;
    this.active = 0; this.prevActive = 0; this.lock = false;
    this.health = this.cfg.grace;
    this.raiseHeld = false; this.raiseFresh = false; this.raising = false;
    this.hold = null;       // 指でつかんでいるパネル
    this.tails = [];        // 指は離れたが、まだ目的の列へ移動中のパネル
    this.quiet = 0; this.over = null; this.events = [];
    // 目標（ステージクリア用）。line: この段より上を空にする。負なら、まだ画面の下にある / hp: 0まで削る
    const goal = opt.goal || null;
    this.fixed = !!goal; this.won = false;
    this.line = goal && goal.line !== undefined ? goal.line : null;
    this.hp = this.hpMax = (goal && goal.hp) || 0;
    this.blocks = [];       // 盤面にあるおじゃま。(r,c) は左下のマス
    this.queue = [];        // これから降るおじゃま {w,h,metal,c,wait}
    this.turn = {}; this.quake = 0; this.guard = 0; this.now = 0; this.broken = 0; this.rockRow = null;
    this.nextId = 1; this.lastRow = null; this.rows = [];
    this.setup(opt.board, opt.rows ?? 7, opt.gaps ?? 12);
    this.rain = opt.rain === undefined ? null : { diff: opt.rain, n: 0, wave: 1 }; // 降り続けるモード
    if (this.rain) { this.fixed = true; this.feed(240); }
    this.vs = opt.vs ? { sent: 0, bang: 0, r: 1, c: 2 } : null; this.out = []; // 対戦。out: 相手へ送るおじゃま
    if (this.vs) this.fixed = true;
  }

  /* ---- 盤面の生成 ---- */
  rnd(n) { // 1..n
    this.seed = (this.seed + 0x6D2B79F5) >>> 0;
    let t = this.seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) % n + 1;
  }
  makeRow() {
    for (;;) {
      const row = [], count = {};
      while (row.length < W) {
        const i = row.length, c = this.rnd(this.cfg.colors);
        if (this.lastRow && this.lastRow[i] === c) continue;
        if (i > 1 && row[i - 1] === c && row[i - 2] === c) continue;
        row.push(c); count[c] = (count[c] || 0) + 1;
      }
      if (Object.values(count).every(n => n === 2)) continue;
      return this.lastRow = row;
    }
  }
  panel(color, r, c, state = 'normal') {
    return { id: this.nextId++, color, r, c, state, t: 0, changed: false, matching: false, chaining: false,
      prop: false, any: false, noSwap: false, queued: false, idx: 0, size: 0, ox: 0, oy: 0 };
  }
  setup(board, tall, gaps) {
    const cols = [];
    if (board) { // テスト用: 上の段から並べた文字列の配列
      const b = board.slice().reverse();
      for (let r = 1; r <= H; r++) cols[r] = [...(b[r - 1] || '000000')].map(Number);
    } else {
      const start = []; for (let i = 0; i < tall; i++) start.push(this.makeRow().slice());
      const height = Array(W).fill(tall);
      for (let n = gaps; n > 0;) { const c = this.rnd(W) - 1; if (height[c]) { height[c]--; n--; } }
      for (let r = 1; r <= H; r++) cols[r] = Array.from({ length: W }, (_, c) => r <= height[c] ? start[tall - r][c] : 0);
    }
    for (let r = 1; r <= H; r++) this.rows[r] = cols[r].map((v, c) => this.panel(v, r, c));
    this.rows[0] = this.makeRow().map((v, c) => this.panel(v, 0, c, 'dim'));
  }

  /* ---- 入力 ---- */
  at(r, c) { return this.rows[r] && this.rows[r][c]; }
  grab(r, c) {
    const p = this.at(r, c);
    if (this.over || this.closing() || !p || r < 1 || !p.color) return false;
    const early = !this.movable(p);
    if (early && p.state !== 'hover' && !p.noSwap && !this.hatching(p)) return false;
    const h = this.hold;
    if (h && h.target !== h.p.c) { h.released = true; this.tails.push(h); }
    this.tails = this.tails.filter(o => o.p !== p);
    this.hold = { p, target: c, finger: c, wait: 0, released: false, state: p.state, early };
    return true;
  }
  hatching(p) { return !!p.gid && p.state === 'match' && p.gy === 0; } // 崩れて、もうすぐパネルになるマス
  drag(c) {
    const h = this.hold; c = Math.max(0, Math.min(W - 1, c));
    if (h && !h.released && h.finger !== c) h.finger = h.target = c;
  }
  // 時間切れか目標達成。動いているものが落ち着くのを待つ間
  closing() { return !!this.won || (this.limit > 0 && this.clock >= this.limit); }
  lined() { return this.line !== null && this.line !== undefined; }
  left() { // ラインより上に残っている枚数（まだ出てきていない段も含む）
    if (!this.lined()) return 0;
    let n = W * Math.max(0, -this.line - 1);
    for (let r = Math.max(0, this.line + 1); r <= H; r++) for (const p of this.rows[r]) if (p.color) n++;
    return n;
  }
  win() { this.won = true; this.release(); }
  release() { if (this.hold) this.hold.released = true; }
  setRaise(on) { if (on && !this.raiseHeld) this.raiseFresh = true; this.raiseHeld = on; }

  movable(p) { return !p.gid && !p.noSwap && (p.state === 'normal' || p.state === 'swap' || p.state === 'fall' || p.state === 'land'); }
  canSwap(a, b) {
    if (!a || !b || a.r !== b.r || a.r < 1 || Math.abs(a.c - b.c) !== 1) return false;
    if ((!a.color && !b.color) || !this.movable(a) || !this.movable(b)) return false;
    const ua = this.at(a.r + 1, a.c), ub = this.at(b.r + 1, b.c);
    if (ua && (ua.state === 'hover' || ub.state === 'hover')) return false;
    if (!a.color || !b.color) {
      const busy = (x, y) => x && y && x.state === 'swap' && y.state === 'swap' && !x.color !== !y.color;
      if (busy(ua, ub) || (a.r > 1 && busy(this.at(a.r - 1, a.c), this.at(b.r - 1, b.c)))) return false;
    }
    return true;
  }
  exchange(a, b) {
    const { r, c } = a; a.r = b.r; a.c = b.c; b.r = r; b.c = c;
    this.rows[a.r][a.c] = a; this.rows[b.r][b.c] = b;
  }
  flags(p) { p.idx = p.size = 0; p.noSwap = p.queued = p.any = p.prop = false; }
  swap(a, b) {
    const dir = b.c - a.c;
    this.exchange(a, b);
    a.ox -= dir; b.ox += dir;
    for (const p of [a, b]) { this.flags(p); p.state = 'swap'; p.t = this.cfg.swap; p.changed = true; }
    for (const p of [a, b]) {
      const dn = this.at(p.r - 1, p.c), up = this.at(p.r + 1, p.c);
      if (p.color && p.r > 1 && (!dn.color || dn.state === 'fall')) p.noSwap = true;
      if (!p.color && up && up.color) p.noSwap = true;
    }
    this.events.push({ type: 'swap' });
  }
  moveHeld() {
    this.tails = this.tails.filter(h => this.advance(h));
    if (this.hold && !this.advance(this.hold)) this.hold = null;
  }
  advance(h) { // false を返したら、その移動は終わり
    const { p } = h;
    if (h.early) {                            // 浮いている間に触られた。動かせるようになるまで待つ
      if (!p.color || (p.state !== 'hover' && !this.movable(p) && !p.noSwap && !this.hatching(p))) return false;
      if (h.released && h.target === p.c) return false;
      if (!this.movable(p)) return true;
      h.early = false; h.state = p.state;
    }
    const lost = !p.color || !['normal', 'swap', 'land', 'fall'].includes(p.state) || (p.state === 'fall' && h.state !== 'fall');
    h.state = p.state;
    if (lost) return false;
    if (h.wait > 0) h.wait--;
    if (h.target !== p.c && h.wait === 0) {
      const from = p.c, q = this.at(p.r, from + Math.sign(h.target - from));
      if (this.canSwap(p, q)) {
        this.swap(p, q); h.wait = this.cfg.repeat; h.state = p.state;
        // 押しのけられた側が元の列へ戻ろうとすると、互いに入れ替え続けてしまう
        for (const o of [...this.tails, this.hold]) if (o && o !== h && o.p === q && o.target === from + Math.sign(h.target - from)) o.target = from;
      } else if (h.released && !p.noSwap) h.target = p.c; // 指が離れていれば、ふさがった所で止まる
    }
    return !(h.released && h.target === p.c);
  }

  /* ---- 1フレーム ---- */
  tick() {
    if (this.over) return;
    const topped = this.topped(), closing = this.closing();
    this.now++;
    if (this.quake > 0) this.quake--;
    if (this.guard > 0) this.guard--;
    if (this.pre > 0) this.pre--; else if (this.stop > 0) this.stop--;
    this.lock = this.active > 0 || this.prevActive > 0 || this.quake > 0;
    if (!this.fixed && this.toNext <= 0 && this.lv < MAX_LV) { this.lv++; this.toNext += need(this.lv); this.events.push({ type: 'level', lv: this.lv }); }
    if (this.vs && this.clock && this.clock % SPEEDUP === 0 && this.lv < MAX_LV) this.lv++;
    if (!closing) this.rise(topped);
    if (this.over) return;
    this.moveHeld();
    this.checkMatches(topped);
    for (let r = 1; r < this.rows.length; r++) for (const p of this.rows[r].slice()) { // おじゃまは左下のマスの番でまとめて動かす
      if (!p.gid) { if (p.drop !== this.now) this.update(p); } else if (p.gx === 0 && p.gy === 0) this.updateBlock(this.block(p.gid));
    }
    if (!closing) this.arrive(topped);
    this.trim();
    this.prevActive = this.active; this.active = 0;
    let chaining = false;
    this.each(p => {
      if (!p.color) return;
      if (p.state !== 'normal' && p.state !== 'land') this.active++;
      if (p.chaining) chaining = true;
    });
    if (this.chain && !chaining) { if (this.vs) this.strike([{ w: W, h: this.chain - 1, metal: false }], this.vs.r, this.vs.c); this.events.push({ type: 'chainEnd', chain: this.chain }); this.chain = 0; }
    if (closing) {
      this.quiet = this.active || this.chain ? 0 : this.quiet + 1;
      if (this.quiet > 2) this.finish(this.won ? 'clear' : 'time');
    } else {
      this.clock++;
      if (this.lined() && this.line >= 0 && this.left() === 0) this.win();
      if (this.limit && this.clock >= this.limit) { this.release(); if (this.active) this.events.push({ type: 'timeup' }); }
    }
  }
  each(f) { for (let r = 1; r < this.rows.length; r++) for (let c = 0; c < W; c++) f(this.rows[r][c]); }
  topped() { return this.rows[H].some(p => p.color && !(p.gid && p.state === 'fall')); }
  finish(why) { this.over = why; this.hold = null; this.tails = []; this.events.push({ type: 'over', why }); }

  rise(topped) {
    const fresh = this.raiseFresh; this.raiseFresh = false;
    const free = !this.lock || this.cfg.burst;
    if (!topped) this.health = this.cfg.grace;
    if (topped || this.falling()) this.raising = false;
    else if (this.raiseHeld && free) this.raising = true;
    if (topped && fresh && free) { // 止まっている間と、おじゃまが乗った直後は、押しても負けにしない
      if (!this.guard && !this.stop && !this.pre) return this.finish('raise');
      this.events.push({ type: 'deny' });
    }
    if (this.raising) {                     // 手動: 1段16フレーム、押しかけの1段は最後まで上がる
      if (!free) return;
      this.stop = 0;
      if (--this.d <= 0) { this.newRow(); this.score++; this.raising = false; this.events.push({ type: 'raise' }); }
      return;
    }
    if (this.lock || this.pre > 0 || this.stop > 0) return;
    if (topped) { if (--this.health <= 0) this.finish('top'); return; }
    if (--this.riseT <= 0) {
      if (--this.d <= 0) this.newRow();
      this.riseT += RISE[this.lv - 1] / UNITS;
    }
  }
  newRow() {
    const row = this.makeRow().slice();
    if (this.vs) for (let i = 0; i < 2 && this.vs.bang > 0; i++) { row[this.rnd(W) - 1] = BANG; this.vs.bang--; }
    this.rows.unshift(row.map((v, c) => this.panel(v, 0, c, 'dim')));
    this.rows.forEach((row, r) => row.forEach(p => { p.r = r; }));
    for (const b of this.blocks) b.r++;
    this.trim();
    for (const p of this.rows[1]) { p.state = 'normal'; p.changed = true; }
    this.d = UNITS; this.events.push({ type: 'row' });
    if (this.lined() && ++this.line === 0) this.events.push({ type: 'line' });
  }

  /* ---- そろい判定 ---- */
  canMatch(p) { return p.color > 0 && !p.gid && (p.state === 'normal' || p.state === 'land' || (p.state === 'hover' && p.any)); }
  // 3つ並んだすぐ隣で、同じ色が横に動いている途中か（止まったあと、浮かずにそろうものだけ）
  arriving(q, color) {
    if (!q || q.r < 1 || q.r > H || q.gid || q.color !== color || q.state !== 'swap' || q.queued) return false;
    const dn = this.at(q.r - 1, q.c);
    return !!dn.color && dn.state !== 'hover' && dn.state !== 'fall';
  }
  checkMatches(topped) {
    const hit = new Set(), runs = [], late = new Set();
    const line = (r, c, dr, dc) => {
      let run = [];
      const end = () => { if (run.length >= 3) runs.push({ run, dr, dc }); };
      for (; r <= H && c < W; r += dr, c += dc) {
        const p = this.rows[r][c];
        if (this.canMatch(p) && run.length && run[0].color === p.color) run.push(p);
        else { end(); run = this.canMatch(p) ? [p] : []; }
      }
      end();
    };
    for (let r = 1; r <= H; r++) line(r, 0, 0, 1);
    for (let c = 0; c < W; c++) line(1, c, 1, 0);

    // 隣の同じ色が止まるまで少しだけ待ち、まとめて消す。待つのは長くても入れ替え1回分
    for (const { run, dr, dc } of runs) {
      const a = run[0], z = run[run.length - 1];
      if (run.some(p => p.state === 'hover' || (p.lag || 0) >= this.cfg.swap)) continue;
      if (this.arriving(this.at(a.r - dr, a.c - dc), a.color) || this.arriving(this.at(z.r + dr, z.c + dc), a.color)) run.forEach(p => late.add(p));
    }
    for (let n = -1; late.size && n !== late.size;) { // 交わっている並びも一緒に待つ
      n = late.size;
      for (const { run } of runs) if (run.some(p => late.has(p))) {
        if (run.some(p => p.state === 'hover' || (p.lag || 0) >= this.cfg.swap)) { late.clear(); break; }
        run.forEach(p => late.add(p));
      }
    }
    for (const { run } of runs) if (!late.has(run[0])) run.forEach(p => hit.add(p));
    this.each(p => { if (late.has(p)) p.lag = (p.lag || 0) + 1; else if (p.lag) p.lag = 0; });

    if (hit.size) {
      const list = [...hit].sort((a, b) => b.r - a.r || a.c - b.c), n = list.length, f = this.cfg;
      for (const p of list) { p.matching = true; if (p.state === 'hover') p.chaining = false; }
      const link = list.some(p => p.chaining);
      if (link) { this.chain = this.chain ? this.chain + 1 : 2; this.maxChain = Math.max(this.maxChain, this.chain); }
      if (n > 3) this.maxCombo = Math.max(this.maxCombo, n);
      list.forEach((p, i) => {
        p.state = 'match'; p.t = f.flash + f.face + 1; p.idx = i + 1; p.size = n; p.any = false;
        if (link) p.chaining = true;
      });
      const rocks = this.touching(list), m = rocks.length ? this.crack(rocks, n) : 0;
      this.pre = Math.max(this.pre, f.flash + f.face + f.pop * (n + m));
      if (link || n > 3) {
        const s = topped ? f.stopDanger : link ? f.stopChain : f.stopCombo;
        if (s > this.stop) this.stop = this.stopMax = s;
      }
      this.score += (CHAIN[this.chain] || 0) + COMBO[Math.min(n, 30)];
      this.events.push({ type: 'match', size: n, chain: link ? this.chain : 0, rocks: m, r: list[0].r, c: list[0].c, cells: list.map(p => [p.r, p.c]) });
      if (this.vs) {
        const bang = list.filter(p => p.color === BANG).length, shot = SHOT[Math.min(n, SHOT.length - 1)].map(w => ({ w, h: 1, metal: false }));
        for (let i = 2; i < bang; i++) shot.push({ w: W, h: 1, metal: true });
        this.vs.r = list[0].r; this.vs.c = list[0].c; if (shot.length) this.strike(shot, list[0].r, list[0].c);
      }
      if (this.hpMax && !this.won) {
        const dmg = n + Math.max(0, n - 3) * 2 + (link ? this.chain * 4 : 0);
        this.hp = Math.max(0, this.hp - dmg); this.events.push({ type: 'hit', dmg });
        if (!this.hp) this.win();
      }
    }
    this.each(p => { // 着地してもそろわなかったパネルは連鎖の権利を失う
      if (p.chaining && !p.matching && !late.has(p) && !p.any && this.canMatch(p) && (p.r === 1 || this.at(p.r - 1, p.c).state !== 'swap')) p.chaining = false;
    });
  }

  /* ---- パネルの状態遷移（下の段から順に呼ばれる） ---- */
  update(p) {
    p.changed = p.prop = p.matching = false;
    if (p.ox) p.ox = Math.sign(p.ox) * Math.max(0, Math.abs(p.ox) - Math.max(1 / this.cfg.swap, Math.abs(p.ox) / this.cfg.swap));
    if (p.oy) p.oy = Math.max(0, p.oy - 1 / this.cfg.fall);
    const dn = this.at(p.r - 1, p.c), f = this.cfg;
    switch (p.state) {
      case 'normal': this.settle(p, dn); break;
      case 'land':
        this.settle(p, dn);
        if (p.state === 'land' && --p.t <= 0) { p.state = 'normal'; p.changed = true; }
        break;
      case 'swap':
        if (--p.t <= 0) {
          if (p.color && (!dn.color || dn.state === 'hover' || dn.state === 'fall' || p.queued)) {
            this.flags(p); p.state = 'hover'; p.t = f.hover; p.changed = true;
            p.prop = dn.prop; p.any = dn.color > 0 && dn.state === 'hover' && dn.any;
          } else { p.state = 'normal'; p.noSwap = false; p.changed = true; }
        } else if (dn.changed && dn.prop) { p.queued = p.color > 0; p.changed = p.prop = true; }
        break;
      case 'match': if (--p.t <= 0) { p.state = 'popping'; p.t = p.idx * f.pop; p.changed = true; } break;
      case 'popping':
        if (--p.t <= 0) {
          this.score += 10; this.cleared++; this.toNext--; if (this.vs && this.cleared % BANG_EVERY === 0) this.vs.bang = Math.min(3, this.vs.bang + 1);
          this.events.push({ type: 'pop', r: p.r, c: p.c, color: p.color, idx: p.idx, chain: this.chain });
          if (p.idx === p.size) this.vanish(p);
          else { p.state = 'popped'; p.t = (p.size - p.idx) * f.pop; p.changed = true; }
        }
        break;
      case 'popped': if (--p.t <= 0) this.vanish(p); break;
      case 'hover':
        p.any = false;
        if (--p.t <= 0) {
          if (dn.state === 'hover') p.t = dn.t;
          else if (dn.state === 'fall') { p.state = 'fall'; p.t = dn.t; p.changed = true; }
          else if (dn.color) this.land(p);
          else this.fall(p, dn);
        }
        break;
      case 'fall':
        if (--p.t > 0) break;
        if (!dn.color) this.fall(p, dn);
        else if (dn.state === 'fall') p.t = dn.t;           // 下も落下中なら歩調を合わせる
        else if (dn.state === 'hover') { const prop = dn.prop; this.flags(p); p.state = 'hover'; p.t = dn.t; p.prop = prop; p.changed = true; }
        else this.land(p);
        break;
    }
  }
  vanish(p) { this.flags(p); p.color = 0; p.state = 'normal'; p.t = 0; p.chaining = false; p.ox = p.oy = 0; p.prop = p.changed = true; }
  land(p) { p.state = 'land'; p.t = 12; p.oy = 0; p.changed = true; this.events.push({ type: 'land', r: p.r, c: p.c }); }
  fall(p, dn) { this.exchange(p, dn); p.oy += 1; p.t = this.cfg.fall; p.state = 'fall'; p.changed = true; }
  settle(p, dn) { // 静止中のパネルが支えを失ったか
    if (!p.color) return;
    if (!dn.color && dn.drop === this.now) return this.fall(p, dn); // 下のおじゃまが落ちたら、ためずに一緒に落ちる
    if (dn.changed && dn.state === 'hover') return this.hover(p, dn, dn.t);
    if (!dn.color && dn.state === 'normal') return this.hover(p, dn, this.cfg.hover);
    if (dn.changed && dn.queued && dn.prop && dn.state === 'swap') {
      let t = dn.t, q = this.at(dn.r - 1, dn.c);
      while (q && q.state === 'swap') { t += q.t; q = this.at(q.r - 1, q.c); }
      this.hover(p, dn, t + (q && q.state === 'hover' ? q.t : this.cfg.hover));
    }
  }
  hover(p, dn, t) {
    this.flags(p); p.state = 'hover'; p.t = t; p.changed = true;
    if (!dn.prop) return;
    p.prop = p.chaining = true;
    if (!dn.color || dn.any) { p.any = true; return; }
    while (dn && (dn.state === 'swap' || (dn.changed && dn.prop && !dn.any && dn.state === 'hover'))) dn = this.at(dn.r - 1, dn.c);
    if (dn && dn.prop) p.any = !dn.color || dn.any;
  }

  /* ---- おじゃま ----  複数マスで1つの塊。マス側は gid と塊の中の位置 (gx,gy) を持つ */
  block(id) { return this.blocks.find(b => b.id === id); }
  falling() { return this.blocks.some(b => b.state === 'fall'); }
  cells(b) { const o = []; for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) o.push(this.rows[b.r + y][b.c + x]); return o; }
  mood(b, state) { b.state = state; for (const p of this.cells(b)) { p.state = state; p.t = b.t; p.changed = true; } }
  send(w, h = 1, metal = false, wait = 0) { // 列は幅ごとに順番に切り替わる
    const i = this.turn[w] || 0; this.turn[w] = (i + 1) % DROP[w].length;
    this.queue.push({ w, h, metal, wait, c: DROP[w][i] });
  }
  strike(list, r, c) { for (const o of list) this.vs.sent += o.w * o.h; this.out.push(...list); this.events.push({ type: 'attack', list, r, c }); }
  feed(wait) { const g = rainStep(this.rain.diff, this.rain.n, n => this.rnd(n)); this.send(g.w, g.h, g.metal, wait ?? g.wait); }
  // 降ってくる順番。詰まっている間・別のおじゃまが落下中・画面の上に残りがある間は待つ
  arrive(topped) {
    const q = this.queue[0]; if (!q) return;
    for (const o of this.queue) if (o.wait > 0) o.wait--;
    if (q.wait > 0) return;
    if (topped || this.topped() || this.falling() || this.rows.length > H + 1) return;
    if (q.h === 1 && (this.active || this.prevActive)) return; // 1段のものは、盤面が静まるまで待つ
    this.queue.shift(); this.spawn(q);
    if (this.rain) {
      const w = 1 + Math.floor(++this.rain.n / RAIN_SET); this.feed();
      if (w > this.rain.wave) { this.rain.wave = w; this.events.push({ type: 'wave', n: w }); }
    }
  }
  spawn({ w, h, metal, c }) {
    const b = { id: this.nextId++, r: H + 1, c, w, h, metal: !!metal, state: 'fall', t: 1, oy: 0, quake: QUAKE(w * h), seen: false, end: 0 };
    for (let y = 0; y < h; y++) this.rows.push(Array.from({ length: W }, (_, x) => {
      const p = this.panel(0, H + 1 + y, x); if (x >= c && x < c + w) Object.assign(p, { color: ROCK, gid: b.id, gx: x - c, gy: y, state: 'fall' }); return p;
    }));
    this.blocks.push(b); this.events.push({ type: 'spawn', w, h, c }); return b;
  }
  trim() { while (this.rows.length > H + 1 && this.rows[this.rows.length - 1].every(p => !p.color)) this.rows.pop(); }
  updateBlock(b) {
    for (const p of this.cells(b)) p.changed = p.prop = p.matching = false;
    if (b.oy) b.oy = Math.max(0, b.oy - 1 / this.cfg.fall);
    if (b.r <= H) b.seen = true;
    if (b.state === 'match') {
      b.t--;
      for (const p of this.cells(b)) if (p.pt === b.t && p.r <= H) { this.broken++; this.score += 10; this.events.push({ type: 'crumble', r: p.r, c: p.c, idx: p.idx, color: p.next, metal: b.metal, chain: this.chain }); }
      if (b.t <= 0) this.convert(b);
      return;
    }
    if (b.state === 'fall' && --b.t > 0) { for (const p of this.cells(b)) p.t = b.t; return; }
    const under = b.r === 1 ? [] : this.rows[b.r - 1].slice(b.c, b.c + b.w), held = under.filter(p => p.color);
    if (b.r > 1 && !held.length) { // 塊ごと1段下へ。空きマスは塊の上へ回る
      for (const p of under) {
        for (let y = 0; y < b.h; y++) { const q = this.rows[b.r + y][p.c]; q.r--; this.rows[q.r][q.c] = q; }
        p.r = b.r + b.h - 1; this.rows[p.r][p.c] = p; p.drop = this.now; p.changed = true;
      }
      b.r--; b.oy += 1; b.t = this.cfg.fall; this.mood(b, 'fall');
    } else if (b.state === 'fall') {
      if (held.length && held.every(p => p.state === 'fall')) { b.t = Math.min(...held.map(p => p.t)); for (const p of this.cells(b)) p.t = b.t; return; } // 下も落下中なら歩調を合わせる
      b.t = 0; b.oy = 0; this.mood(b, 'normal');
      if (b.quake && b.r <= H) { this.quake = Math.max(this.quake, b.quake); this.guard = Math.max(this.guard, b.quake + 60); this.events.push({ type: 'thud', r: b.r, c: b.c, w: b.w, h: b.h, metal: b.metal }); b.quake = 0; }
    }
  }
  touching(list) { // 消えるパネルに接した塊と、そこにくっついた同じ種類の塊
    const ok = this.blocks.filter(b => b.state === 'normal' && (b.seen || b.r <= H)), out = new Set();
    const near = (a, r, c, w, h) => (a.c < c + w && c < a.c + a.w && (a.r + a.h === r || r + h === a.r)) || (a.r < r + h && r < a.r + a.h && (a.c + a.w === c || c + w === a.c));
    for (const b of ok) if (list.some(p => near(b, p.r, p.c, 1, 1))) out.add(b);
    for (const a of out) for (const b of ok) if (!out.has(b) && a.metal === b.metal && near(a, b.r, b.c, b.w, b.h)) out.add(b);
    return [...out];
  }
  crack(rocks, n) { // 右から左、下から上へ1マスずつ崩れる。パネルになるのは塊のいちばん下の段だけ
    const f = this.cfg, all = rocks.flatMap(b => this.cells(b)).sort((a, b) => a.r - b.r || b.c - a.c), m = all.filter(p => p.r <= H).length, row = {};
    for (const b of rocks) { b.seen = true; b.t = b.end = f.flash + f.face + f.pop * (n + m) + 1; this.mood(b, 'match'); }
    all.forEach((p, i) => {
      p.idx = i + 1; p.pt = f.pop * Math.max(0, m - i - 1);
      if (p.gy === 0) p.next = (row[p.r] = row[p.r] || this.rockColors())[p.c];
    });
    return m;
  }
  rockColors() { // 崩れて出てくる色。横のとなりと、前に出した段の同じ列とは違う色にする
    const row = []; while (row.length < W) { const c = this.rnd(this.cfg.colors), i = row.length; if (row[i - 1] === c || (this.rockRow && this.rockRow[i] === c)) continue; row.push(c); }
    return this.rockRow = row;
  }
  convert(b) {
    for (const p of this.cells(b)) {
      if (p.gy) { p.gy--; p.state = 'normal'; p.t = p.idx = 0; continue; }
      this.flags(p); p.color = p.next; p.gid = p.gx = p.gy = p.next = p.pt = undefined;
      p.state = 'hover'; p.t = this.cfg.gHover; p.chaining = p.prop = p.changed = true; p.drop = this.now;
    }
    b.r++; b.h--; b.state = 'normal'; b.t = 0;
    if (!b.h) this.blocks = this.blocks.filter(o => o !== b);
  }

  /* ---- 中断と再開 ---- */
  save() { const o = Object.assign({}, this); o.hold = null; o.tails = []; o.events = []; return JSON.parse(JSON.stringify(o)); }
  static load(o) { return Object.assign(Object.create(Engine.prototype), { blocks: [], queue: [], turn: {}, quake: 0, guard: 0, now: 0, broken: 0, rockRow: null, rain: null, vs: null, out: [] }, o); }
}
/* ---- ステージクリア: 全30面、5面ごとに特別な面 ----  速さと量は bot.js で測って決めた仮の値 */
const STAGES = 30;
function stageOpt(n) {
  const lv = Math.round(2 + (n - 1) * 1.1);
  if (n % 5 === 0) return { lv: Math.max(1, lv - 3), rows: 6, gaps: 10, goal: { hp: 35 + n * 4 } };
  return { lv, rows: n < 3 ? 5 : 6, gaps: n < 3 ? 6 : 9, goal: { line: 1 - Math.round((n - 1) * .45) } };
}
/* ---- おじゃまチャレンジ ----  8個で1ウェーブ、最後の1個は大きい。量と間隔は bot.js で測って決めた仮の値 */
const RAIN_SET = 8, RAIN_LV = [4, 8, 12], RAIN_GAP = [900, 720, 560];
function rainStep(diff, n, rnd) {
  const wave = 1 + Math.floor(n / RAIN_SET), i = n % RAIN_SET, gap = Math.round(Math.max(.4, 1 - (wave - 1) * .06) * RAIN_GAP[diff]);
  if (i === RAIN_SET - 1) return { w: W, h: Math.min(5, 1 + Math.ceil(wave / 2)), metal: false, wait: Math.round(gap * 1.5) }; // 大物の前は少し長く待つ
  if (wave > 2 && i === 4) return { w: W, h: 1, metal: true, wait: gap };
  const w = Math.min(W, 2 + rnd(Math.min(4, 1 + wave)));
  return { w, h: wave > 3 && rnd(4) === 1 ? 2 : 1, metal: false, wait: gap };
}
const rainOpt = diff => ({ lv: RAIN_LV[diff], rows: 5, gaps: 8, rain: diff });
// 対戦の1フレーム: 攻撃を相手の待ち行列へ移す
function trade(a, b) { for (const [x, y] of [[a, b], [b, a]]) { for (const o of x.out) y.send(o.w, o.h, o.metal, TRAVEL); x.out.length = 0; } }
if (typeof module !== 'undefined') module.exports = { trade, BANG, TRAVEL, SPEEDUP, rainOpt, rainStep, RAIN_SET, ROCK, STAGES, stageOpt, Engine, DEFAULTS, RISE, W, H };

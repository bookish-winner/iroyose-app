/* いろよせ — 画面・入力・音。ゲームのルールは engine.js */
'use strict';
{
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ---- 設定 ---- */
const FALL = [4, 3, 2]; // 難易度ごとの落下（1段あたりフレーム）。難易度で変わるのは落下だけ
const GHOVER = [31, 21, 13], EXTRA = [60, 30, 0]; // おじゃまが変わってから落ちるまで / おじゃまチャレンジだけの、詰まってからの猶予の上乗せ
const NAMES = ['ビギナー', 'ノーマル', 'ハード'];
const SLIDERS = [
  ['lv', '開始レベル', 1, 50, 1, 'せり上がりの速さ。1は約16秒で1段、50は約0.8秒で1段。'],
  ['fallAdj', '落下の遅さ', -2, 4, 1, '難易度の落下時間（ビギナー4・ノーマル3・ハード2）に足します。大きいほどゆっくり。'],
  ['hover', '落ちる前のため', 1, 30, 1, '消えたあと、上のパネルが浮いている時間。連鎖を差し込む猶予です。'],
  ['flash', '点滅', 5, 80, 1, 'そろってから光っている時間。'],
  ['face', '光りきっている時間', 1, 40, 1, '点滅のあと、弾け始めるまで。'],
  ['pop', '1枚が弾ける間隔', 1, 16, 1, '大きいほど、大量に消したときの猶予がのびます。'],
  ['swap', '入れ替えの時間', 2, 8, 1, '小さいほどキビキビ動きます。'],
  ['stopCombo', '同時消しのストップ', 0, 300, 10, ''],
  ['stopChain', '連鎖のストップ', 0, 600, 10, ''],
  ['grace', '詰まってからの猶予', 1, 180, 1, ''],
];
const BASE = Object.assign({}, DEFAULTS, { lv: 5, fallAdj: 0, diff: 1, lefty: false, bgm: 5, se: 8, calm: matchMedia('(prefers-reduced-motion:reduce)').matches });
let store = {};
try { store = JSON.parse(localStorage.getItem('iroyose') || '{}') || {}; } catch { store = {}; }
const S = Object.assign({}, BASE, store.set);
if (S.sound === false && !(store.set && 'bgm' in store.set)) S.bgm = S.se = 0; delete S.sound; // 前の版で音を切っていた人は、切ったまま
const best = Object.assign({}, store.best);
const cleared = Object.assign({}, store.cleared); // 難易度 → { 面: 最短フレーム }
// 手触りを変えて出した記録は、名前の末尾に t を付けて別に残す（面と相手の解放は共通）
const TUNED = ['fallAdj', 'hover', 'flash', 'face', 'pop', 'swap', 'stopCombo', 'stopChain', 'grace', 'burst'], isTuned = () => TUNED.some(k => S[k] !== BASE[k]);
const book = (all, t) => all[S.diff + (t ? 't' : '')] || (all[S.diff + (t ? 't' : '')] = {}), both = all => ({ ...book(all, true), ...book(all, false) }), mark = (all, n) => (book(all, false)[n] ? '' : '*');
const done = () => both(cleared);
const beaten = Object.assign({}, store.beaten);  // 難易度 → { 相手: 最短フレーム }
const wins = () => both(beaten);
const persist = () => { try { localStorage.setItem('iroyose', JSON.stringify({ set: S, best, cleared, beaten })); } catch { /* 保存できなくても遊べる */ } };
// 遊びかけのゲーム。ページが閉じられても続きから遊べるように残す
const SLOT = 'iroyose-game';
const snap = () => ({ v: 1, game: E.save(), other: O ? O.save() : null, mode, stage, foe, tuned, diff: S.diff });
const keep = () => { if (E && !E.over) try { localStorage.setItem(SLOT, JSON.stringify(snap())); } catch { /* 保存できなくても遊べる */ } };
const forget = () => { try { localStorage.removeItem(SLOT); } catch { /* 同上 */ } };
const kept = () => { try { return JSON.parse(localStorage.getItem(SLOT)); } catch { return null; } };
const cfg = () => ({ fall: Math.max(1, FALL[S.diff] + S.fallAdj), hover: S.hover, flash: S.flash, face: S.face, pop: S.pop, swap: S.swap,
  stopCombo: S.stopCombo, stopChain: S.stopChain, stopDanger: S.stopChain * 2, grace: S.grace, burst: S.burst, gHover: GHOVER[S.diff] });

/* ---- パネル画像とレイアウト ---- */
const field = $('field'), ctx = field.getContext('2d'), over = $('fx'), fg = over.getContext('2d'), back = new Backdrop($('bg')), mg = $('foe').getContext('2d'), pg = $('foeF').getContext('2d');
const G = 48;                       // 描画の座標は1マス=48。画面へは拡大して、角の立ったドットで映す
let sprites = {}, cell = 40, FX = 0, FY = 0, OX = 0, OY = 0, goal = [60, 30], foeAt = [0, 0];
function layout() {
  const m = $('main'); m.classList.toggle('left', S.lefty);
  const dpr = window.devicePixelRatio || 1, w = m.clientWidth - 78 - 10 - 8, h = m.clientHeight - 10;
  cell = Math.max(18, Math.floor(Math.min(w / W, h / H, 64) * dpr) / dpr);
  const even = Math.floor(cell * dpr / 24) * 24 / dpr; if (even > cell * .94) cell = even; // 1ドットが端末の画素で割り切れるなら、そろえる
  field.style.width = cell * W + 'px'; field.style.height = cell * H + 'px';
  $('side').style.height = cell * H + 4 + 'px';
  field.width = W * G; field.height = H * G;
  if (O) { // 相手の盤面。背の低い画面では縮め、入らなければ顔を省く
    let room = cell * H - 200; const small = room < 146; $('foeF').hidden = small; if (!small) room -= 50;
    const h2 = clamp(Math.floor(room / 24) * 24, 72, 144); $('foe').style.height = h2 + 'px'; $('foe').style.width = h2 / 2 + 'px';
  }
  const b = field.getBoundingClientRect(), q = $('score').getBoundingClientRect(), u = cell / G;
  FX = b.left; FY = b.top; OX = Math.ceil(FX / u / 2) * 2; OY = Math.ceil(FY / u / 2) * 2; // 演出の面も盤面と同じ升目に乗せる
  const x0 = FX - OX * u, y0 = FY - OY * u;
  over.width = Math.ceil((innerWidth - x0) / u); over.height = Math.ceil((innerHeight - y0) / u);
  Object.assign(over.style, { left: x0 + 'px', top: y0 + 'px', width: over.width * u + 'px', height: over.height * u + 'px' });
  goal = [(q.left + 24 - x0) / u, (q.top + q.height / 2 - y0) / u];
  if (O) { const z = $('foe').getBoundingClientRect(); foeAt = [(z.left + z.width / 2 - x0) / u, (z.top + z.height / 2 - y0) / u]; }
  back.resize(innerWidth, innerHeight, u * 2, x0, y0);
  if (!sprites[1]) for (let c = 1; c <= 6; c++) for (const mode of ['', 'flash', 'lit', 'dim', 'gray']) sprites[c + mode] = makeTile(c, mode);
  back.draw(); draw();
}

/* ---- 音 ----  音源は sound.js、譜面は songs.js */
const snd = new Sound(), sfx = (...a) => snd.fire(...a); snd.volume(S.bgm, S.se);
for (const t of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) document.addEventListener(t, () => snd.wake(), { capture: true, passive: true });
function tune() { // いまのモードの曲
  if (O) return [foe < 5 ? 'vs1' : foe < FOES.length ? 'vs2' : 'vs3'];
  if (mode === 'stage') { const n = Math.floor((stage - 1) / 10); return [stage % 5 ? 'stage' : 'core', { key: [0, 2, -1][n] || 0, rate: 1 + n * .05 }]; } // 10面ごとに調と速さが変わる
  return [mode === 'garbage' ? 'garbage' : mode === 'attack' ? 'attack' : 'endless'];
}
let hotAt = -999;
function mood() { // 山が高い間と、時間切れの直前は、曲がピンチの伴奏になる
  const p = peak(), left = E.limit ? E.limit - E.clock : 1e9; if (p >= H - 1 || left < 900) hotAt = frame; else if (p >= H - 2 && frame - hotAt < 90) hotAt = frame;
  snd.mood(frame - hotAt < 90, E.rain ? 1 + Math.min(.1, E.rain.wave * .01) : mode === 'stage' ? 1 : 1 + Math.min(1, (E.lv - 1) / 49) * .12);
}

/* ---- 進行 ---- */
let tuned = false, E = null, O = null, com = null, foe = 1, foeT = 0, foeShake = 0, mode = 'endless', stage = 1, core = { hit: 0, lag: 0, spin: 0 }, state = 'menu', ready = 0, intro = 0, overT = 0, frame = 0, shown = {}, low = false;
let fx = [], shake = 0, link = null, chainFrom = 0, rolled = 0;
const show = id => { for (const s of ['menu', 'stages', 'foes', 'how', 'set', 'paused', 'over']) $(s).hidden = s !== id; $('fx').style.visibility = id === 'paused' ? 'hidden' : ''; $('app').style.visibility = ['menu', 'stages', 'foes', 'how', 'set'].includes(id) ? 'hidden' : ''; };
const key = () => mode + S.diff + (tuned ? 't' : '');
const total = () => (O ? E.vs.sent : E.score); // 左上に出す数
const mmss = f => { const s = Math.floor(f / 60); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

function start(m) {
  mode = m; tuned = isTuned(); forget(); snd.stop(.2); hotAt = -999; snd.mood(false); snd.key = SONGS[m === 'vs' ? 'vs1' : m === 'stage' ? 'stage' : m].key; sfx('start');
  const c = cfg(); if (m === 'garbage') c.grace += EXTRA[S.diff];
  const seed = Math.floor(Math.random() * 2 ** 31); O = com = null; foeT = foeShake = 0;
  if (m === 'vs') { O = new Engine({ ...c, burst: false }, { ...foeOpt(foe), seed }); com = new Com(O, FOES[foe - 1], PACE[S.diff], seed + 1); } // 並びは両者同じ
  E = new Engine(c, m === 'vs' ? { ...foeOpt(foe), seed } : m === 'garbage' ? rainOpt(S.diff) : m === 'stage' ? stageOpt(stage) : { lv: S.lv, limit: m === 'attack' ? 7200 : 0 });
  core = { hit: 0, lag: E.hpMax, spin: 0 }; label();
  fx = []; ready = 135; intro = S.calm ? 99 : 0; overT = shake = rolled = 0; link = null; reveal = null; state = 'ready'; up(); show(null); layout();
}
function pause() { if (state === 'play' || state === 'ready') { disarm(); state = 'paused'; up(); sfx('pause'); snd.hold(true); switches(); $('bye').hidden = true; show('paused'); keep(); } }
function resume() { ready = 135; intro = 99; state = 'ready'; show(null); }
function menu() { state = 'menu'; E = O = com = null; forget(); fx = []; heroT = 0; refreshMenu(); show('menu'); draw(); snd.mood(false); snd.play('title'); }
function label() { // 終わる・戻るボタンの行き先と、横の箱の見出し
  const st = mode === 'stage'; $('quitP').textContent = $('quitO').textContent = st ? 'ステージ選択へ' : O ? 'あいて選びへ' : 'タイトルへ';
  $('spB').hidden = $('foeBox').hidden = !O; $('scoreL').textContent = O ? 'おくった' : 'スコア'; $('lvB').hidden = $('mcB').hidden = !!O; if (O) $('foeN').textContent = FOES[foe - 1].name;
  $('lvL').textContent = st ? 'ステージ' : E.rain ? 'ウェーブ' : 'レベル'; $('mcL').textContent = E.rain ? 'こわした' : !st ? '最大連鎖' : E.hpMax ? 'パワー' : 'のこり'; shown = {};
}
function leave() { const m = mode; menu(); if (m === 'stage') stages(); if (m === 'vs') foes(); }
function foes() {
  const d = wins(), count = Object.keys(d).length; show('foes'); $('foInfo').textContent = `${NAMES[S.diff]}　${count} / ${FOES.length} 人に勝利。難易度で相手の手の速さが変わります。${Object.keys(d).some(n => mark(beaten, n)) ? '*は調整ありの記録。' : ''}`;
  let now = 1; while (d[now]) now++;
  $('foeList').replaceChildren(...FOES.map((f, i) => {
    const n = i + 1, b = document.createElement('button'), t = document.createElement('span'), s = document.createElement('small'), im = document.createElement('canvas'), shut = !d[n] && n !== now;
    im.width = im.height = 24; im.getContext('2d').drawImage(face(n, d[n] ? 2 : 0, shut), 0, 0); b.className = d[n] ? 'done' : n === now ? 'now' : ''; b.disabled = shut;
    t.textContent = shut ? '？？？' : f.name; s.textContent = d[n] ? mmss(d[n]) + mark(beaten, n) : n === now ? 'つぎの相手' : ''; t.append(s); b.append(im, t); b.onclick = () => { foe = n; start('vs'); }; return b;
  }));
}
function stages() {
  const d = done(), count = Object.keys(d).length; show('stages');
  $('stInfo').textContent = `${NAMES[S.diff]}　${count} / ${STAGES} クリア。難易度ごとに記録します。${Object.keys(d).some(n => mark(cleared, n)) ? '*は調整ありの記録。' : ''}`;
  let now = 1; while (d[now]) now++;
  $('grid').replaceChildren(...Array.from({ length: STAGES }, (_, i) => {
    const n = i + 1, b = document.createElement('button'), s = document.createElement('small');
    b.className = [n % 5 ? '' : 'sp', d[n] ? 'done' : n === now ? 'now' : ''].join(' ').trim(); b.disabled = !d[n] && n !== now;
    s.textContent = d[n] ? (d[n] / 60).toFixed(1) + '秒' + mark(cleared, n) : n % 5 ? (n === now ? 'つぎ' : '') : '特別';
    b.setAttribute('aria-label', `ステージ${n}${n % 5 ? '' : '（特別）'}${d[n] ? ' クリア済み' : ''}`); b.append(String(n)); if (s.textContent) b.append(s);
    b.onclick = () => { stage = n; start('stage'); }; return b;
  }));
}
function refreshMenu() {
  $('vsN').textContent = `${Object.keys(wins()).length} / ${FOES.length}`;
  $('stN').textContent = `${Object.keys(done()).length} / ${STAGES}`;
  $('d' + S.diff).checked = true;
  const tag = isTuned() ? 't' : '';
  const b = [['エンドレス', 'endless'], ['2分', 'attack'], ['おじゃま', 'garbage']].filter(q => best[q[1] + S.diff + tag]).map(q => q[0] + ' ' + best[q[1] + S.diff + tag]);
  $('best').textContent = b.length ? (tag ? '調整ありの記録　' : '最高記録　') + b.join('・') : 'レベル' + S.lv + 'からスタート';
}
function finish(why) {
  state = 'over'; overT = 0; link = null; forget();
  const e = E, st = mode === 'stage', win = why === 'clear', sec = f => (f / 60).toFixed(1) + '秒';
  let was, rec, rows; const adj = tuned ? '（調整あり）' : '', draw2 = why === 'draw';
  if (O) { const d = book(beaten, tuned); was = d[foe] || 0; rec = win && (!was || e.clock < was); if (rec) { d[foe] = e.clock; persist(); } }
  else if (st) { const d = book(cleared, tuned); was = d[stage] || 0; rec = win && (!was || e.clock < was); if (rec) { d[stage] = e.clock; persist(); } }
  else { was = best[key()] || 0; rec = e.score > was; if (rec) { best[key()] = e.score; persist(); } }
  $('overT').textContent = draw2 ? 'ひきわけ' : O ? (win ? (foe === FOES.length ? '全員に勝利！' : `${FOES[foe - 1].name}に勝った！`) : `${FOES[foe - 1].name}に負けた`) : win ? (stage === STAGES ? '全ステージクリア！' : `ステージ ${stage} クリア！`) : st ? `ステージ ${stage} しっぱい` : why === 'time' ? 'タイムアップ' : 'ゲームオーバー';
  const common = [['最大連鎖', e.maxChain || 'なし'], ['最大同時消し', e.maxCombo || 'なし']];
  if (O) rows = [['タイム', mmss(e.clock)], ['最短の勝ち' + adj, rec ? '更新！' : was ? mmss(was) : 'なし'], ['送ったおじゃま', e.vs.sent + 'マス'], ['受けた分', O.vs.sent + 'マス'], ...common];
  else if (win) rows = [['タイム', sec(e.clock)], ['最短' + adj, rec && was ? '更新！' : sec(was || e.clock)], ['スコア', e.score], ...common];
  else if (st) rows = [[e.hpMax ? 'のこりパワー' : 'のこり', e.hpMax ? e.hp : e.left() + '枚'], ['タイム', sec(e.clock)], ...common];
  else rows = [['スコア', S.calm ? e.score : 0], ['最高記録' + adj, rec ? '更新！' : was], ...(e.rain ? [['こわしたおじゃま', e.broken + 'マス'], ['到達ウェーブ', e.rain.wave], ['タイム', mmss(e.clock)]] : []), ...common, ...(e.rain ? [] : [['消した枚数', e.cleared], ['到達レベル', e.lv]])];
  $('oList').innerHTML = rows.map(([a, b], i) => `<dt>${a}</dt><dd${i ? '' : ' class="s"'}>${b}</dd>`).join('');
  // 曲: 勝ち・負けの短い曲のあと、結果画面の静かな曲へ。新記録のときは、点が出そろってから祝う
  const party2 = rec && !O && !st, song = draw2 ? 'draw' : win ? ((O ? foe === FOES.length : stage === STAGES) ? 'final' : O ? 'win' : 'clear') : why === 'time' ? 'time' : 'lose', fell = !win && !draw2 && why !== 'time';
  snd.mood(false); if (fell) sfx('fall'); if (party2) snd.play('rest', { wait: 3.6 }); else snd.play(song, { then: 'rest', again: true, wait: fell ? .75 : .15 });
  const more = win && (O ? foe < FOES.length : stage < STAGES); $('nextO').hidden = !more; $('nextO').textContent = O ? 'つぎの相手' : 'つぎのステージ'; $('retryO').className = more ? 'big' : 'big y'; $('retryO').textContent = draw2 ? '再戦する' : 'もう一度';
  if (win) {
    if (!O) add({ k: 'banner', text: 'クリア！', col: '#ffe14a', life: 90 }); back.wave(FX + cell * 3, FY + cell * 6, 1.6);
    if (e.hpMax) { shake = 14; for (let i = 0; i < 5; i++) burst(H - 2.6 + Math.sin(i * 2.4), 2.5 + Math.cos(i * 2.4) * 1.1, 1 + i, 14); }
  } else if (why === 'time') back.wave(innerWidth / 2, innerHeight / 2, 1.4);
  else shake = 14;
  reveal = () => {
    reveal = null; if (state !== 'over' || E !== e) return;
    show('over'); $('over').classList.add('hush'); setTimeout(() => $('over').classList.remove('hush'), 600); if (S.calm) { if (party2) sfx('record'); return; } // なぞっていた指で押してしまわないように
    if (O) { if (win) party(); return; }
    if (st) { if (win && !(stage % 5)) party(); return; }
    const big = $('oList').querySelector('.s'), t0 = performance.now(), run = () => { const k = Math.min(1, (performance.now() - t0) / 700); big.textContent = Math.round(e.score * (1 - (1 - k) ** 3)); if (E !== e || state !== 'over') return; if (k < 1) { if (e.score) sfx('tally'); requestAnimationFrame(run); } else if (rec) { sfx('record'); party(); } }; run();
  };
  if (!O) setTimeout(reveal, 1300); // 対戦では、相手の盤面を見せ終わってから（cutStep）
}
function party() {
  for (let i = 0; i < 70; i++) add({ k: 'conf', x: Math.random() * over.width, y: -20 - Math.random() * 300, vx: Math.random() * 3 - 1.5, vy: 3 + Math.random() * 3, a: Math.random() * 6, col: PAL[1 + i % 5].glow, life: 260 });
}

/* ---- 演出 ----  位置は盤面の (段 r, 列 c)。せり上がりに合わせて一緒に動く */
const TIER = ['#4fe3ff', '#4fe3ff', '#4fe3ff', '#5dff7c', '#ffe14a', '#ff9a3c', '#ff6cf6', '#ffffff'];
const tier = n => TIER[Math.min(n, TIER.length - 1)];
const add = o => { o.t = 0; o.life = o.life || 40; if (fx.length < 360) fx.push(o); };
const sx = c => FX + (c + .5) * cell, sy = r => FY + (H - r - (E ? (UNITS - E.d) / UNITS : 0) + .5) * cell;
function burst(r, c, color, n) {
  const col = color ? PAL[color].glow : '#d4daf0';
  add({ k: 'ring', r, c, col, life: 26, size: 1.15 });
  if (S.calm) return;
  if (low) n >>= 1;
  for (let i = 0; i < n; i++) { const a = i / n * 6.28 + Math.random() * .6, v = .05 + Math.random() * .09; add({ k: 'shard', r, c, x: 0, y: 0, vx: Math.cos(a) * v, vy: Math.sin(a) * v - .05, a, va: Math.random() * .5 - .25, z: .1 + Math.random() * .14, col: i % 3 ? col : '#fff', life: 26 + Math.random() * 16 }); }
  add({ k: 'orb', r, c, col, life: 34, bend: Math.random() * 120 - 60 });
}
function handle() {
  for (const e of E.events) {
    if (e.type === 'row') { for (const p of fx) { if ('r' in p) p.r++; if ('r0' in p) p.r0++; if (p.cells) p.cells.forEach(q => q[0]++); } if (link) link.r++; }
    else if (e.type === 'swap') sfx('swap');
    else if (e.type === 'deny') { sfx('deny'); $('raise').animate([{ opacity: .4 }, { opacity: 1 }], 260); }
    else if (e.type === 'attack') { shoot(e, [OX + (e.c + .5) * G, OY + (H - e.r + .5) * G], foeAt, '#5ce6ff'); sfx('attack', weight(e)); }
    else if (e.type === 'thud') { // おじゃまの着地
      const n = e.w * e.h; shake = Math.max(shake, Math.min(14, 4 + n * .55)); sfx('thud', n, e.metal); back.wave(sx(e.c + (e.w - 1) / 2), sy(e.r), .6 + Math.min(.8, n * .05));
      if (!S.calm) for (let i = 0; i < e.w * 2; i++) { const d = i < e.w ? -1 : 1; add({ k: 'shard', r: e.r, c: e.c + (i % e.w), x: d * .3, y: .45, vx: d * (.02 + Math.random() * .05), vy: -.02 - Math.random() * .05, a: 0, va: .2, z: .1 + Math.random() * .1, col: '#c3cbe2', life: 20 + Math.random() * 10 }); }
    } else if (e.type === 'crumble') { sfx('crumble', e.idx, e.chain, e.metal); burst(e.r, e.c, e.color, 5); }
    else if (e.type === 'wave') { add({ k: 'banner', text: 'ウェーブ ' + e.n, sub: 'おじゃまが増えます', col: '#ff9a3c', life: 100 }); back.wave(innerWidth / 2, 0, 1.3); sfx('wave'); bump('lv'); }
    else if (e.type === 'line') { add({ k: 'banner', text: 'クリアライン！', sub: 'これより上を全部けそう', col: '#ffe14a', life: 110 }); sfx('line'); }
    else if (e.type === 'hit') { core.hit = 16; add({ k: 'dmg', n: e.dmg, life: 46, dx: Math.random() * 2 - 1 }); sfx('hit', e.dmg); if (e.dmg > 8) shake = Math.max(shake, 5); }
    else if (e.type === 'land') {
      sfx('land');
      if (!S.calm) for (const d of [-1, 1]) add({ k: 'shard', r: e.r, c: e.c, x: d * .35, y: .45, vx: d * .05, vy: -.03, a: 0, va: .2, z: .09, col: '#cfd8ff', life: 14 });
    } else if (e.type === 'raise') { if (E.raiseHeld) sfx('raise'); }
    else if (e.type === 'level') { add({ k: 'banner', text: 'レベル ' + e.lv, col: '#4fe3ff', life: 90 }); back.wave(innerWidth / 2, innerHeight, 1.2); sfx('level'); bump('lv'); }
    else if (e.type === 'pop') {
      sfx('pop', e.idx, e.chain);
      burst(e.r, e.c, e.color, 9); if (e.idx % 3 === 1) back.wave(sx(e.c), sy(e.r), .55 + Math.min(.6, e.chain * .12));
    } else if (e.type === 'match') {
      const mid = e.cells.reduce((a, q) => [a[0] + q[0] / e.size, a[1] + q[1] / e.size], [0, 0]);
      sfx('match', e.size, e.chain); if (e.rocks) sfx('crack'); if (E.at(e.r, e.c).color === BANG) sfx('bang'); if (e.chain) sfx('chain', e.chain); else if (e.size > 3) sfx('combo', e.size);
      add({ k: 'beam', cells: e.cells.map(q => q.slice()), col: e.chain ? tier(e.chain) : '#fff', life: 34 });
      if (e.chain) {
        if (link) add({ k: 'arc', r0: link.r, c0: link.c, r: mid[0], c: mid[1], col: tier(e.chain), life: 60 });
        add({ k: 'num', r: Math.max(...e.cells.map(q => q[0])), c: mid[1], n: e.chain, col: tier(e.chain), life: 78 });
        back.wave(sx(mid[1]), sy(mid[0]), .9 + e.chain * .15); if (e.chain > 2) shake = Math.min(14, 3 + e.chain * 2);
        if (mode !== 'stage' && !E.rain) bump('mc');
      } else if (!E.chain) chainFrom = E.score - (e.size > 3 ? COMBO[Math.min(e.size, 30)] : 0);
      if (e.size > 3) { add({ k: 'chip', r: Math.min(...e.cells.map(q => q[0])), c: mid[1], text: e.size + '個同時', life: 70 }); if (e.size > 5) shake = Math.max(shake, 6); }
      link = { r: mid[0], c: mid[1] };
    } else if (e.type === 'chainEnd') {
      if (e.chain > 2) { const w = ['いいね', 'すごい', 'おみごと', 'すばらしい', '神わざ'][Math.min(4, e.chain - 3)]; add({ k: 'banner', text: `${w}！ ${e.chain}連鎖`, sub: '+' + (E.score - chainFrom), col: tier(e.chain), life: 110 }); sfx('praise', e.chain); }
      link = null;
    } else if (e.type === 'timeup') { add({ k: 'banner', text: 'そこまで！', col: '#ff5a6e', life: 80 }); sfx('timeup'); }
    else if (e.type === 'over') finish(e.why);
  }
  E.events.length = 0;
}
const weight = e => e.list.reduce((a, o) => a + o.w * o.h, 0);
function shoot(e, from, to, col) { const n = weight(e); add({ k: 'shot', from, to, col, n, bend: Math.random() * 160 - 80, life: 44 }); }
function handleFoe() { // 相手側のできごと。音は攻撃と着地と声だけ
  for (const e of O.events) {
    if (e.type === 'attack') { foeT = 70; shoot(e, foeAt, [OX + W * G / 2, OY + G * .4], '#ff5a6e'); sfx('incoming', weight(e)); sfx('voice', foe, 0); if (e.list.some(o => o.h > 1)) { shake = Math.max(shake, 5); if (peak() < H - 3) add({ k: 'chip', r: H - 1, c: 2.5, text: `大きいのが来る！`, life: 70 }); } }
    else if (e.type === 'thud') { foeShake = 14; sfx('thud', e.w * e.h, e.metal, true); }
  }
  O.events.length = 0; if (foeT) foeT--; if (foeShake) foeShake--;
}
function foeBoard(g, gray, hop) { // 相手の盤面（1マス=12ドット）。gray: その段が灰色か / hop: 列ごとの浮き
  const s = 12, rise = (UNITS - O.d) / UNITS;
  for (let r = 0; r <= H; r++) for (const p of O.rows[r]) {
    if (!p.color || p.gid || p.state === 'popped') continue;
    const m = gray(r) ? 'gray' : !r ? 'dim' : p.state === 'match' ? (Math.floor(p.t / 4) % 2 ? 'flash' : '') : p.state === 'popping' ? 'lit' : '';
    g.drawImage(mini(p.color, m), Math.round((p.c + p.ox) * s), Math.round((H - p.r - rise - p.oy) * s) - (r ? hop(p.c) : 0));
  }
  for (const b of O.blocks) g.drawImage(slab(b.w, b.h, b.metal, gray(b.r) ? 'gray' : b.state === 'match' ? (b.t % 8 < 4 ? 'flash' : 'lit') : ''), b.c * s, Math.round((H - b.r - b.h + 1 - rise - b.oy) * s) - hop(b.c), b.w * s, b.h * s);
}
/* 対戦の決着: 相手の盤面を中央に大きく見せる。勝ちなら上から崩れ、負けなら勝ちほこる */
const CUT = { zoom: 24, in: 46, act: 66, skip: 75, end: 204 }, cutCv = Object.assign(document.createElement('canvas'), { width: W * 12, height: H * 12 });
let reveal = null; // 結果の札を出す処理。出し終えたら null
function cutStep() { // 音の合図
  if (overT === CUT.zoom) sfx('zoom'); if (overT === CUT.act) { if (E.over !== 'top' && E.over !== 'raise') sfx('smash'); if (E.over !== 'draw') sfx('voice', foe, E.over === 'clear' ? 2 : 0); }
  if (overT >= CUT.end && reveal) reveal();
}
function drawCut(g) {
  const t = overT - CUT.zoom; if (t < 0) return;
  const e = S.calm ? 1 : ease(t / (CUT.in - CUT.zoom)), a = overT - CUT.act, won = E.over === 'clear', draw2 = E.over === 'draw', lost = !won && !draw2, s = 12, F = FACE[foe].many ? PAL[1 + Math.floor(frame / 10) % 5] : FACE[foe].p, cx = over.width / 2, cy = OY + G * 6.9;
  const w0 = $('foe').clientWidth * G / cell, w = q2(w0 + (W * s * 3 - w0) * e), h = w * 2, jolt = !lost && a >= 0 && a < 26 && !S.calm ? q2(Math.sin(a * 2.3) * (26 - a) * .5) : 0;
  const x = q2(foeAt[0] + (cx - foeAt[0]) * e - w / 2) + jolt, y = q2(foeAt[1] + (cy - foeAt[1]) * e - h / 2);
  g.globalAlpha = 1; g.fillStyle = `rgba(4,5,14,${step4(e) * .78})`; g.fillRect(0, 0, over.width, over.height);
  if (lost && e >= 1) { // 勝ちほこる光
    const n = 10, turn = S.calm ? 0 : Math.floor(frame / 4) * .035; g.fillStyle = F.a; g.globalAlpha = .3;
    for (let i = 0; i < n; i++) { const b = turn + i / n * Math.PI * 2, R = 620; poly(g, [[cx, cy], [cx + Math.cos(b) * R, cy + Math.sin(b) * R], [cx + Math.cos(b + .3) * R, cy + Math.sin(b + .3) * R]]); } g.globalAlpha = 1;
  }
  const c = cutCv.getContext('2d'), hop = i => (lost && a > 0 && !S.calm ? Math.max(0, Math.round(Math.sin((a - i * 5) * .17) * 4)) : 0); c.fillStyle = '#05060f'; c.fillRect(0, 0, W * s, H * s); foeBoard(c, r => !lost && a > (H - r) * 5, hop);
  const edge = lost ? (S.calm || frame % 16 < 8 ? '#ffe14a' : '#fff6b0') : a > 0 ? '#5b6478' : '#ff4a66';
  for (const [col, z] of [['#05060f', 12], [edge, 8], ['#05060f', 3]]) { g.fillStyle = col; g.fillRect(x - z, y - z, w + z * 2, h + z * 2); }
  g.drawImage(cutCv, x, y, w, h);
  if (!lost && a >= 0 && a < 6 && !S.calm) { g.fillStyle = '#fff'; g.globalAlpha = 1 - Math.floor(a / 2) * .3; g.fillRect(x, y, w, h); g.globalAlpha = 1; }
  if (!lost && a > 0 && !S.calm) for (let i = 0; i < 26; i++) { // 飛び散るかけら
    const u = a - (i % 9) * 6; if (u < 0 || u > 60) continue; const d = i % 2 ? 1 : -1, z = 8 + i % 3 * 4; g.globalAlpha = step4(1.2 - u / 60); g.fillStyle = PAL[1 + i % 5].glow;
    box(g, x + w / 2 + d * (w / 2 + u * (1.2 + i % 5 * .5)), y + (i % 9) * h / 12 + u * u * .07 - u * (1 + i % 4 * .4), z, z);
  }
  g.globalAlpha = 1; if (e < 1) return;
  const bob = S.calm ? 0 : lost ? q2(Math.abs(Math.sin(a * .13)) * 16) : a > 0 && a < 20 ? q2(Math.sin(a * 1.6) * 4) : 0, fy = y - 84 - (lost && a > 0 ? bob : 0); // 顔は盤面の上にのせる
  g.drawImage(face(foe, a < 0 ? (lost ? 1 : 2) : lost ? 4 : 3), q2(cx - 48) + (lost ? 0 : bob), fy, 96, 96);
  if (a > 4) {
    const k = S.calm ? 1 : ease((a - 4) / 14), bw = q2((w + 72) * k), by = q2(y + h * .56), col = won ? '#ffe14a' : lost ? '#7fa8ff' : '#cfd8ff'; g.fillStyle = 'rgba(5,6,16,.92)'; g.fillRect(cx - bw / 2, by - 50, bw, 100); g.fillStyle = col; g.fillRect(cx - bw / 2, by - 50, bw, 4); g.fillRect(cx - bw / 2, by + 46, bw, 4);
    if (k > .6) { write(g, won ? 'かち！' : lost ? 'まけ…' : 'ひきわけ', cx, by - 12, { mul: 2, fill: col }); write(g, won ? `${FOES[foe - 1].name}をたおした` : lost ? `${FOES[foe - 1].name}のかち` : `${FOES[foe - 1].name}と同時`, cx, by + 28, {}); }
  }
  if (overT > CUT.skip && (S.calm || frame % 60 < 42)) write(g, 'タップでつぎへ', cx, y + h + 26, { fill: '#9fb0cc' });
}
function drawFoe() { // 横に出る相手の盤面
  const g = mg, s = 12, dead = !!O.over && !(reveal && overT < CUT.act), out = O.topped(); g.imageSmoothingEnabled = false; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#05060f'; g.fillRect(0, 0, W * s, H * s);
  if (out && !dead && frame % 30 < 15) { g.fillStyle = '#4a0a18'; g.fillRect(0, 0, W * s, s * 3); }
  if (foeShake && !S.calm) g.translate(0, Math.round(Math.sin(foeShake * 2) * foeShake * .2));
  foeBoard(g, () => dead, () => 0);
  g.setTransform(1, 0, 0, 1, 0, 0); if (O.queue.length && !dead) write(g, '+' + O.queue.length, 52, 13, { fill: '#5ce6ff' }); // 相手に控えているおじゃま
  if (O.chain > 1 && !dead) write(g, O.chain, 36, 40, { big: 1, col: tier(O.chain), fill: '#0b0d1c' });
  const mood = dead ? 3 : E.over && E.over !== 'clear' ? 1 : foeT ? 1 : out || O.rows[H - 1].some(p => p.color) ? 2 : 0; if (shown.mood !== mood) { if (mood === 2 && !shown.mood && frame - (shown.cry || -999) > 240) { shown.cry = frame; sfx('voice', foe, 1); } shown.mood = mood; pg.clearRect(0, 0, 24, 24); pg.drawImage(face(foe, mood), 0, 0); }
  const k = out && !dead ? 'danger' : ''; if ($('foe').className !== k) $('foe').className = k;
}
function bump(id) { if (!S.calm) $(id).animate([{ transform: 'scale(1.7)' }, { transform: 'scale(1)' }], { duration: 320, easing: 'cubic-bezier(.2,.8,.3,1)' }); }
function step() {
  frame++; intro++;
  if (state === 'ready') {
    if (ready % 45 === 0) sfx('count');
    if (--ready <= 0) { state = 'play'; sfx('go'); if (snd.held && snd.want) snd.hold(false); else snd.play(...[tune()].map(([id, o]) => [id, { ...o, again: true }])[0]); add({ k: 'banner', text: 'スタート！', col: '#ffe14a', life: 50 }); back.wave(FX + cell * 3, FY + cell * 5, 1.1); }
    if (E.hpMax) core.spin += .01;
  } else if (state === 'play') {
    E.tick(); if (E.hpMax) { core.spin += .01 + (1 - E.hp / E.hpMax) * .02; if (core.hit) core.hit--; if (core.lag > E.hp) core.lag = Math.max(E.hp, core.lag - E.hpMax * .006); }
    if (O) {
      com.step(); O.tick(); trade(E, O); handleFoe();
      if (O.over && E.over) { E.over = 'draw'; for (const e of E.events) if (e.type === 'over') e.why = 'draw'; } else if (O.over) E.finish('clear'); // 同じ瞬間なら引き分け
    }
    handle();
    if (frame % 300 === 0) keep();
    if (frame % 6 === 0 && state === 'play') mood();
    const left = E.limit - E.clock;
    if (E.limit && left > 0 && left <= 600 && left % 60 === 0) { add({ k: 'count', n: left / 60, life: 50 }); sfx('last', left / 60); }
    if (E.queue.some(q => q.wait === 100)) sfx('warn');
    if (E.topped() && frame % 40 === 0) sfx('alarm');
  } else if (state === 'over') { overT++; if (O && reveal) cutStep(); }
  if (shake > 0) shake = S.calm ? 0 : Math.max(0, shake - .6);
  let done = false;
  for (const p of fx) {
    if (++p.t >= p.life) done = true;
    if (p.k === 'shard') { p.x += p.vx; p.y += p.vy; p.vy += .006; p.a += p.va; }
    else if (p.k === 'conf') { p.x += p.vx + Math.sin(p.t * .08 + p.a); p.y += p.vy; }
  }
  if (done) fx = fx.filter(p => p.t < p.life);
  if (E && rolled !== total()) rolled += Math.sign(total() - rolled) * Math.ceil(Math.abs(total() - rolled) / 7);
}

/* ---- 描画 ---- */
const ease = k => 1 - (1 - clamp(k, 0, 1)) ** 3;
const step4 = a => Math.ceil(clamp(a, 0, 1) * 4) / 4;         // 薄れ方も4段階にして、なめらかにしすぎない
const zoom = (t, n) => (S.calm ? 0 : Math.max(0, n - Math.floor(t / 3))); // 出た瞬間だけ1まわりずつ大きい
function draw() {
  const g = ctx, s = G; g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = false; g.clearRect(0, 0, W * s, H * s);
  g.fillStyle = 'rgba(5,6,16,.56)'; g.fillRect(0, 0, W * s, H * s);
  g.fillStyle = 'rgba(160,200,255,.1)'; for (let c = 1; c < W; c++) for (let y = 0; y < H * s; y += 12) g.fillRect(c * s - 2, y, 2, 6);
  if (!E) { drawFx(); return; }
  if (shake) g.translate(q2(Math.sin(frame * 2.1) * shake * .3), q2(Math.cos(frame * 2.7) * shake * .3));
  const rise = (UNITS - E.d) / UNITS, Y = r => (H - r - rise) * s, won = state === 'over' && E.over === 'clear', lose = state === 'over' && E.over !== 'time' && !won, mark = E.lined() ? E.line : null;
  if (E.hpMax && state !== 'ready') drawCore(g, s);
  const few = mark !== null && mark >= 0 && state === 'play' && E.left() <= 6;
  const tall = []; for (let c = 0; c < W; c++) { let r = H; while (r && (!E.rows[r][c].color || (E.rows[r][c].gid && E.rows[r][c].state === 'fall'))) r--; tall[c] = r; }
  const danger = !lose && E.topped();
  for (let c = 0; c < W; c++) if (tall[c] >= H - 1 && !lose) { // 詰まりそうな列は上から赤く
    const a = (tall[c] === H ? .6 : .28) * (S.calm ? .8 : .7 + .3 * Math.sin(frame * .13));
    for (let i = 0; i < 5; i++) { g.fillStyle = `rgba(255,40,70,${(a * (1 - i / 5)).toFixed(2)})`; g.fillRect(c * s, i * s, s, s); }
  }
  for (let r = 0; r <= H; r++) for (const p of E.rows[r]) {
    if (!p.color || p.gid || p.state === 'popped') continue;
    let m = '', x = (p.c + p.ox) * s, y = Y(p.r) - p.oy * s, kx = 1, ky = 1;
    if (r === 0) m = 'dim';
    else if (p.state === 'match') m = p.t > E.cfg.face ? (Math.floor(p.t / 4) % 2 ? 'flash' : '') : 'lit';
    else if (p.state === 'popping') { m = 'lit'; if (p.t < 6) kx = ky = 1 + (6 - p.t) * .035; }
    else if (p.state === 'land') { const k = Math.sin(p.t / 12 * Math.PI) * .13; ky = 1 - k; kx = 1 + k * .4; }
    if (intro < 70) y -= (1 - ease((intro - r * 2 - (p.c * 5 % 6) * 2.5) / 26)) * (H + 1) * s;
    if (!S.calm && r && p.state === 'normal' && tall[p.c] >= H - 1 && !lose) y -= Math.abs(Math.sin(frame * .16)) * s * .07;
    if (lose) { const k = overT - (H - r) * 4; if (k > 0) { m = 'gray'; if (k < 8) y += Math.sin(k) * s * .08; } }
    if (won && r && !m && !S.calm) { const k = overT - r * 4 - p.c * 2; if (k > 0 && k < 14) m = 'lit'; }
    const im = sprites[p.color + m]; x = q2(x); y = q2(y);
    if (!S.calm && p.state === 'swap' && Math.abs(p.ox) > .1) { g.globalAlpha = .3; g.drawImage(im, q2(x + p.ox * s * .45), y, s, s); g.globalAlpha = 1; }
    if (!S.calm && p.state === 'fall') { g.fillStyle = PAL[p.color].glow; for (let i = 0; i < 5; i++) { g.globalAlpha = .5 - i * .1; g.fillRect(x + 6 + i * 4, y - 12 * (i + 1), s - 14 - i * 8, 12); } g.globalAlpha = 1; }
    const w = q2(s * kx), h = q2(s * ky); g.drawImage(im, q2(x + (s - w) / 2), y + (p.state === 'land' ? s - h : q2((s - h) / 2)), w, h);
    if (p.chaining && (p.state === 'hover' || p.state === 'fall')) { g.fillStyle = '#fff'; frameBox(g, x, y, s - 2, 4); }
    if (few && r > mark && !m && (S.calm || frame % 40 < 28)) { g.fillStyle = '#ffe14a'; frameBox(g, x, y, s - 2, 4); }
    if (!S.calm && r && !m) { // ときどき山全体をななめに光が走る
      const k = (frame * .16 - p.c - (H - r) * .7 + 4000) % 64; if (k < 2.4) { const o = q2(k / 2.4 * 84 - 42); g.fillStyle = 'rgba(255,255,255,.55)'; for (let i = 0; i < s - 2; i += 2) { const a = Math.max(0, o + s - i - 14), b = Math.min(s - 2, o + s - i - 2); if (b > a) g.fillRect(x + a, y + i, b - a, 2); } }
    }
  }
  for (const b of E.blocks) drawRock(g, s, b, Y, lose);
  if (E.queue[0] && state === 'play' && (O || E.queue[0].wait <= 100)) drawWarn(g, s, E.queue[0]);
  if (mark !== null && mark >= 0 && mark < H) { // クリアライン
    const y = q2(Y(mark)); g.fillStyle = '#05060f'; g.fillRect(0, y - 6, W * s, 12); g.fillStyle = '#ffe14a'; g.fillRect(0, y - 4, W * s, 8); g.fillStyle = '#b5850a'; g.fillRect(0, y + 2, W * s, 2);
    g.fillStyle = '#fff'; const o = S.calm ? 0 : q2(frame * .75) % 24; for (let x = o - 24; x < W * s; x += 24) g.fillRect(x, y - 4, 10, 6);
    for (let i = 0; i < 7; i++) for (const [c, z] of [['#05060f', 2], ['#ffe14a', 0]]) { g.fillStyle = c; const h = 12 - i * 2 + z; if (h > 0) { g.fillRect(i * 2, y - h, 2, h * 2); g.fillRect(W * s - i * 2 - 2, y - h, 2, h * 2); } }
  }
  if (E.hpMax) { // パワーの残り。減った分は白く残ってから縮む
    const w = W * s - 16, a = q2(w * core.lag / E.hpMax), b = q2(w * E.hp / E.hpMax), low3 = E.hp / E.hpMax <= .3; g.fillStyle = '#05060f'; g.fillRect(6, 4, w + 4, 20);
    g.fillStyle = '#39435a'; g.fillRect(8, 6, w, 16); g.fillStyle = '#fff'; g.fillRect(8, 6, a, 16); g.fillStyle = low3 ? '#ff5a4a' : '#ff6cf6'; g.fillRect(8, 6, b, 16);
    g.fillStyle = low3 ? '#ffc0a8' : '#ffd0fc'; g.fillRect(8, 6, b, 4); g.fillStyle = low3 ? '#a01c10' : '#9a1ca2'; g.fillRect(8, 18, b, 4); g.fillStyle = '#05060f'; for (let x = 34; x < w; x += 28) g.fillRect(x, 6, 2, 16);
  }
  if (E.stop > 0 && state === 'play') { const w = q2(W * s * E.stop / E.stopMax); g.fillStyle = '#4fe3ff'; g.fillRect(q2((W * s - w) / 2), H * s - 6, w, 6); } // ストップ中: 底に光の線
  if (state === 'ready') {
    g.fillStyle = 'rgba(4,5,14,.42)'; g.fillRect(-9, -9, W * s + 18, H * s + 18);
    const n = Math.ceil(ready / 45), k = (45 - (ready - 1) % 45) / 45, x = W * s / 2, y = q2(H * s * .34), col = tier(6 - n);
    for (let i = 0; i < 40; i++) { const a = -Math.PI / 2 + i / 40 * Math.PI * 2; g.fillStyle = i / 40 < 1 - k ? col : '#3a4056'; box(g, x + Math.cos(a) * s * 1.65 - 4, y + Math.sin(a) * s * 1.65 - 4, 8, 8); }
    write(g, n, x, y, { big: 5 + zoom((45 - ready % 45) % 45, 2), col, fill: '#fff' });
    if (mode === 'stage' || E.rain || O) {
      if (O) g.drawImage(face(foe, 1), x - 36, 4, 72, 72);
      write(g, O ? 'VS ' + FOES[foe - 1].name : E.rain ? 'おじゃまチャレンジ' : `ステージ ${stage}`, x, q2(s * (O ? 1.9 : 1.3)), { fill: '#ffe14a', col: '#8a5a00' });
      const y2 = q2(y + s * 2.3); g.fillStyle = 'rgba(5,6,16,.88)'; g.fillRect(0, y2 - 22, W * s, 44); g.fillStyle = '#ffe14a'; g.fillRect(0, y2 - 22, W * s, 4); g.fillRect(0, y2 + 18, W * s, 4);
      write(g, O ? '連鎖でおじゃまを送ろう' : E.rain ? 'となりで消すとこわれる' : E.hpMax ? 'コアのパワーを0にしよう' : 'ラインより上を全部けそう', x, y2, {});
    }
  }
  const k = danger ? 'danger' : E.stop > 0 ? 'stop' : ''; if (field.className !== k) field.className = k;
  hud(); if (O && (frame % 2 || state !== 'play')) drawFoe(); drawFx();
}
function frameBox(g, x, y, z, t) { g.fillRect(x, y, z, t); g.fillRect(x, y + z - t, z, t); g.fillRect(x, y + t, t, z - t * 2); g.fillRect(x + z - t, y + t, t, z - t * 2); }
function drawRock(g, s, b, Y, lose) {
  const x = b.c * s, y = q2(Y(b.r + b.h - 1) - b.oy * s); if (y + b.h * s < 0) return;
  if (b.state !== 'match') {
    if (!S.calm && b.state === 'fall') { g.fillStyle = '#c3cbe2'; for (let i = 0; i < 5; i++) { g.globalAlpha = .4 - i * .08; g.fillRect(x + 8 + i * 6, y - 14 * (i + 1), b.w * s - 18 - i * 12, 14); } g.globalAlpha = 1; }
    g.drawImage(slab(b.w, b.h, b.metal, lose && overT > (H - b.r) * 4 ? 'gray' : ''), x, y, b.w * s, b.h * s); return;
  }
  const lit = b.end - b.t >= E.cfg.flash; g.drawImage(slab(b.w, b.h, b.metal, lit ? 'lit' : Math.floor(b.t / 4) % 2 ? 'flash' : ''), x, y, b.w * s, b.h * s);
  if (lit) for (const p of E.cells(b)) if (b.t <= p.pt) { // 崩れたマス。下の段は新しいパネル、上の段は残る石板
    const px = p.c * s, py = y + (b.h - 1 - p.gy) * s;
    if (!p.gy) g.drawImage(sprites[p.next + (p.pt - b.t < 5 ? 'lit' : '')], px, py, s, s); else g.drawImage(slab(b.w, b.h - 1, b.metal), p.gx * 24, (b.h - 1 - p.gy) * 24, 24, 24, px, py, s, s);
  }
}
const peak = () => { for (let r = H; r; r--) if (E.rows[r].some(p => p.color && !(p.gid && p.state === 'fall'))) return r; return 0; };
function drawWarn(g, s, q) { // つぎに落ちる場所と高さの予告
  if (peak() >= H - 2) { // 山が高いときは盤面を隠さないよう、細い帯と、段数ぶんの切れ目だけ
    const x = q.c * s, w = q.w * s - 2, n = Math.min(q.h, 12); g.fillStyle = '#05060f'; g.fillRect(x, 0, w, 10); g.fillStyle = S.calm || q.wait > 100 || frame % 20 < 10 ? (q.metal ? '#ffc83a' : '#ff9a3c') : '#8a4a18'; g.fillRect(x, 0, w, 8);
    g.fillStyle = '#05060f'; for (let i = 0; i < n; i++) g.fillRect(q2(x + w / 2 - n * 5) + i * 10 + 2, 2, 6, 4); return;
  }
  const x = q.c * s, w = q.w * s - 2, late = q.wait <= 0, on = S.calm || q.wait > 100 || Math.floor(frame / (late ? 14 : q.wait < 45 ? 5 : 10)) % 2 === 0, h = Math.min(q.h, 12) * 8 + 4;
  g.fillStyle = '#05060f'; g.fillRect(x, 0, w, h + 2); g.fillStyle = on ? (q.metal ? '#ffc83a' : '#ff9a3c') : '#8a4a18';
  const rows = Math.min(q.h, 12); for (let i = 0; i < rows; i++) g.fillRect(x + 2, 2 + i * 8, w - 4, 6);
  if (E.queue.length > 1) write(g, '+' + (E.queue.length - 1), W * s - 24, h + 34, { fill: '#ff9a3c' });
  for (let c = 0; c < q.w; c++) for (const [z, col] of [[2, '#05060f'], [0, g.fillStyle]]) { const f = g.fillStyle; g.fillStyle = col; for (let i = 0; i < 8 + z; i++) g.fillRect(x + c * s + 23 - (8 + z - i) * 2, h + 4 + i * 2 - (z ? 2 : 0), (8 + z - i) * 4, 2); g.fillStyle = z ? f : col; }
}
// 特別な面の相手: 8枚の羽根に守られたコア。パワーが減ると羽根が外れていく
function drawCore(g, s) {
  if (E.over === 'clear') return;
  const k = E.hp / E.hpMax, x = W * s / 2 + (core.hit && !S.calm ? q2(Math.sin(core.hit * 2) * 6) : 0), y = q2(s * 2.65), spin = S.calm ? .2 : Math.round(core.spin * 36) / 36, hit = core.hit > 8, on = Math.ceil(k * 8);
  const turn = (pts, a, z = 1) => pts.map(([u, v]) => [x + (u * Math.cos(a) - v * Math.sin(a)) * s * z, y + (u * Math.sin(a) + v * Math.cos(a)) * s * z]);
  for (let i = 0; i < 8; i++) {
    const p = PAL[[5, 4, 1, 2][i % 4]], a = spin + i * Math.PI / 4, wing = [[-.5, -1.16], [.5, -1.16], [.34, -1.74], [-.34, -1.74]], out = turn(wing, a);
    if (i >= on) { g.fillStyle = 'rgba(200,210,240,.28)'; out.forEach((q, j) => { const r = out[(j + 1) % 4]; line(g, ...q, ...r, 2); }); continue; }
    g.fillStyle = p.c; poly(g, turn([[-.58, -1.1], [.58, -1.1], [.4, -1.82], [-.4, -1.82]], a)); g.fillStyle = hit ? '#fff' : p.hi; poly(g, out);
    if (!hit) { const inn = turn([[-.38, -1.22], [.38, -1.22], [.26, -1.66], [-.26, -1.66]], a); g.fillStyle = p.b; poly(g, inn); g.fillStyle = p.a; poly(g, inn, true); }
  }
  const hex = z => Array.from({ length: 6 }, (_, i) => { const a = -spin * 1.6 + i * Math.PI / 3; return [x + Math.cos(a) * s * z, y + Math.sin(a) * s * z]; }), C = k > .3 ? ['#5a0f68', '#9a1ca2', '#e44ee0', '#ffbcfb'] : ['#7a1208', '#c4301a', '#ff6a3c', '#ffc8a8'];
  g.fillStyle = '#05060f'; poly(g, hex(1.1)); g.fillStyle = '#fff'; poly(g, hex(1));
  if (!hit) { g.fillStyle = C[0]; poly(g, hex(.88)); g.fillStyle = C[1]; poly(g, hex(.88), true); poly(g, hex(.72)); g.fillStyle = C[2]; poly(g, hex(.6), true); poly(g, hex(.46)); g.fillStyle = C[3]; ring(g, x, y, s * .3, s); g.fillStyle = '#fff'; ring(g, x, y, s * .17, s); }
  g.fillStyle = '#1c0322'; const cracks = Math.floor((1 - k) * 7), at = (a, z) => [x + Math.cos(a) * s * z, y + Math.sin(a) * s * z]; // ひび
  for (let i = 0; i < cracks; i++) { const a = i * 2.4 - spin * 1.6; line(g, ...at(a, .82), ...at(a + .3, .55), 4); line(g, ...at(a + .3, .55), ...at(a - .1, .28), 2); }
}
let dirty = false;
function drawFx() {
  const g = fg, s = G, hold = E && state === 'play' && E.hold, rise = E ? (UNITS - E.d) / UNITS : 0;
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.imageSmoothingEnabled = false;
  if (dirty) g.clearRect(0, 0, over.width, over.height);
  const cut = O && state === 'over' && reveal; dirty = fx.length > 0 || !!hold || !!cut; if (!dirty) return;
  const X = c => OX + (c + .5) * s, Y = r => OY + (H - r - rise + .5) * s, L = OX, R = OX + W * s, MID = OX + W * s / 2;
  const aim = E && E.hpMax ? [MID, OY + s * 2.65] : goal, boxed = ['banner', 'dmg', 'num', 'chip', 'count'];
  for (const p of fx) {
    const k = p.t / p.life; if (boxed.includes(p.k)) continue;
    g.globalAlpha = 1; g.fillStyle = p.col;
    if (p.k === 'ring') {
      const x = X(p.c), y = Y(p.r), e = ease(k); g.globalAlpha = step4(1 - k) * .4; ring(g, x, y, s * (.45 + .2 * e), s);
      g.globalAlpha = step4(1 - k); ring(g, x, y, s * (.3 + p.size * e * .75), 2 + 7 * (1 - k)); g.fillStyle = '#fff'; ring(g, x, y, s * (.2 + p.size * e * .5), 3);
    } else if (p.k === 'shard') { // 回る代わりに、縦長と横長を行き来する
      const z = p.z * s * (1 - k * .5) + 1, f = Math.floor(Math.abs(p.a) * 2) % 3; g.globalAlpha = step4(1.1 - k * k); box(g, X(p.c) + p.x * s - z / 2, Y(p.r) + p.y * s - z / 2, f === 1 ? z * 1.6 : z, f === 2 ? z * 1.6 : z);
    } else if (p.k === 'orb') { // スコアへ飛んでいく光
      const e = k * k, x0 = X(p.c), y0 = Y(p.r), bend = p.bend * s / cell;
      for (let i = 3; i >= 0; i--) { const u = Math.max(0, e - i * .035), v = u * (1 - u) * 4, z = 12 - i * 2; g.globalAlpha = 1 - i * .25; g.fillStyle = i ? p.col : '#fff'; box(g, x0 + (aim[0] - x0) * u + bend * v - z / 2, y0 + (aim[1] - y0) * u - z / 2, z, z); }
    } else if (p.k === 'shot') { // 攻撃が相手の盤面へ飛ぶ
      const [x0, y0] = p.from, [x1, y1] = p.to, z0 = Math.min(26, 10 + p.n), end = Math.min(1, p.t / 32), at = u => { const v = u * (1 - u) * 4; return [x0 + (x1 - x0) * u, y0 + (y1 - y0) * u - v * 60 + p.bend * v * .4]; };
      if (end < 1) for (let i = 5; i >= 0; i--) { const u = Math.max(0, end * end - i * .04), z = Math.max(4, z0 - i * 3), [x, y] = at(u); g.globalAlpha = 1 - i * .16; g.fillStyle = i ? p.col : '#fff'; box(g, x - z / 2, y - z / 2, z, z); }
      else { const e = (p.t - 32) / 12; g.globalAlpha = step4(1 - e); ring(g, x1, y1, 14 + e * (30 + p.n * 2), 6); g.fillStyle = '#fff'; ring(g, x1, y1, 8 + e * 26, 4); }
    } else if (p.k === 'beam') { // そろったパネルを結ぶ線と、広がる照準
      g.globalAlpha = step4(1 - k); const has = new Set(p.cells.map(q => q[0] * 10 + q[1])), t = Math.max(2, 9 * (1 - k));
      for (const [r, c] of p.cells) { if (has.has(r * 10 + c + 1)) line(g, X(c), Y(r), X(c + 1), Y(r), t); if (has.has(r * 10 + 10 + c)) line(g, X(c), Y(r), X(c), Y(r + 1), t); }
      p.cells.forEach(([r, c], i) => { const z = q2(s * (.5 + .42 * (1 - ease((p.t - i) / 16)))); frameBox(g, q2(X(c)) - z, q2(Y(r)) - z, z * 2, 4); });
    } else if (p.k === 'arc') { // 前に消えた場所から次の場所へかかる弧
      const x0 = X(p.c0), y0 = Y(p.r0), x1 = X(p.c), y1 = Y(p.r), xm = (x0 + x1) / 2 + (Math.abs(x1 - x0) < s ? s * 1.6 : 0), ym = Math.min(y0, y1) - s * 2.2, e = ease(p.t / 22);
      g.globalAlpha = step4(p.t > 34 ? (60 - p.t) / 26 : 1); let a = x0, b = y0;
      for (let i = 1; i <= 24; i++) { const u = e * i / 24, v = 1 - u, c = v * v * x0 + 2 * v * u * xm + u * u * x1, d = v * v * y0 + 2 * v * u * ym + u * u * y1; line(g, a, b, c, d, 6); a = c; b = d; }
      for (const z of [.3, .5, .7]) { ring(g, x0, y0, s * z, 3); if (e > .95) ring(g, x1, y1, s * z * (1 + k * .5), 3); }
    } else if (p.k === 'conf') { const f = Math.abs(Math.sin(p.t * .13 + p.a)); g.globalAlpha = step4((p.life - p.t) / 40); box(g, p.x - 5, p.y - 4 * f, 10, 8 * f); }
  }
  g.globalAlpha = 1;
  if (hold) { // つかんでいるパネルの照準
    const p = E.hold.p, x = q2(X(p.c + p.ox)) - 1, y = q2(Y(p.r) - p.oy * s) - 1, z = 27 + (!S.calm && frame % 26 < 13 ? 2 : 0), a = 12;
    for (const [col, o, t] of [['#05060f', 2, 10], ['#fff', 0, 6]]) { g.fillStyle = col; for (const i of [-1, 1]) for (const j of [-1, 1]) { const ex = x + i * z, ey = y + j * z; g.fillRect(i < 0 ? ex - o : ex - a - o, j < 0 ? ey - o : ey - t + o, a + 2 * o, t); g.fillRect(i < 0 ? ex - o : ex - t + o, j < 0 ? ey - o : ey - a - o, t, a + 2 * o); } }
  }
  for (const p of fx) {
    const k = p.t / p.life; if (!boxed.includes(p.k)) continue;
    g.save(); g.globalAlpha = step4((p.life - p.t) / 14);
    if (p.k === 'num') { // 連鎖数: 端まで伸びる線の上に大きな数字
      const e = S.calm ? 1 : ease(p.t / 14), big = p.n > 4 ? 4 : 3, h = 18 * big, x = q2(clamp(X(p.c), L + s * 1.2, R - s * 2.2)), y = q2(Math.max(OY + s, Y(p.r) - s * 1.05 - k * s * .4)), dx = (1 - e) * s * 2.5, ly = y + h / 2 + 6, w = q2((R - x) * e);
      g.fillStyle = '#05060f'; g.fillRect(x, ly - 2, w, 10); g.fillStyle = p.col; g.fillRect(x, ly, w, 6);
      const z = write(g, p.n, x + dx, y, { big, col: p.col, fill: '#0b0d1c' }); write(g, '連鎖', x + dx + z / 2 + 26, y + h / 2 - 12, { fill: p.col });
    } else if (p.k === 'chip') {
      const im = plain(p.text), w = im.width + 14, h = 34, x = q2(clamp(X(p.c), L + w / 2 + 6, R - w / 2 - 6)), y = q2(Math.min(OY + H * s - 20, Y(p.r) + s * .75) - (S.calm ? 0 : 12 * (1 - ease(p.t / 10))));
      for (const [c, o] of [['#05060f', 2], ['#ffe14a', 0], ['#fff6b0', -1]]) { g.fillStyle = c; for (let i = -o; i < (o < 0 ? 4 : h + o); i += 2) { const lean = q2((h - i) / 4); g.fillRect(q2(x - w / 2) + lean - o * 1 - 2, q2(y - h / 2) + i, w + (o > 0 ? o * 2 : 0), 2); } }
      g.drawImage(im, Math.round(x - im.width / 2) + 2, Math.round(y - im.height / 2));
    } else if (p.k === 'dmg') write(g, '-' + p.n, aim[0] + p.dx * s, aim[1] - (S.calm ? 0 : ease(k) * s * .9), { big: p.n > 8 ? 3 : 2, col: '#e0301c', fill: '#fff' });
    else if (p.k === 'count') { g.globalAlpha = .75 * step4(1 - k); write(g, p.n, MID, OY + H * s * .3, { big: 6, col: '#ff5a6e', fill: '#fff' }); }
    else { // 帯
      const e = S.calm ? 1 : ease(p.t / 16), h = p.sub ? 72 : 50, y = q2(OY + s * 1.7), w = q2(W * s * e);
      g.beginPath(); g.rect(L, y - s, W * s, s * 2.4); g.clip();
      g.fillStyle = 'rgba(5,6,16,.86)'; g.fillRect(L, y - h / 2, w, h); g.fillStyle = p.col; g.fillRect(L, y - h / 2, w, 4); g.fillRect(R - w, y + h / 2 - 4, w, 4); g.globalAlpha *= .5; g.fillRect(L, y - h / 2 + 6, w, 2); g.fillRect(R - w, y + h / 2 - 8, w, 2); g.globalAlpha = step4((p.life - p.t) / 14);
      const x = MID + (1 - e) * W * s - (k > .85 && !S.calm ? (k - .85) * W * s * 3 : 0);
      write(g, p.text, x, y - (p.sub ? 13 : 0), {}); if (p.sub) write(g, p.sub, x, y + 15, { fill: p.col });
    }
    g.restore();
  }
  if (cut) drawCut(g);
}
const plains = {};
function plain(str) { // 黒縁なしの文字（明るい札の上に置く用）
  if (plains[str]) return plains[str];
  const a = ink(str, { fill: '#010203' }), c = document.createElement('canvas'); c.width = a.width; c.height = a.height; const g = c.getContext('2d'); g.drawImage(a, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height); for (let i = 0; i < d.data.length; i += 4) { if (d.data[i] === 1) { d.data[i] = 29; d.data[i + 1] = 21; d.data[i + 2] = 0; } else d.data[i + 3] = 0; }
  g.putImageData(d, 0, 0); return plains[str] = c;
}
function text(id, v) { if (shown[id] !== v) { shown[id] = v; $(id).textContent = v; } }
function hud() {
  text('score', rolled); if (O) text('sp', E.lv); const st = mode === 'stage'; text('lv', st ? stage : E.rain ? E.rain.wave : E.lv); text('mc', E.rain ? E.broken : !st ? E.maxChain : E.hpMax ? E.hp : E.left());
  text('timeL', E.limit ? '残り' : 'タイム'); text('time', mmss(E.limit ? E.limit - E.clock + 59 : E.clock));
  const k = (E.stop / E.stopMax).toFixed(2); if (shown.k !== k) { shown.k = k; $('stop').style.transform = `scaleX(${k})`; }
}

/* タイトル: 4枚のパネルが左右から寄ってくる */
let heroT = 0, letters = null;
const hg = $('hero').getContext('2d');
function hero() {
  const g = hg, s = 96, t = S.calm ? 200 : heroT; g.imageSmoothingEnabled = false; g.clearRect(0, 0, 456, 228);
  letters = letters || [...'いろよせ'].map((ch, i) => { const m = mask1(ch); return paint(48, [1, 2, 3, 5][i], '', { w: m.w, h: m.h, on: m.get }); });
  const x0 = i => 36 + i * s + (i < 2 ? -1 : 1) * (1 - ease((t - Math.abs(i - 1.5) * 9) / 34)) * 360, y0 = 114, hop = i => { const k = (t - 60 - i * 7) % 260; return k > 0 && k < 26 ? Math.sin(k / 26 * Math.PI) * 20 : 0; };
  const e = ease((t - 44) / 30), cx = 228, cy = y0 + 9;
  if (e > 0) {
    g.fillStyle = '#4fe3ff'; let a = 84, b = cy; for (let i = 1; i <= 36; i++) { const w = Math.PI * (1 + e * i / 36), c = cx + Math.cos(w) * 144, d = cy + Math.sin(w) * 102; line(g, a, b, c, d, 6); a = c; b = d; }
    for (const x of [84, 372]) for (const z of [15, 27, 39]) ring(g, x, cy, z * e, 3);
  }
  letters.forEach((im, i) => g.drawImage(im, q2(x0(i)), q2(y0 - hop(i)), s, s));
}

let last = 0, acc = 0, n = 0, slow = 0, pace = 1000 / 60, trial = null;
const applyCalm = () => $('app').classList.toggle('calm', S.calm || low);
function quality(on) { low = back.sparse = on; layout(); applyCalm(); }
function watch(dt) { // 重ければ軽くしてみる。それで速くならなければ端末側の上限（省電力の30fpsなど）なので元に戻す
  if (dt >= 100) return;
  if (trial && !trial.done) {
    if (++trial.n > 20) trial.sum += dt;
    if (trial.n === 110) { trial.done = true; if (trial.sum / 90 > trial.before * .85) quality(false); }
  } else if (!trial) {
    pace += (dt - pace) * .04; slow = clamp(slow + (dt > 21 ? 1 : -.5), 0, 90);
    if (slow >= 90) { trial = { n: 0, sum: 0, before: pace }; quality(true); }
  }
}
const STEP = 1000 / 60;
function loop(now) {
  requestAnimationFrame(loop);
  let dt = Math.min(100, now - last); last = now; n++;
  if (state === 'play') watch(dt);
  if (state === 'paused') { acc = 0; return; }
  if (Math.abs(dt - STEP) < 2) dt = STEP;           // 60Hz画面では1描画=1tickに揃える
  acc += dt;
  while (acc >= STEP - .01) { acc -= STEP; if (state === 'menu') heroT++; else step();
    if (!S.calm) back.step(state === 'play' && E.stop > 0 ? .25 : 1 + Math.min(2, E ? E.chain * .35 : 0), state === 'play' && E.topped()); }
  back.next = E ? Math.floor(((mode === 'stage' ? stage : E.rain ? E.rain.wave * 5 - 4 : O ? foe * 3 - 2 : E.lv) - 1) / 5) % THEMES.length : 0;
  if (S.calm && back.theme !== back.next) { back.theme = back.next; back.build(); back.draw(); }
  if (!S.calm && n % (low ? 3 : 2) === 0) back.draw();
  if (state === 'menu') { if (!$('menu').hidden && n % 2 && heroT !== shown.hero) { shown.hero = heroT; hero(); } } else if (E) draw();
}

/* ---- 入力 ---- */
let finger = null, thumb = null;
function pos(e) {
  const b = field.getBoundingClientRect(), rise = (UNITS - E.d) / UNITS;
  return { c: Math.floor((e.clientX - b.left) / b.width * W), y: H - (e.clientY - b.top) / b.height * H - rise };
}
function pick({ c, y }) { // y: 下からの高さ(段)。落下中は見えている位置で判定し、少し上を触っても拾う
  c = clamp(c, 0, W - 1);
  for (const slack of [0, .45]) for (let r = 1; r <= H; r++) {
    const p = E.at(r, c), bottom = r + p.oy - 1;
    if (p.color && y >= bottom - slack * .5 && y < bottom + 1 + slack && E.grab(r, c)) return true;
  }
  return false;
}
$('app').addEventListener('pointerdown', e => {
  if (e.target.closest('#side,#hud') && !(state === 'over' && O && reveal)) return;
  e.preventDefault();
  if (state === 'over' && O && reveal && overT > CUT.skip) return reveal();
  if (state !== 'play') return;
  const b = field.getBoundingClientRect(), m = cell * .6;   // 枠の少し外から始めたなぞりも受け付ける
  if (e.clientX < b.left - m || e.clientX > b.right + m || e.clientY < b.top || e.clientY > b.bottom + m * .5) return;
  const got = pick(pos(e)); if (got) sfx('grab');
  if (!got && finger !== null && E.hold) return;            // つかみ中に何もない所へ触れただけなら、今の指を優先
  finger = e.pointerId; try { field.setPointerCapture(finger); } catch { /* 古い端末 */ }
});
field.addEventListener('pointermove', e => { if (e.pointerId === finger && E) E.drag(pos(e).c); });
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) field.addEventListener(t, e => { if (e.pointerId === finger) { finger = null; if (E) E.release(); } });
const lift = on => { $('raise').classList.toggle('on', on); if (E) E.setRaise(on); };
$('raise').addEventListener('pointerdown', e => { e.preventDefault(); if (state !== 'play') return; thumb = e.pointerId; try { $('raise').setPointerCapture(thumb); } catch { /* 同上 */ } lift(true); });
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) $('raise').addEventListener(t, e => { if (e.pointerId === thumb) { thumb = null; lift(false); } });
function up() { finger = thumb = null; if (E) { E.release(); } lift(false); }
$('app').addEventListener('touchstart', e => { if (!e.target.closest('#pause')) e.preventDefault(); }, { passive: false });
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('keydown', e => {
  if (e.repeat) return;
  if (e.code === 'Space' && state === 'play') { e.preventDefault(); lift(true); }
  if (reveal && O && state === 'over' && overT > CUT.skip && (e.code === 'Space' || e.code === 'Enter')) { e.preventDefault(); return reveal(); }
  if (e.code === 'Escape' || e.code === 'KeyP') state === 'paused' ? resume() : pause();
});
addEventListener('keyup', e => { if (e.code === 'Space' && thumb === null) lift(false); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); keep(); } snd.sleep(document.hidden); });
addEventListener('pagehide', () => keep());

/* ---- 「戻る」操作 ----  端から横になぞると、端末の「戻る」になってアプリが閉じてしまう。
   タイトル以外では履歴を2枚重ねておき、戻るたびに1枚ずつ使って受け止める。
   ブラウザは、画面に触ったあとに足した履歴しか数えないので、触るたびに足りない分を足す */
const LAYERS = navigator.standalone ? 0 : 2; // iPhoneのホーム画面から開いたときは、もともと戻る操作がない
let hushed = false;                          // 自分で履歴を片づけている間
const depth = () => (history.state && history.state.iro) || 0;
function shed() { if (depth() && !hushed) { hushed = true; history.go(-depth()); } }
function brace() {
  if (hushed || !LAYERS) return;
  if (state === 'menu' && !$('menu').hidden) return shed();
  $('bye').hidden = true;
  for (let i = depth() + 1; i <= LAYERS; i++) history.pushState({ iro: i }, '');
}
for (const t of ['pointerup', 'click', 'keyup']) document.addEventListener(t, brace);
addEventListener('popstate', () => {
  if (hushed) { hushed = false; return; }
  if (state === 'play' || state === 'ready') pause();
  else if (state === 'paused') { $('bye').hidden = false; shed(); }       // 次の「戻る」で閉じる
  else if (state === 'over') { if (!reveal && overT > 60) leave(); }      // 決着の直後は、まだなぞっている途中かもしれない
  else if ($('menu').hidden) menu();
  if (state === 'menu' && !$('menu').hidden) shed();
});

/* ---- 画面のボタンと調整 ---- */
$('goEndless').onclick = () => start('endless'); $('goAttack').onclick = () => start('attack'); $('goStage').onclick = stages; $('goGarbage').onclick = () => start('garbage');
$('nextO').onclick = () => { if (mode === 'vs') { foe++; start('vs'); } else { stage++; start('stage'); } };
$('goVs').onclick = foes;
$('pause').onclick = pause; $('resume').onclick = resume;
// ボタンの音。始める・止めるは、それぞれの処理が鳴らす
document.addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.disabled || b.id === 'raise' || b.id === 'pause' || state === 'ready' || b.parentNode.id === 'tunes') return; sfx(b.dataset.t ? 'ask' : b.matches('.back,.quit') ? 'back' : 'tap'); });
document.addEventListener('change', e => { if (e.target.matches('input')) sfx('toggle'); });
// 音の入/切（一時停止画面）。切る前の音量を覚えておく
const switches = () => { for (const [id, k, name] of [['swB', 'bgm', '音楽'], ['swS', 'se', '効果音']]) { $(id).textContent = `${name} ${S[k] ? '入' : '切'}`; $(id).setAttribute('aria-pressed', !!S[k]); } };
for (const [id, k] of [['swB', 'bgm'], ['swS', 'se']]) $(id).onclick = () => { if (S[k]) { S[k + '0'] = S[k]; S[k] = 0; } else S[k] = S[k + '0'] || BASE[k]; persist(); snd.volume(S.bgm, S.se); snd.wake(); switches(); };
$('tunes').replaceChildren(...Object.entries(SONGS).filter(q => q[1].name).map(([id, q]) => { const b = document.createElement('button'); b.className = 'plain'; b.textContent = q.name; b.onclick = () => { snd.play(id, { again: true }); mark2(id); }; b.dataset.id = id; return b; }));
const mark2 = id => { for (const b of $('tunes').children) b.setAttribute('aria-pressed', b.dataset.id === id); };
$('retryO').onclick = () => start(mode);
// 遊びかけを消すボタンは2回押しで実行。少したつか、画面を開き直すと元に戻る
const arms = [['retryP', 'もう一度おすと最初から', () => start(mode)], ['quitP', 'もう一度おすとやめる', () => leave()]]; let armT = 0;
function disarm() { clearTimeout(armT); for (const [id] of arms) { const b = $(id); if (b.dataset.t) { b.textContent = b.dataset.t; delete b.dataset.t; } } }
for (const [id, ask, go] of arms) $(id).onclick = () => { const b = $(id), on = b.dataset.t; disarm(); if (on) return go(); b.dataset.t = b.textContent; b.textContent = ask; armT = setTimeout(disarm, 3000); };
$('goHow').onclick = () => show('how'); $('goSet').onclick = () => { mark2('title'); show('set'); };
$('quitO').onclick = leave;
document.querySelectorAll('.back').forEach(b => b.onclick = menu);
$('diff').onchange = e => { S.diff = +e.target.value; persist(); refreshMenu(); };
$('sliders').innerHTML = SLIDERS.map(([k, name, a, b, st, note]) =>
  `<div class="set"><b><label for="s-${k}">${name}</label></b><output id="o-${k}" for="s-${k}"></output><input type="range" id="s-${k}" min="${a}" max="${b}" step="${st}">${note && `<small>${note}</small>`}</div>`).join('');
const sync = () => {
  for (const [k] of SLIDERS) { $('s-' + k).value = S[k]; $('o-' + k).textContent = k === 'fallAdj' ? `${S[k] > 0 ? '+' : ''}${S[k]}（${NAMES[S.diff]}で${cfg().fall}）` : S[k]; }
  for (const k of ['burst', 'lefty', 'calm']) $(k).checked = S[k];
  for (const k of ['bgm', 'se']) { $(k).value = S[k]; $('o-' + k).textContent = S[k] || '切'; }
};
$('sliders').oninput = e => { S[e.target.id.slice(2)] = +e.target.value; persist(); sync(); };
for (const k of ['bgm', 'se']) $(k).oninput = e => { S[k] = +e.target.value; persist(); sync(); snd.volume(S.bgm, S.se); snd.wake(); if (k === 'se') sfx('pop', 1 + S.se, 0); };
for (const k of ['burst', 'lefty', 'calm']) $(k).onchange = e => { S[k] = e.target.checked; persist(); applyCalm(); };
$('reset').onclick = () => { const { diff } = S; Object.assign(S, BASE, { diff }); persist(); sync(); snd.volume(S.bgm, S.se); };
$('goSet').addEventListener('click', sync);
/* 記録の引き継ぎ。読むときは、決まった形の値だけを受け取る */
const say = t => { $('codeMsg').textContent = t; };
$('codeOut').onclick = async () => {
  const c = $('code'); c.value = 'IRO1.' + btoa(JSON.stringify({ set: S, best, cleared, beaten })); c.focus(); c.select();
  try { await navigator.clipboard.writeText(c.value); say('コピーしました。移す先で貼り付けてください。'); } catch { say('上のコードを長押しして、コピーしてください。'); }
};
$('codeIn').onclick = () => {
  let d; try { const m = /^IRO1\.([\w+/=]+)$/.exec($('code').value.replace(/\s/g, '')); d = JSON.parse(atob(m[1])); if (!d || typeof d !== 'object') throw 0; } catch { return say('コードを読めませんでした。全部コピーできているか確かめてください。'); }
  const num = v => Number.isInteger(v) && v > 0 && v < 1e9, each = (o, f) => { if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) f(k, v); }; let n = 0;
  each(d.best, (k, v) => { if (/^(endless|attack|garbage)[0-2]t?$/.test(k) && num(v) && !(best[k] >= v)) { best[k] = v; n++; } });
  for (const [mine, got, max] of [[cleared, d.cleared, STAGES], [beaten, d.beaten, FOES.length]]) each(got, (k, o) => { if (/^[0-2]t?$/.test(k)) each(o, (i, v) => { if (/^\d+$/.test(i) && +i >= 1 && +i <= max && num(v)) { const b = mine[k] || (mine[k] = {}); if (!(b[+i] <= v)) { b[+i] = v; n++; } } }); });
  each(d.set, (k, v) => { const r = SLIDERS.find(q => q[0] === k) || (k === 'bgm' || k === 'se' ? [0, 0, 0, 10] : k === 'diff' ? [0, 0, 0, 2] : null); if (r ? Number.isInteger(v) && v >= r[2] && v <= r[3] : typeof BASE[k] === 'boolean' && typeof v === 'boolean') S[k] = v; });
  persist(); sync(); applyCalm(); layout(); snd.volume(S.bgm, S.se); say(n ? `${n}件の記録を引き継ぎました。` : '新しい記録はありませんでした（設定は引き継ぎました）。');
};

/* ---- 起動 ---- */
if (document.fonts) { // 書体が届いたら、文字の絵を作り直す
  const fresh = () => { inkCache.clear(); letters = null; for (const k in plains) delete plains[k]; shown.hero = -1; hero(); };
  document.fonts.load('700 23px "M PLUS 1p"', 'いろよせステージクリアラインより上を全部けそう連鎖個同時！0123456789おじゃまチャレンジとなりで消すとこわれるウェーブ増えます' + FOES.map(f => f.name).join('') + 'で送ろうかち大きいのが来る全員に勝利VS+まけ…ひきわけをたおしたと同時タップでつぎへ').then(fresh, () => {}); document.fonts.addEventListener('loadingdone', fresh);
}
addEventListener('resize', layout);
const ro = new ResizeObserver(layout); ro.observe($('main'));
hero();
refreshMenu(); show('menu'); sync(); layout(); applyCalm(); snd.play('title');
const boot = d => { // ページが更新されても遊びかけの続きから
  if (!d || !d.game) d = kept();
  if (d && d.game && !d.game.over && Array.isArray(d.game.rows) && d.game.rows.length > H && (d.mode !== 'vs' || (d.other && Array.isArray(d.other.rows) && FOES[d.foe - 1]))) try {
    O = com = null; if (d.diff >= 0) S.diff = d.diff;
    if (d.mode === 'vs') { foe = d.foe; O = Engine.load(d.other); O.setRaise(false); com = new Com(O, FOES[foe - 1], PACE[S.diff], O.seed & 0xffff); }
    E = Engine.load(d.game); E.tails = []; E.quiet = E.quiet || 0; E.setRaise(false); mode = d.mode; tuned = !!d.tuned; if (d.stage >= 1) stage = d.stage; if (d.diff >= 0) S.diff = d.diff; core.lag = E.hp || 0; label(); intro = 99; rolled = total(); state = 'paused'; snd.stop(0); switches(); show('paused'); layout(); } catch { menu(); }
};
const hot = window.claude && window.claude.hot;
if (hot) { hot.snapshot(() => (E && !E.over ? snap() : {})); if (hot.ready) hot.ready(boot); else boot(hot.data); } else boot(null);
window.__iro = { get E() { return E; }, get O() { return O; }, get state() { return state; }, get stage() { return stage; }, get low() { return low; }, snd }; // 動作確認用
requestAnimationFrame(loop);
}

/* いろよせ — ドット絵の部品。パネルは24×24ドット、背景も同じ大きさのドットで描く
 * 描画の座標は「1マス=48」。絵や図形は2刻み（1ドット=2）、文字だけ1刻みの細かいドットを使う */
'use strict';
const PAL = [null,
  { hi: '#ffb08a', a: '#ff6a3c', b: '#d42c16', d: '#971508', c: '#4d0705', m: '#fff0dc', glow: '#ff6a3c' },
  { hi: '#fff6b0', a: '#f6d032', b: '#c4960e', d: '#876204', c: '#402e00', m: '#fffde8', glow: '#ffdc3c' },
  { hi: '#aaffac', a: '#3cd654', b: '#12942f', d: '#08631f', c: '#032c12', m: '#eaffe6', glow: '#4dff6e' },
  { hi: '#bcf8ff', a: '#34c8f0', b: '#0e7cbc', d: '#075285', c: '#03243e', m: '#ecfdff', glow: '#4fe3ff' },
  { hi: '#ffbcfb', a: '#e44ee0', b: '#9a1ca2', d: '#66106e', c: '#300538', m: '#ffecff', glow: '#ff6cf6' },
  { hi: '#ffffff', a: '#d3dbea', b: '#8b97b0', d: '#59637c', c: '#1c2231', m: '#e0281a', glow: '#ffffff' }, // びっくり玉
];
const GRAY = { hi: '#a4a8b2', a: '#747986', b: '#4c505c', d: '#343741', c: '#16181f', m: '#c4c8d2', glow: '#888' };
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (h, t, k) => { const a = rgb(h), b = rgb(t); return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
const DARK = PAL.map(p => p && Object.fromEntries(Object.entries(p).map(([k, v]) => [k, mix(v, '#05050f', .64)])));

// 模様（15×15）。色が見分けにくくても形で区別できる。(u,v) は中心からのドット数
const M = 15, MARKS = [null,
  (u, v) => { const r = Math.hypot(u, v); return r < 2.6 || (r > 4.7 && r < 7.6); },
  (u, v) => Math.abs(u) ** .72 + Math.abs(v) ** .72 < 4.35,
  (u, v) => Math.abs(u) > 1 && Math.abs(v) > 1,
  (u, v) => { const y = v > 0 ? v - 2 : v + 7, o = Math.floor((5 - y) * .8); return v !== 0 && Math.abs(v) > 1 && u + 7 >= o && u + 7 < o + 11; },
  (u, v) => Math.abs(u) > 1 && Math.abs(u) + Math.abs(v) < 8.5 && !(Math.abs(v) > 6),
  (u, v) => (v < 2 ? v > -8 && Math.abs(u) < (v < -2 ? 3 : 2) : v > 3 && v < 7 && Math.abs(u) < 2),
];
// 1枚を n×n ドットで描く。明るい所と暗い所の境は市松のディザでつなぐ
function paint(n, color, mode, mask) {
  const cv = document.createElement('canvas'); cv.width = cv.height = n;
  const g = cv.getContext('2d'), p = mode === 'gray' ? GRAY : mode === 'dim' ? DARK[color] : PAL[color], k = n > 30 ? 3 : 2, e = n - 1;
  const lit = mode === 'lit', flash = mode === 'flash', mx = (e - mask.w) >> 1, my = (e - mask.h) >> 1, hi2 = mix(p.hi, p.a, .55), lo2 = mix(p.d, p.b, .55);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const chk = (x + y) & 1, far = Math.max(x, y), near = Math.min(x, y); let c;
    if (far === e || Math.min(x, e - 1 - x) + Math.min(y, e - 1 - y) < k - 1) c = p.c;       // 右と下の輪郭、欠いた角
    else if (lit && (near < k || far >= e - k)) c = '#ffffff';
    else if (near < k) c = near < k - 1 ? p.hi : hi2;                                       // 縁は2段の明るさで丸みを出す
    else if (far >= e - k) c = far >= e - k + 1 ? p.d : lo2;
    else if (flash) c = y < n * .6 || chk ? '#ffffff' : p.hi;
    else if (lit) { const d = Math.hypot(x - e / 2, y - e / 2) / n; c = d < .24 ? '#ffffff' : d < .34 ? (chk ? '#ffffff' : p.hi) : d < .46 ? p.hi : chk ? p.hi : p.a; }
    else { const v = (y * 2 + x) / (n * 3); c = v < .3 ? p.a : v < .44 ? (chk ? p.a : p.b) : v < .74 ? p.b : chk ? p.b : p.d; }
    if (mask.on(x - mx, y - my)) c = flash ? p.b : lit ? p.b : p.m;
    else if (!flash && !lit && (mask.on(x - mx - 1, y - my - 1) || (k > 2 && mask.on(x - mx - 2, y - my - 2)))) c = p.c;                        // 模様の影
    g.fillStyle = c; g.fillRect(x, y, 1, 1);
  }
  if (!lit && !flash && mode !== 'dim' && mode !== 'gray') { g.fillStyle = '#fff'; g.fillRect(k + 1, k, 2 * k, 1); g.fillRect(k, k + 1, 1, k); g.fillRect(k + 1, k + 1, 1, 1); }
  return cv;
}
const makeTile = (color, mode) => paint(24, color, mode, { w: M, h: M, on: (x, y) => x >= 0 && y >= 0 && x < M && y < M && MARKS[color](x - 7, y - 7) });

/* おじゃま: w×h マスで1枚の石板。眠っていて、崩れるときに目をさます。鉄は警告色の帯つき */
const STONE = { hi: '#eef1ff', a: '#a4acc8', b: '#757e9c', d: '#4a5170', c: '#171a2a', eye: '#1b1e30' }, IRON = { hi: '#ffffff', a: '#8fb0bd', b: '#557683', d: '#2f4a56', c: '#0b1a20', eye: '#ffb52e' };
const slabs = {};
function slab(w, h, metal, mode = '') {
  const id = [w, h, metal ? 1 : 0, mode].join(); if (slabs[id]) return slabs[id];
  const cv = slabs[id] = document.createElement('canvas'), X = cv.width = w * 24, Y = cv.height = h * 24, g = cv.getContext('2d'), lit = mode === 'lit', flash = mode === 'flash', gray = mode === 'gray';
  const p = gray ? { ...GRAY, eye: '#16181f' } : metal ? IRON : STONE, ex = X - 1, ey = Y - 1, put = (c, x, y, a, b) => { g.fillStyle = c; g.fillRect(x, y, a, b); };
  for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) {
    const near = Math.min(x, y), far = Math.min(ex - 1 - x, ey - 1 - y), chk = (x + y) & 1, v = (y % 24) / 24, n = (Math.imul(x * 73 + y * 151 + (x * y) % 17, 2654435761) >>> 24) / 256; let c;
    if (far < 0 || Math.min(x, ex - 1 - x) + Math.min(y, ey - 1 - y) < 2) c = p.c;
    else if (near < 2) c = near ? (flash || lit ? '#ffffff' : p.a) : p.hi;
    else if (far < 2) c = far ? p.d : p.c;
    else if (flash) c = chk ? '#ffffff' : p.hi;
    else if (lit) c = v < .5 ? p.hi : chk ? p.hi : p.a;
    else if (y % 24 === 23) c = p.c; else if (y % 24 === 0) c = p.hi;                    // 段の境目。1段ずつ崩れることが見て分かるように
    else { c = v < .34 ? p.a : v < .5 ? (chk ? p.a : p.b) : v < .84 ? p.b : chk ? p.b : p.d; if (!metal && n < .03) c = v < .42 ? p.b : p.d; }
    g.fillStyle = c; g.fillRect(x, y, 1, 1);
  }
  if (metal && !flash) for (const x0 of w > 2 ? [5, X - 18] : []) for (let y = 4; y < Y - 5; y++) for (let x = 0; x < 12; x++) put(((x + y) >> 2) & 1 ? (gray ? '#747986' : '#ffc83a') : '#15181f', x0 + x, y, 1, 1);
  else if (!metal && !flash && !lit) for (let i = 0; i < w * h; i++) { // ひび
    let x = 6 + (i * 53 + w * 11) % (X - 14), y = 5 + (i * 37 + h * 7) % (Y - 14); if (Math.abs(x + 3 - X / 2) < 34 && Math.abs(y + 3 - Y / 2) < (h > 1 ? 24 : 13)) continue; if (i % 2) continue;
    for (let j = 0; j < 7; j++) { put(p.c, x, y, 1, 1); put(p.hi, x + 1, y + 1, 1, 1); x += (i + j) % 3 ? 1 : 0; y += (i * 3 + j) % 4 ? 1 : 0; }
  }
  // 顔。2段以上なら倍の大きさにして台座に載せ、段の溝と重ならないようにする
  const k = h > 1 && w > 2 ? 2 : 1, cx = (X >> 1) - 1, cy = (Y >> 1) - (h > 1 ? 0 : 1), up = flash || lit, dot = (c, x, y, a, b) => put(c, cx + x * k, cy + y * k, a * k, b * k), hw = w > 1 ? 13 : 8, e = w > 1 ? 8 : 4;
  put(p.c, cx - hw * k, cy - 8 * k, hw * 2 * k + k, 16 * k); put(up ? '#ffffff' : metal ? '#0f222a' : p.a, cx - hw * k + 1, cy - 8 * k + 1, hw * 2 * k + k - 2, 16 * k - 2);
  if (!metal && !up) { put(p.hi, cx - hw * k + 1, cy - 8 * k + 1, hw * 2 * k + k - 2, 1); put(p.b, cx - hw * k + 1, cy + 5 * k, hw * 2 * k + k - 2, 3 * k - 1); }
  for (const d of [-1, 1]) {
    const x = d * e;
    if (metal) dot(up ? '#ff4a30' : p.eye, x - 2, up ? -4 : -1, 5, up ? 6 : 2);
    else if (up) { dot('#1b1e30', x - 2, -5, 5, 8); dot('#ffffff', x - 1, -4, 2, 3); }
    else { dot(p.eye, x - 3, -1, 7, 2); dot(p.eye, x - 3, -2, 1, 1); dot(p.eye, x + 3, -2, 1, 1); }
  }
  if (metal) dot(up ? '#ff4a30' : '#557683', -2, 4, 5, 1); else if (up) dot('#1b1e30', -1, 2, 3, 4); else dot(p.eye, -1, 3, 3, 1);
  return cv;
}

/* 対戦相手の顔（24×24）。mood: 0 ふつう 1 攻撃 2 あせり 3 負け */
const FACE = [null,
  { p: PAL[3], in: (u, v) => (u / 9) ** 2 + ((v - 2) / 7.6) ** 2 < 1 || (v < -5 && v > -11 && Math.abs(u - (v + 5) * -.9) < 1.6 + (v + 11) * .1) },
  { p: PAL[4], in: (u, v) => (v > 1 ? u * u + (v - 1.5) ** 2 < 74 : Math.abs(u) < 8.6 * ((v + 11.5) / 12.5) ** 1.25) },
  { p: PAL[2], in: (u, v) => u * u + (v - 1.5) ** 2 < 72 || (Math.abs(u) - 7) ** 2 + (v + 6.5) ** 2 < 11 },
  { p: PAL[1], in: (u, v) => (v > 2 ? u * u + (v - 2) ** 2 < 70 : Math.abs(u - Math.sin(v * .7) * 1.6) < 8.4 * ((v + 12) / 14) ** .8 || Math.abs(Math.abs(u) - 7) < (v + 6) * .22) },
  { p: { hi: '#ffffff', a: '#b9f2ee', b: '#4fb3b8', d: '#24727c', c: '#0b2f38' }, in: (u, v) => u * u + (v - 3) ** 2 < 58 || (Math.abs(u) - 6) ** 2 + (v - 4) ** 2 < 28 || (Math.hypot(u - 1, v + 6) < 5 && Math.hypot(u - 2, v + 6.5) > 2) },
  { p: STONE, in: (u, v) => Math.abs(u) < 10 && v > -8 && v < 10 && Math.abs(u) + Math.abs(v - 1) < 17 },
  { p: PAL[5], in: (u, v) => (u / 9.4) ** 2 + ((v - 2.5) / 7.4) ** 2 < 1 || (v < 0 && v > -11 && Math.abs(Math.abs(u) - 6.5) < (v + 11) * .36) },
  { p: IRON, in: (u, v) => (Math.abs(u) < 9 && v > -7 && v < 10) || (Math.abs(u) < 1.2 && v > -10 && v < -5) || (Math.abs(u) < 2.6 && v < -8 && v > -12) || (Math.abs(u) < 11 && v > -1 && v < 5) },
  { p: { hi: '#ffe0a0', a: '#ff9a30', b: '#cf4a10', d: '#8a1e08', c: '#420a05' }, in: (u, v) => (Math.abs(u) < 9 && v > -5 && v < 10 && Math.abs(u) + Math.abs(v - 2.5) < 13) || (v < -2 && v > -12 && Math.abs(Math.abs(u) - 8 + (v + 12) * .15) < (v + 12.5) * .26) },
  { p: PAL[2], many: true, in: (u, v) => Math.abs(u) + Math.abs(v - 2) * .95 < 10.4 || (v < -5 && v > -12 && Math.abs(u) < 7 && v > -9 - (Math.abs(((u + 28) % 5) - 2.5) < 1.3 ? 3 : 0)) },
];
const faces = {};
function face(n, mood = 0, hide = false) {
  const id = [n, mood, hide].join(); if (faces[id]) return faces[id];
  const cv = faces[id] = document.createElement('canvas'); cv.width = cv.height = 24; const g = cv.getContext('2d'), F = FACE[n], on = (x, y) => F.in(x - 11.5, y - 12), put = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) {
    if (!on(x, y)) { if (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1)) put(hide ? '#2c3348' : F.p.c, x, y, 1, 1); continue; }
    const p = mood === 3 ? GRAY : F.many ? PAL[1 + Math.floor((x + y) / 7) % 5] : F.p, v = (y * 2 + x) / 72, chk = (x + y) & 1;
    put(hide ? '#141928' : !on(x, y - 1) || !on(x - 1, y) ? p.hi : !on(x, y + 1) || !on(x + 1, y) ? p.d : v < .36 ? p.a : v < .5 ? (chk ? p.a : p.b) : v < .74 ? p.b : chk ? p.b : p.d, x, y, 1, 1);
  }
  if (hide) return cv;
  const K = '#120c18', W2 = '#ffffff';
  for (const d of [-1, 1]) {
    const x = 11 + d * 4 + (d > 0 ? 1 : 0); // 目の中心の列
    if (mood === 3) for (let i = -2; i <= 2; i++) { put(K, x + i, 13 + i, 1, 1); put(K, x + i, 13 - i, 1, 1); }
    else if (mood === 4) for (let i = -2; i <= 2; i++) put(K, x + i, 11 + Math.abs(i), 1, 2); // にっこり
    else if (mood === 2) { put(K, x - 2, 10, 5, 6); put(W2, x - 1, 11, 3, 4); put(K, x, 12, 1, 2); }
    else { put(K, x - 1, 11, 3, 4); put(W2, x - 1, 11, 1, 2); if (mood === 1) { for (let i = -2; i <= 2; i++) put(K, x + i, 9 - Math.round(d * i * -.6), 1, 1); } }
  }
  if (mood === 1) { put(K, 9, 16, 6, 3); put('#ff6a5a', 10, 17, 4, 2); } else if (mood === 2) { for (let i = 0; i < 6; i++) put(K, 9 + i, 17 + (i & 1), 1, 1); put('#9fe8ff', 20, 6, 2, 3); put('#9fe8ff', 20, 5, 1, 1); } else if (mood === 3) put(K, 10, 18, 4, 1); else if (mood === 4) { put(K, 8, 15, 8, 2); put(K, 9, 17, 6, 2); put('#ff6a5a', 10, 17, 4, 1); } else put(K, 10, 17, 4, 1);
  return cv;
}
const minis = {}; // 相手の盤面に使う小さなパネル（12×12）
const mini = (c, mode = '') => minis[c + mode] || (minis[c + mode] = paint(12, c, mode, c === 6 ? { w: 2, h: 6, on: (x, y) => x >= 0 && x < 2 && y >= 0 && y < 6 && y !== 4 } : { w: 0, h: 0, on: () => false }));

/* 図形。輪郭をぼかさず、2×2の升目で塗る */
const q2 = v => Math.round(v / 2) * 2;
const box = (g, x, y, w, h) => { const a = q2(x), b = q2(y); g.fillRect(a, b, Math.max(2, q2(x + w) - a), Math.max(2, q2(y + h) - b)); };
function ring(g, x, y, r, t) { // 太さtの輪。t>=r なら円
  x = q2(x); y = q2(y); const i = Math.max(0, r - t);
  for (let dy = -Math.ceil(r / 2) * 2; dy < r; dy += 2) {
    const v = dy + 1, o = r * r - v * v; if (o <= 0) continue;
    const a = q2(Math.sqrt(o)), n = i * i - v * v, b = n > 0 ? Math.min(a - 2, q2(Math.sqrt(n))) : 0;
    if (a < 2) continue;
    if (b > 0) { g.fillRect(x - a, y + dy, a - b, 2); g.fillRect(x + b, y + dy, a - b, 2); } else g.fillRect(x - a, y + dy, a * 2, 2);
  }
}
function line(g, x0, y0, x1, y1, t) {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) / 2)); let px, py;
  for (let i = 0; i <= n; i++) { const x = q2(x0 + (x1 - x0) * i / n - t / 2), y = q2(y0 + (y1 - y0) * i / n - t / 2); if (x !== px || y !== py) g.fillRect(x, y, Math.max(2, q2(t)), Math.max(2, q2(t))); px = x; py = y; }
}
function poly(g, pts, dither) {
  const ys = pts.map(p => p[1]);
  for (let y = Math.floor(Math.min(...ys) / 2) * 2; y < Math.max(...ys); y += 2) {
    const v = y + 1, xs = []; pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length]; if ((a[1] <= v) !== (b[1] <= v)) xs.push(a[0] + (v - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); });
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) { const a = q2(xs[i]), b = q2(xs[i + 1]); if (!dither) { if (b > a) g.fillRect(a, y, b - a, 2); } else for (let x = a + ((a / 2 + y / 2) & 1) * 2; x < b; x += 4) g.fillRect(x, y, 2, 2); }
  }
}

/* 文字。数字は手打ちのドット、ほかは太い書体を二値化して縁を付ける */
const DIGIT = {
  0: '.####.|######|##..##|##..##|##..##|##..##|##..##|######|.####.', 1: '..##..|.###..|####..|..##..|..##..|..##..|..##..|######|######', 2: '.####.|######|##..##|....##|..####|.####.|####..|######|######',
  3: '#####.|######|....##|..####|..####|....##|....##|######|#####.', 4: '...##.|..###.|.####.|##.##.|##.##.|######|######|...##.|...##.', 5: '######|######|##....|#####.|######|....##|##..##|######|.####.',
  6: '..###.|.####.|##....|#####.|######|##..##|##..##|######|.####.', 7: '######|######|....##|...##.|...##.|..##..|..##..|.##...|.##...', 8: '.####.|######|##..##|.####.|######|##..##|##..##|######|.####.',
  9: '.####.|######|##..##|##..##|######|.#####|....##|.####.|.###..', '-': '......|......|......|######|######|......|......|......|......',
};
const inkCache = new Map();
function mask1(str, big) { // 0/1の表。big は数字用で、1ドットを big×big に拡大し、角のななめを整える
  if (big) {
    const L = [...String(str)].map(c => DIGIT[c].split('|')), w = L.length * 7 - 1;
    const at = (X, Y) => { const r = X >= 0 && Y >= 0 && Y < 9 && L[Math.floor(X / 7)]; return !!r && X % 7 < 6 && r[Y][X % 7] === '#'; };
    return { w: w * big, h: 9 * big, get: (x, y) => {
      const X = Math.floor(x / big), Y = Math.floor(y / big), fx = (x - X * big + .5) / big, fy = (y - Y * big + .5) / big, i = fx < .5 ? -1 : 1, j = fy < .5 ? -1 : 1;
      const h = at(X + i, Y), v = at(X, Y + j); // 角の三角の部分は、となり合う2辺がそろっていればそちらに合わせる
      return Math.min(fx, 1 - fx) + Math.min(fy, 1 - fy) <= .5 && h === v && h !== at(X - i, Y) && v !== at(X, Y - j) ? h : at(X, Y);
    } };
  }
  const cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true }), font = '700 23px "M PLUS 1p","Hiragino Sans",sans-serif';
  g.font = font; const w = cv.width = Math.ceil(g.measureText(str).width) + 2; cv.height = 27; g.font = font; g.fillText(str, 1, 21);
  const d = g.getImageData(0, 0, w, 27).data;
  return { w, h: 27, get: (x, y) => x >= 0 && y >= 0 && x < w && y < 27 && d[(y * w + x) * 4 + 3] > 120 };
}
// big: 数字の拡大率(ドット) / col: 縁の色 / fill: 中の色。黒縁を外側に足し、数字は少しだけ右へ傾ける
function ink(str, { big = 0, col = '', fill = '#fff' }) {
  const id = [str, big, col, fill].join('/'); let s = inkCache.get(id); if (s) return s;
  if (inkCache.size > 160) inkCache.clear();
  const m = mask1(str, big), n = col ? (big > 2 ? 2 : 1) : 0, pad = n + (big ? 1 : 2), lean = y => (big ? Math.floor((m.h - 1 - y) / (3 * big)) : 0), sl = lean(0), w = m.w + sl + pad * 2, h = m.h + pad * 2, a = new Uint8Array(w * h), u = big ? 2 : 1;
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (m.get(x, y)) {
    const X = x + pad + lean(y), Y = y + pad;
    for (let j = -pad; j <= pad; j++) for (let i = -pad; i <= pad; i++) { const v = !i && !j ? 3 : Math.max(Math.abs(i), Math.abs(j)) <= n ? 2 : 1, o = (Y + j) * w + X + i; if (a[o] < v) a[o] = v; }
  }
  s = document.createElement('canvas'); s.width = w * u; s.height = h * u; const g = s.getContext('2d'), C = [0, '#05060f', col, fill];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = a[y * w + x]; if (v) { g.fillStyle = C[v]; g.fillRect(x * u, y * u, u, u); } }
  inkCache.set(id, s); return s;
}
function write(g, str, x, y, o) { const s = ink(String(str), o), k = o.mul || 1, f = o.big || k > 1 ? q2 : Math.round; g.drawImage(s, f(x - s.width * k / 2), f(y - s.height * k / 2), s.width * k, s.height * k); return s.width * k; }

/* 背景: 固定した点の大きさと色だけを波で動かす。消した場所から衝撃波が広がる */
const THEMES = [
  { x: -.25, y: .8, arms: 7, twist: .011, hue: 215, span: -250 },
  { x: 1.15, y: .05, arms: 4, twist: -.021, hue: 260, span: 230 },
  { x: .5, y: .42, arms: 0, twist: .034, hue: 60, span: 230 },
  { x: .5, y: 1.25, arms: 16, twist: .004, hue: 330, span: -230 },
  { x: .1, y: -.2, arms: 3, twist: .03, hue: 0, span: 250 },
];
const hsl = (h, s, l) => { // → キャンバスの画素値
  const f = n => { const k = (n + h / 30 + 1200) % 12; return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
  return (255 << 24 | f(4) << 16 | f(8) << 8 | f(0)) >>> 0;
};
class Backdrop {
  constructor(cv) { this.cv = cv; this.g = cv.getContext('2d', { alpha: false }); this.t = 0; this.theme = 0; this.next = 0; this.grow = 1; this.red = 0; this.waves = []; this.sparse = false; }
  resize(w, h, u, ox, oy) { // u: 1ドットの大きさ(px)。(ox,oy)から升目を始め、盤面のドットとそろえる
    this.u = u; this.ox = ox; this.oy = oy; this.w = this.cv.width = Math.ceil((w - ox) / u); this.h = this.cv.height = Math.ceil((h - oy) / u);
    Object.assign(this.cv.style, { left: ox + 'px', top: oy + 'px', width: this.w * u + 'px', height: this.h * u + 'px' });
    this.img = this.g.createImageData(this.w, this.h); this.px = new Uint32Array(this.img.data.buffer); this.build();
  }
  build() {
    const { w, h, u } = this, T = THEMES[this.theme], cx = T.x * w, cy = T.y * h;
    const gap = this.gap = Math.max(this.sparse ? 14 : 10, Math.sqrt(w * h / (this.sparse ? 400 : 900)));
    const far = Math.max(...[[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => Math.hypot(x - cx, y - cy)));
    this.dots = [];
    for (let r = gap, i = 0; r < far + gap; r += gap, i++) {
      const n = Math.max(6, Math.round(Math.PI * 2 * r / gap / 1.15));
      for (let j = 0; j < n; j++) {
        const a = (j + (i % 2) / 2) / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), x = Math.round(cx + c * r), y = Math.round(cy + s * r);
        if (x > -gap && x < w + gap && y > -gap && y < h + gap) this.dots.push({ x, y, c: -s, s: c, p: a * T.arms + r * u * T.twist, h: r / far + Math.sin(a * 2) * .12 });
      }
    }
  }
  wave(x, y, power = 1) { if (this.waves.length > 4) this.waves.shift(); this.waves.push({ x: (x - this.ox) / this.u, y: (y - this.oy) / this.u, r: 0, power }); }
  step(speed, danger) {
    this.t += .018 * speed; this.red += ((danger ? 1 : 0) - this.red) * .04;
    for (const v of this.waves) { v.r += 9 / this.u; v.power *= .975; }
    this.waves = this.waves.filter(v => v.power > .12);
    if (this.next !== this.theme) { this.grow -= .05; if (this.grow <= 0) { this.grow = 0; this.theme = this.next; this.build(); } }
    else if (this.grow < 1) this.grow = Math.min(1, this.grow + .03);
  }
  draw() {
    const { gap, t, red, waves, w, h, px } = this, T = THEMES[this.theme], N = 14, C = [], wide = 46 / this.u;
    for (let i = 0; i < N; i++) {
      const u = i / N, hue = T.hue + T.span * u + Math.sin(t * .35) * 14, H = hue + (((352 + 20 * u - hue) % 360 + 540) % 360 - 180) * red;
      C.push([hsl(H, .8, .2), hsl(H, .8, .4), hsl(H, .95, .46), hsl(H, .95, .72)]);
    }
    px.fill(0xff090505);
    for (const d of this.dots) {
      let v = .5 + .5 * Math.sin(d.p - t * 2), hot = 0; v = .26 + .74 * v * v;
      for (const q of waves) { const m = 1 - Math.abs(Math.hypot(d.x - q.x, d.y - q.y) - q.r) / wide; if (m > 0) hot = Math.max(hot, m * q.power); }
      const z = gap * (.4 * v + .3 * hot) * this.grow; if (z < .4) continue;
      const c = C[Math.max(0, Math.min(N - 1, Math.floor((d.h + .1) / 1.2 * N)))], k = hot > .3 ? 2 : 0, rx = z * 1.3, ry = z * .82, m = Math.ceil(rx);
      for (let j = -m; j <= m; j++) for (let i = -m; i <= m; i++) {
        const X = d.x + i, Y = d.y + j; if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        const e = ((i * d.c + j * d.s) / rx) ** 2 + ((j * d.c - i * d.s) / ry) ** 2;
        if (e <= 1) px[Y * w + X] = c[k + (e < .5 ? 1 : 0)]; // 芯は明るく、縁は暗く
      }
    }
    this.g.putImageData(this.img, 0, 0);
  }
}

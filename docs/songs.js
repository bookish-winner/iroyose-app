/* いろよせ — 曲の譜面。すべてこのゲームのために書いたオリジナル
   メロディはハ長調/イ短調で書き、key（半音）で移調する。「e5:3」= ミを16分音符3つ分。「-」は休み。1小節=16
   伴奏は和音 ch と、1小節16文字の型から自動で作る（bass: r根音 f5度 o1オクターブ上 n次の和音へのつなぎ - のばす / arp: 和音の何番目の音か / comp: x で和音 / k s h o: ドラム） */
'use strict';
const SONGS = {
  title: { name: 'あさの色', key: 0, bpm: 104, swing: .18, vol: 1, order: 'ABAC', parts: {
    A: { ch: 'C Em7 F G C Am Dm7,G C', tone: 'soft', arp: '0.2.4.2.1.2.4.2.', bass: 'r-----f-r---o-n-', k: 'x.......x.x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.',
      lead: 'g5:3 e5:1 c5:2 e5:2 g5:4 -:2 a5:2 | b5:3 a5:1 g5:4 e5:6 -:2 | a5:3 g5:1 f5:2 a5:2 c6:4 -:2 a5:2 | g5:2 a5:2 g5:2 f5:2 d5:6 -:2 | g5:3 e5:1 c5:2 e5:2 g5:4 -:2 c6:2 | c6:3 b5:1 a5:4 e5:6 -:2 | f5:2 a5:2 c6:2 a5:2 b5:2 a5:2 g5:2 d5:2 | e5:2 c5:6 -:8' },
    B: { ch: 'F G Em Am Dm G C G7', tone: 'warm', duo: 1, comp: '..x...x...x...x.', bass: 'r---r-f-r---o-n-', k: 'x..x....x..x....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.',
      lead: 'c6:4 a5:2 f5:2 c6:2 d6:2 c6:4 | b5:4 g5:2 d5:2 b5:2 c6:2 b5:4 | g5:2 b5:2 e6:4 d6:2 b5:2 g5:4 | a5:6 b5:2 c6:6 -:2 | a5:4 f5:2 d5:2 a5:2 b5:2 a5:4 | g5:4 f5:2 d5:2 g5:2 a5:2 b5:4 | c6:2 g5:2 e5:2 g5:2 c6:2 d6:2 e6:4 | d6:6 b5:2 g5:6 -:2' },
    C: { ch: 'FM7 Em7 Dm7 CM7 FM7 Em7 Dm7 Gsus,G', tone: 'bell', arp: '0.2.3.2.1.2.3.2.', bass: 'r-------f-------', k: 'x...............', s: '........x.......', h: '..x...x...x...x.',
      lead: 'a5:8 c6:4 e6:4 | d6:6 b5:2 g5:8 | f5:4 a5:4 c6:4 a5:4 | g5:8 e5:8 | a5:8 c6:4 e6:4 | g6:6 e6:2 b5:8 | d6:4 c6:4 a5:4 f5:4 | g5:8 b5:4 -:4' } } },

  endless: { name: 'つみきの行進', key: -3, bpm: 136, vol: 1, mod: [0, 3, -2], order: 'AABACB', parts: {
    A: { ch: 'C C F G Am F Dm7,G C', tone: 'lead', arp: '0.2.1.2.0.2.1.2.', bass: 'r.r.o.r.r.r.o.n.', k: 'x...x...x...x...', s: '....x.......x..x', h: '..x...x...x...x.', o: '',
      lead: 'e5:2 g5:2 c6:3 b5:3 g5:4 -:2 | a5:2 g5:2 e5:3 g5:3 c5:4 -:2 | f5:2 a5:2 c6:3 d6:3 c6:4 a5:2 | b5:3 a5:3 g5:2 d5:6 -:2 | c6:3 b5:3 a5:2 e5:4 a5:2 b5:2 | c6:3 d6:3 c6:2 a5:6 -:2 | f5:2 a5:2 d6:2 c6:2 b5:3 a5:3 g5:2 | c6:6 g5:2 e5:2 g5:2 -:4' },
    B: { ch: 'F G Em7 Am F G C,Em Am', tone: 'warm', duo: 1, comp: '..x...x...x..x..', bass: 'r..r..o.r..r..n.', k: 'x..x..x.x..x..x.', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.',
      lead: 'a5:3 c6:3 f6:2 e6:4 c6:4 | d6:3 b5:3 g5:2 d6:6 -:2 | g5:3 b5:3 e6:2 d6:4 b5:4 | c6:3 b5:3 a5:2 e5:6 -:2 | a5:2 c6:2 a5:2 f5:2 a5:2 c6:2 f6:4 | g6:3 f6:3 d6:2 b5:4 g5:4 | e6:3 d6:3 c6:2 b5:3 g5:3 e5:2 | a5:8 -:4 g5:4' },
    C: { ch: 'F F C C Dm Dm G G', tone: 'bell', arp: '0123432101234321', bass: 'r-------r-----f-', k: 'x.......x.......', s: '............x...', h: '....x.......x...',
      lead: 'a5:12 g5:4 | f5:8 c6:8 | g5:12 e5:4 | c5:8 g5:8 | f5:12 e5:4 | d5:4 f5:4 a5:4 d6:4 | b5:8 a5:4 b5:4 | d6:4 b5:4 g5:4 b5:4' } } },

  attack: { name: 'あと二分', key: -5, bpm: 160, vol: 1, order: 'AABB', parts: {
    A: { ch: 'Am F C G Am F Dm E', tone: 'lead', arp: '0.12.10.0.12.10.', bass: 'r.rrr.rrr.rro.n.', k: 'x..x..x.x..x..x.', s: '....x.......x...', h: 'x.xxx.xxx.xxx.xx',
      lead: 'a5:2 a5:1 b5:1 c6:2 a5:2 e6:4 d6:2 c6:2 | c6:2 a5:2 f5:2 a5:2 c6:6 -:2 | g5:2 g5:1 a5:1 c6:2 e6:2 g6:4 e6:2 c6:2 | d6:3 b5:3 g5:2 b5:2 d6:4 -:2 | a5:2 a5:1 b5:1 c6:2 a5:2 e6:4 d6:2 c6:2 | f6:3 e6:3 c6:2 a5:6 -:2 | d6:2 f6:2 a6:2 f6:2 e6:2 d6:2 c6:2 a5:2 | b5:4 e6:4 g#5:2 b5:2 e6:4' },
    B: { ch: 'F G Em Am F G Am E', tone: 'warm', duo: 1, comp: 'x..x..x...x..x..', bass: 'r.o.r.o.r.o.r.n.', k: 'x...x...x...x.x.', s: '....x..x....x...', h: '..x...x...x...x.',
      lead: 'f5:1 a5:1 c6:2 f6:4 e6:2 c6:2 a5:4 | g5:1 b5:1 d6:2 g6:4 f6:2 d6:2 b5:4 | e6:3 b5:3 g5:2 e6:3 d6:3 b5:2 | c6:4 a5:4 e5:4 a5:4 | f5:1 a5:1 c6:2 a6:4 g6:2 f6:2 c6:4 | b5:1 d6:1 g6:2 d6:4 f6:2 e6:2 d6:4 | c6:3 e6:3 a6:2 e6:3 c6:3 a5:2 | g#5:4 b5:4 e6:6 -:2' } } },

  stage: { name: 'かいだん遊び', key: -2, bpm: 122, swing: .3, vol: 1, order: 'AABA', parts: {
    A: { ch: 'C A7 D7 G7 C A7 D7,G7 C', tone: 'lead', comp: '....x.......x...', bass: 'r---f---r---f-n-', k: 'x.......x.......', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.',
      lead: 'c6:1 -:1 g5:2 e5:2 g5:2 c6:2 b5:2 c6:4 | c#6:1 -:1 a5:2 e5:2 a5:2 c#6:2 b5:2 a5:4 | d6:1 -:1 a5:2 f#5:2 a5:2 c6:2 a5:2 f#5:4 | b5:2 a5:2 g5:2 f5:2 d5:4 -:4 | e6:1 -:1 c6:2 g5:2 c6:2 e6:2 d6:2 c6:4 | c#6:2 e6:2 a5:2 c#6:2 e6:4 -:4 | d6:2 c6:2 a5:2 f#5:2 g5:2 b5:2 d6:2 b5:2 | c6:2 g5:2 c6:4 -:8' },
    B: { ch: 'F F#o C A7 Dm G7 C,F C,G7', tone: 'warm', duo: 1, arp: '0.2.1.2.0.2.1.2.', bass: 'r---r---r---o-n-', k: 'x.....x.x.....x.', s: '....x.......x...', h: 'x..xx..xx..xx..x',
      lead: 'a5:2 c6:2 f6:4 e6:2 d6:2 c6:4 | a5:2 c6:2 d#6:4 d6:2 c6:2 a5:4 | g5:2 c6:2 e6:4 d6:2 c6:2 g5:4 | a5:2 c#6:2 e6:4 g6:2 e6:2 c#6:4 | f6:3 e6:1 d6:2 a5:2 f5:4 a5:4 | d6:3 c6:1 b5:2 g5:2 f5:4 b5:4 | c6:2 e6:2 g6:2 e6:2 f6:2 c6:2 a5:4 | g5:4 c6:4 b5:4 -:4' } } },

  core: { name: 'コアのまもり', key: -4, bpm: 146, vol: 1, order: 'AABA', parts: {
    A: { ch: 'Am Am F F Dm Dm E E7', tone: 'lead', arp: '0..1..2.0..1..2.', bass: 'rrr.rrr.rrr.r.n.', k: 'x.x...x.x.x...x.', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.',
      lead: 'a5:2 -:1 a5:1 c6:2 b5:2 a5:2 e5:2 g5:2 a5:2 | -:4 e6:2 d6:2 c6:2 b5:2 a5:4 | a5:2 -:1 a5:1 c6:2 b5:2 a5:2 f5:2 g5:2 a5:2 | -:4 f6:2 e6:2 c6:2 a5:2 f5:4 | d6:3 e6:1 f6:4 e6:2 d6:2 a5:4 | d6:3 e6:1 f6:4 a6:4 f6:4 | e6:4 d6:4 b5:4 g#5:4 | e5:2 g#5:2 b5:2 d6:2 e6:4 -:4' },
    B: { ch: 'F G Am Am F G E E7', tone: 'warm', duo: 1, comp: 'x..x..x.x..x..x.', bass: 'r.r.r.r.r.r.o.n.', k: 'x...x...x...x...', s: '....x.......x...', h: 'x.xxx.xxx.xxx.xx',
      lead: 'c6:6 a5:2 f6:6 e6:2 | d6:6 b5:2 g6:6 f6:2 | e6:8 c6:4 a5:4 | e6:2 d6:2 c6:2 b5:2 a5:8 | c6:6 f6:2 a6:6 g6:2 | b5:6 d6:2 g6:6 d6:2 | e6:4 d6:4 b5:4 g#5:4 | b5:2 d6:2 e6:4 -:8' } } },

  garbage: { name: '石がふる町', key: -4, bpm: 126, swing: .14, vol: 1, mod: [0, 2, -1], order: 'AABAB', parts: {
    A: { ch: 'Am Am D D Am Am F,G E7', tone: 'lead', comp: '..x..x....x..x..', bass: 'r..r.r..o..r.fn.', k: 'x..x......x..x..', s: '....x..x....x...', h: 'x.xxx.xxx.xxx.x.',
      lead: 'a5:1 -:1 a5:2 g5:2 a5:2 c6:4 a5:2 g5:2 | e5:2 g5:2 a5:6 -:6 | a5:1 -:1 a5:2 f#5:2 a5:2 d6:4 c6:2 a5:2 | f#5:2 a5:2 d5:6 -:6 | a5:1 -:1 a5:2 g5:2 a5:2 e6:4 d6:2 c6:2 | d6:2 c6:2 a5:6 -:2 g5:2 a5:2 | c6:3 a5:3 f5:2 d6:3 b5:3 g5:2 | e5:2 g#5:2 b5:2 e6:2 d6:2 b5:2 g#5:4' },
    B: { ch: 'Dm Am Dm Am F C Dm E', tone: 'warm', duo: 1, arp: '0.2.1.2.0.2.1.2.', bass: 'r..rr...r..rr.n.', k: 'x.......x.x.....', s: '....x.......x..x', h: 'x.x.x.x.x.x.x.x.',
      lead: 'd6:3 d6:1 f6:2 d6:2 a5:4 d6:4 | c6:3 c6:1 e6:2 c6:2 a5:4 e5:4 | d6:3 d6:1 f6:2 a6:2 f6:4 d6:4 | e6:6 c6:2 a5:4 -:4 | f6:3 e6:1 c6:4 a5:4 c6:4 | e6:3 d6:1 c6:4 g5:4 c6:4 | d6:2 e6:2 f6:2 d6:2 a5:2 f5:2 a5:2 d6:2 | b5:4 g#5:4 e5:4 -:4' } } },

  vs1: { name: 'てあわせ一番', key: -3, bpm: 144, vol: 1, order: 'AABA', parts: {
    A: { ch: 'C Bb F G C Bb F,G C', tone: 'lead', arp: '0.2.1.2.0.2.1.2.', bass: 'r.rr.rr.r.rr.rn.', k: 'x..x..x.x..x....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.',
      lead: 'c6:3 g5:1 c6:2 d6:2 e6:4 c6:4 | d6:3 bb5:1 f5:2 bb5:2 d6:6 -:2 | c6:3 a5:1 f5:2 a5:2 c6:4 f6:4 | e6:2 d6:2 b5:2 g5:2 d6:6 -:2 | c6:3 g5:1 c6:2 d6:2 e6:4 g6:4 | f6:3 d6:1 bb5:2 d6:2 f6:6 -:2 | a5:2 c6:2 f6:2 a5:2 b5:2 d6:2 g6:2 b5:2 | c6:4 e6:2 g6:2 c6:4 -:4' },
    B: { ch: 'Am F C G Am F Dm G', tone: 'warm', duo: 1, comp: 'x..x..x.x..x..x.', bass: 'r.r.r.r.r.r.r.n.', k: 'x...x...x...x...', s: '....x.......x.x.', h: '..x...x...x...x.',
      lead: 'a5:3 c6:3 e6:4 d6:2 c6:4 | a5:3 c6:3 f6:4 e6:2 c6:4 | g5:3 c6:3 e6:4 d6:2 e6:4 | d6:3 b5:3 g5:8 -:2 | a5:3 c6:3 e6:4 g6:2 e6:4 | f6:3 e6:3 c6:4 a5:2 c6:4 | d6:2 e6:2 f6:2 g6:2 a6:4 f6:4 | g6:6 f6:2 d6:4 b5:4' } } },

  vs2: { name: '火花のとおり道', key: -5, bpm: 156, vol: 1, order: 'AABB', parts: {
    A: { ch: 'Am G F E Am G F,G Am', tone: 'lead', arp: '0120120120120120', bass: 'rrrrrrrrrrrrrrn.', k: 'x...x...x...x...', s: '....x.......x..x', h: 'x.x.x.x.x.x.x.x.',
      lead: 'e6:3 e6:1 d6:2 c6:2 a5:4 c6:4 | d6:3 d6:1 c6:2 b5:2 g5:4 b5:4 | c6:3 c6:1 b5:2 a5:2 f5:4 a5:4 | b5:2 g#5:2 e5:2 g#5:2 b5:2 e6:2 d6:2 b5:2 | a5:2 c6:2 e6:4 a6:4 e6:4 | g6:3 g6:1 d6:2 b5:2 g5:4 d6:4 | f6:3 c6:3 a5:2 g6:3 d6:3 b5:2 | a6:6 e6:2 a5:4 -:4' },
    B: { ch: 'Dm G C F Dm E Am Am', tone: 'warm', duo: 1, comp: '..x...x...x...x.', bass: 'r.o.r.o.r.o.r.n.', k: 'x..x..x.x..x..x.', s: '....x.......x...', h: 'x.xxx.xxx.xxx.xx',
      lead: 'f6:4 d6:2 a5:2 f6:2 e6:2 d6:4 | d6:4 b5:2 g5:2 d6:2 c6:2 b5:4 | e6:4 c6:2 g5:2 e6:2 d6:2 c6:4 | c6:4 a5:2 f5:2 c6:2 b5:2 a5:4 | d6:2 f6:2 a6:4 g6:2 f6:2 d6:4 | e6:2 g#5:2 b5:2 e6:2 d6:2 b5:2 g#5:4 | a5:3 b5:3 c6:2 d6:3 e6:3 c6:2 | a5:8 -:8' } } },

  vs3: { name: 'いろぬしの間', key: -4, bpm: 168, vol: 1, order: 'IAABA', loop: 1, parts: {
    I: { ch: 'Am Bb Am E', tone: 'warm', arp: '0123432101234321', bass: 'r---------------', k: 'x.......x.......', s: '', h: '....x.......x...',
      lead: 'a5:12 e5:4 | bb5:12 f5:4 | c6:8 b5:4 a5:4 | g#5:8 b5:4 e6:4' },
    A: { ch: 'Am Am Bb Bb Am F Dm,E Am', tone: 'lead', comp: 'x.....x.....x...', bass: 'rrorrorrrrorrorn', k: 'x.x...x.x.x...x.', s: '....x.......x...', h: 'xxxxxxxxxxxxxxxx',
      lead: 'a5:1 e6:1 a5:1 d6:1 a5:1 c6:1 a5:1 b5:1 a5:2 c6:2 e6:4 | a5:1 e6:1 a5:1 d6:1 a5:1 c6:1 a5:1 b5:1 a5:2 g5:2 a5:4 | bb5:1 f6:1 bb5:1 e6:1 bb5:1 d6:1 bb5:1 c6:1 bb5:2 d6:2 f6:4 | bb5:1 f6:1 bb5:1 e6:1 bb5:1 d6:1 bb5:1 c6:1 bb5:2 a5:2 bb5:4 | e6:6 c6:2 a6:6 g6:2 | f6:6 c6:2 a5:4 c6:4 | d6:2 f6:2 a6:2 f6:2 e6:2 g#5:2 b5:2 d6:2 | c6:4 b5:4 a5:4 -:4' },
    B: { ch: 'F G C E Am F Bb E', tone: 'warm', duo: 1, arp: '0121012101210121', bass: 'r.r.r.r.r.r.o.n.', k: 'x...x...x...x...', s: '....x.......x...', h: '..x...x...x...x.',
      lead: 'a5:4 c6:4 f6:6 e6:2 | d6:4 b5:4 g6:6 f6:2 | e6:8 g6:4 e6:4 | g#5:4 b5:4 e6:8 | a6:6 g6:2 e6:4 c6:4 | f6:6 e6:2 c6:4 a5:4 | d6:4 f6:4 bb5:4 d6:4 | e6:6 d6:2 b5:4 g#5:4' } } },

  rest: { name: 'ひとやすみ', key: 0, bpm: 88, swing: .16, vol: .8, order: 'AB', parts: {
    A: { ch: 'FM7 Em7 Dm7,G C', tone: 'bell', arp: '0.1.2.3.2.1.2.1.', bass: 'r-------f-------', k: 'x.......x.......', s: '........x.......', h: '..x...x...x...x.', lead: 'a5:4 c6:4 e6:4 c6:4 | b5:4 g5:4 e5:8 | f5:4 a5:4 b5:4 d6:4 | c6:4 g5:4 e5:8' },
    B: { ch: 'FM7 Em7 Am7 Gsus,G', tone: 'soft', arp: '0.1.2.3.2.1.2.1.', bass: 'r-------f-------', k: 'x.....x.x.......', s: '........x.......', h: '..x...x...x...x.', lead: 'e6:4 c6:4 a5:8 | d6:4 b5:4 g5:8 | c6:4 e6:4 c6:2 b5:2 a5:4 | g5:8 b5:8' } } },

  /* ---- 短い曲（1回だけ） ---- */
  win:   { key: -3, bpm: 150, once: 1, order: 'A', parts: { A: { ch: 'C,F G,C', tone: 'lead', duo: 1, comp: 'x..x..x.x.......', bass: 'r.r.r.r.r-------', k: 'x...x...x.......', s: '....x..xx.......', h: 'x.x.x.x.........', lead: 'c6:2 c6:1 c6:1 e6:2 g6:2 a6:2 g6:2 f6:2 a6:2 | g6:2 d6:2 b5:2 d6:2 c6:8' } } },
  final: { key: -3, bpm: 140, once: 1, order: 'A', parts: { A: { ch: 'C G Am F,G Bb,G C', tone: 'lead', duo: 1, arp: '0123432101234321', bass: 'r.r.r.r.r.r.r.r.', k: 'x...x...x...x...', s: '....x.......x.xx', h: '..x...x...x...x.', lead: 'e6:4 c6:2 e6:2 g6:4 e6:4 | d6:4 b5:2 d6:2 g6:4 d6:4 | c6:4 a5:2 c6:2 e6:4 a6:4 | f6:4 a6:4 g6:4 b5:4 | d6:4 f6:4 g6:4 d6:4 | c6:16' } } },
  clear: { key: -2, bpm: 156, once: 1, order: 'A', parts: { A: { ch: 'F,G C', tone: 'lead', duo: 1, bass: 'r.r.r.r.r-------', k: 'x...x...x.......', s: '....x.xxx.......', h: 'x.x.x.x.........', lead: 'a5:2 c6:2 f6:2 a5:2 b5:2 d6:2 g6:4 | e6:2 c6:2 e6:2 g6:2 c6:8' } } },
  lose:  { key: -5, bpm: 112, once: 1, order: 'A', parts: { A: { ch: 'Am,F Dm,E Am', tone: 'soft', duo: 1, bass: 'r-------r-------', k: 'x.......x.......', s: '', h: '', lead: 'e6:3 d6:1 c6:4 c6:3 b5:1 a5:4 | a5:3 f5:1 d5:4 g#5:4 b5:4 | a5:12 -:4' } } },
  draw:  { key: -4, bpm: 132, once: 1, order: 'A', parts: { A: { ch: 'F,Em Dm,Gsus', tone: 'warm', duo: 1, bass: 'r---r---r-------', k: 'x...x...x.......', s: '....x...........', h: '', lead: 'a5:2 c6:2 f6:4 g5:2 b5:2 e6:4 | d6:2 a5:2 f5:4 g5:8' } } },
  time:  { key: -5, bpm: 150, once: 1, order: 'A', parts: { A: { ch: 'F,G C', tone: 'lead', duo: 1, comp: 'x...x...x.......', bass: 'r---r---r-------', k: 'x...x...x.......', s: '....x...x.......', h: '', lead: 'c6:4 a5:2 c6:2 d6:4 b5:2 d6:2 | e6:4 g6:4 c6:8' } } },
};
if (typeof module !== 'undefined') module.exports = { SONGS };

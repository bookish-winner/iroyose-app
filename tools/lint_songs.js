// 譜面の検査: 小節の長さ・強拍の音が和音に合うか・半音でぶつかる長い音（公開しない）
const { SONGS } = require('../src/songs.js'), { parseSong } = require('../src/sound.js');
let bad = 0, n = 0, strong = 0, fit = 0;
for (const [id, s] of Object.entries(SONGS)) { let secs = 0;
  for (const [k, p] of Object.entries(s.parts)) {
    const bars = p.lead.split('|'), chs = p.ch.split(' '); if (bars.length !== chs.length) { bad++; console.log(id, k, '小節数', bars.length, chs.length); }
    bars.forEach((b, i) => { const t = b.trim().split(/\s+/).reduce((a, x) => a + +(x.split(':')[1]), 0); if (t !== 16) { bad++; console.log(id, k, i + 1, '長さ', t); } });
    for (const key of ['bass', 'arp', 'comp', 'k', 's', 'h', 'o']) if (p[key] && p[key].length !== 16) { bad++; console.log(id, k, key, p[key].length); }
  }
  const c = parseSong(s); secs = c.steps.length * 15 / s.bpm; let lo = 999, hi = 0;
  c.steps.forEach((q, i) => { if (!q.lead) return; n++; const [m, len] = q.lead; lo = Math.min(lo, m); hi = Math.max(hi, m); const inC = q.tones.includes(m % 12), rub = q.tones.some(t => (m - t + 120) % 12 === 1); if (i % 8 === 0) { strong++; fit += inC; if (!inC) console.log(' 強拍', id, '小節', (i >> 4) + 1, '拍', i % 16, '音', m % 12, '和音', q.tones.join()); } if (rub && len >= 4) { bad++; console.log('  半音の衝突', id, (i >> 4) + 1, i % 16, m % 12, q.tones.join()); } if (q.duo && !q.tones.includes(q.duo % 12)) { bad++; console.log('ハモリ', id, i); } });
  console.log(id.padEnd(8), (secs.toFixed(0) + '秒').padStart(5), '主旋律', Math.round(440 * 2 ** ((lo + s.key - 69) / 12)) + '〜' + Math.round(440 * 2 ** ((hi + s.key - 69) / 12)) + 'Hz');
}
console.log('不備', bad, '強拍が和音の音', fit + '/' + strong);

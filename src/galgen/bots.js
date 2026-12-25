// Computer: denkt sich Wörter aus und rät mit. Er sieht nur, was auf dem Tisch liegt (view), nie das gesuchte Wort.
import { ABC, WORDS, fits, isLetter, pickWord, toWord } from './wort.js';
import { ALLTAG } from './wortschatz.js';

// Wortschatz: So viel kennt eine Stufe. Welche Wörter das sind, steht fest.
const KENNT = { leicht: 0, mittel: 0.25, schwer: 0.65 };
const mark = (w) => { let h = 2166136261; for (const c of w) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h = Math.imul(h ^ (h >>> 13), 1540483477); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
const LIST = WORDS.map((x) => ({ w: x.w, art: x.art, mark: mark(x.w) }));
const REST = [...new Set(ALLTAG.split(/\s+/).map(toWord))].filter((w) => w && !WORDS.some((x) => x.w === w)).map((w) => ({ w, art: '', mark: mark(w) }));
const ALL = [...LIST, ...REST];

// Sprachgefühl: Alltagswörter hintereinander, '.' ist der Rand. Die gestellten Wörter fehlen, sonst wüsste er sie auswendig.
const TEXT = '.' + REST.map((x) => x.w.replace(/-/g, '.')).join('..') + '.';
const uni = Object.fromEntries([...ABC].map((c) => [c, 1]));
for (const c of TEXT) if (c !== '.') uni[c]++;
const sum = Object.values(uni).reduce((a, b) => a + b, 0);

// Gewicht jedes Buchstabens an der Stelle i: Wo im Text sieht die Umgebung genauso aus?
function around(row, i, known, reach) {
  const p = {};
  for (const c of ABC) p[c] = (uni[c] / sum) * 4;
  for (let k = 1; k < TEXT.length - 1; k++) {
    if (TEXT[k] === '.' || known.includes(TEXT[k])) continue;
    let g = 1;
    for (const d of [-1, 1]) for (let j = 1; j <= reach; j++) {
      const have = row[i + d * j]; const t = TEXT[k + d * j];
      if (have === undefined || t === undefined) break;
      if (have === '' ? t === '.' || known.includes(t) : t !== have) { if (j === 1) g *= 0.12; break; }
      g *= have === '' ? 1.15 : 5;
    }
    p[TEXT[k]] += g * 0.02;
  }
  return p;
}

// Wie wahrscheinlich steckt jeder noch freie Buchstabe im Wort?
export function chances(v, lvl) {
  const known = [...v.ri, ...v.fa];
  const free = [...ABC].filter((c) => !known.includes(c));
  const row = ['.', ...v.wort.map((c) => (c === ' ' || c === '-' ? '.' : c)), '.'];
  const out = Object.fromEntries(free.map((c) => [c, 1]));
  row.forEach((c, i) => {
    if (c !== '') return;
    const p = lvl === 'leicht' ? uni : around(row, i, known, lvl === 'schwer' ? 3 : 1);
    const all = free.reduce((a, x) => a + p[x], 0) || 1;
    for (const x of free) out[x] *= 1 - p[x] / all;
  });
  for (const x of free) out[x] = 1 - out[x];
  const words = candidates(v, lvl);
  // Passende Wörter zählen viel, wenn das Wort aus der Liste kommt. Menschen denken sich oft etwas anderes aus.
  if (words.length) {
    const trust = fromList(v) ? (lvl === 'schwer' ? 0.85 : 0.5) : (0.6 * words.length) / (words.length + 3);
    for (const x of free) out[x] = (1 - trust) * out[x] + trust * (words.filter((w) => w.includes(x)).length / words.length);
  }
  return out;
}
const fromList = (v) => v.von === null || v.p[v.von].bot;
export function candidates(v, lvl) {
  const all = (fromList(v) ? LIST : ALL).filter((x) => x.mark < KENNT[lvl] && !v.fw.includes(x.w) && fits(x.w, v.wort, [...v.ri, ...v.fa]));
  // Der Hinweis hilft nur dem Starken, und nur wenn er eine bekannte Sorte nennt.
  const art = lvl === 'schwer' ? all.filter((x) => x.art === v.tipp) : [];
  return (art.length ? art : all).map((x) => x.w);
}

function guess(v, lvl, rnd) {
  const words = candidates(v, lvl);
  const hidden = v.wort.filter((c) => c === '').length; const total = v.wort.filter((c) => c === '' || isLetter(c)).length;
  // Das ganze Wort sagt er nur, wenn genau eines passt und schon einiges dasteht.
  if (words.length === 1 && hidden > 1 && hidden <= total * (!fromList(v) ? 0.3 : lvl === 'schwer' ? 0.6 : 0.4)) return { t: 'w', w: words[0] };
  const p = Object.entries(chances(v, lvl)).sort((a, b) => b[1] - a[1]);
  if (!p.length) return null;
  // Leicht und Mittel greifen auch mal daneben.
  const wide = lvl === 'leicht' ? 4 : lvl === 'mittel' ? 2 : 1;
  const top = p.slice(0, wide);
  let x = rnd.int(1000) / 1000 * top.reduce((a, [, q]) => a + q, 0);
  for (const [c, q] of top) { x -= q; if (x <= 0) return { t: 'b', b: c }; }
  return { t: 'b', b: top[0][0] };
}
export function bot(v, lvl, rnd) {
  if (v.phase === 'wort') { const x = pickWord(lvl in KENNT ? lvl : 'mittel', v.schon, rnd); return { t: 'wort', w: x.w, h: x.art }; }
  return guess(v, lvl in KENNT ? lvl : 'mittel', rnd);
}
// Zug, der immer geht: der nächste freie Buchstabe.
export function safe(v) {
  if (v.phase === 'wort') { const x = WORDS.find((y) => !v.schon.includes(y.w)); return { t: 'wort', w: x.w, h: '' }; }
  if (v.phase === 'offen') return { t: 'weiter' };
  return { t: 'b', b: [...ABC].find((c) => !v.ri.includes(c) && !v.fa.includes(c)) };
}
export const withBots = (rules) => ({ ...rules, bot, safe, think: (s, i, rnd) => (s.phase === 'wort' ? 2200 + rnd.int(1200) : 1300 + rnd.int(1100)) });

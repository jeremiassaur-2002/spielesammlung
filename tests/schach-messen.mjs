// Schach: Computer gegeneinander spielen lassen. node tests/schach-messen.mjs [Stufe] [Stufe] [Partien] [Stellungen je Zug bei Schwer]
import { Verlauf } from '../src/schach/verlauf.js';
import { botSofort } from '../src/schach/denker.js';
import { makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';

const [, , a = 'mittel', b = 'leicht', n = '20', knoten = '60000', saat = '1'] = process.argv;
const rnd = makeDice(makeRng(Number(saat)));
const z = { a: 0, b: 0, remis: 0 }; const arten = {}; let zuege = 0;
for (let i = 0; i < Number(n); i++) {
  const v = new Verlauf(); let e = null;
  const weiss = i % 2 ? b : a;
  while (!e) { const lvl = (v.zuege.length % 2 === 0) === (weiss === a && i % 2 === 0) ? a : b; if (!v.weiter(botSofort(v.zuege, lvl, rnd, Number(knoten)))) throw new Error('Unerlaubter Zug'); e = v.ende(); }
  zuege += v.zuege.length; arten[e.art] = (arten[e.art] || 0) + 1;
  if (e.sieger === null) z.remis++; else if ((e.sieger === 0) === (i % 2 === 0)) z.a++; else z.b++;
}
console.log(`${a} gegen ${b}: ${z.a} zu ${z.b}, remis ${z.remis}, im Schnitt ${Math.round(zuege / n / 2)} Züge`, arten);

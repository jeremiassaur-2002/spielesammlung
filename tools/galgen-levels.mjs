// Misst, wie oft die Computerstufen ein Wort lösen. Aufruf: node tools/galgen-levels.mjs [Wörter] [Stufe]
import { makeDice } from '../src/partie.js';
import { makeRng } from '../src/rng.js';
import { rulesFor } from '../src/galgen/rules.js';
import { withBots } from '../src/galgen/bots.js';

const rules = withBots(rulesFor('h'));
export function solo(lvl, { n = 200, quelle = 'computer', schwere = 'mittel', wort = null, fehler = 7 } = {}) {
  let won = 0; let miss = 0;
  for (let i = 0; i < n; i++) {
    const rnd = makeDice(makeRng(1000 + i));
    const s = rules.create({ players: [{ id: 'a', name: 'a', bot: !wort }, { id: 'b', name: 'b', bot: !wort }], cfg: { quelle, schwere, fehler }, rnd });
    if (s.phase === 'wort') rules.act(s, s.turn, { t: 'wort', w: wort[i % wort.length], h: '' }, rnd);
    while (s.phase === 'raten') rules.act(s, s.turn, rules.bot(rules.view(s, s.turn), lvl, rnd), rnd);
    if (s.res.by !== null) won++;
    miss += s.fehler;
  }
  return { won: won / n, miss: miss / n };
}
if (process.argv[1] && process.argv[1].endsWith('galgen-levels.mjs')) {
  const fremd = 'Hausboot Mondlandung Sauna Flaschenpost Wackelpudding Gartenzwerg Blaubeere Angelrute Knoblauchzehe Sonnenuntergang Flohmarkt Kuscheltier Taschenrechner Eisdiele Schaukelstuhl Pfütze Bernstein Klobürste Zirkuszelt Ohrwurm Nachttisch Bagel Spülmaschine Wärmflasche Vogelscheuche Nussknacker Tretboot Kopfsalat Eiswürfel Lieblingslied'.split(' ');
  const n = Number(process.argv[2]) || 400;
  for (const lvl of process.argv[3] ? [process.argv[3]] : ['leicht', 'mittel', 'schwer']) {
    const t = Date.now();
    const f = (x) => `${Math.round(x.won * 100)} % (${x.miss.toFixed(1)} Fehler)`;
    console.log(lvl.padEnd(7), ...['leicht', 'mittel', 'schwer'].map((schwere) => `Liste ${schwere}: ${f(solo(lvl, { n, schwere }))}`), `Wörter von Menschen: ${f(solo(lvl, { n, quelle: 'reihum', wort: fremd }))}`, `${Date.now() - t} ms`);
  }
}

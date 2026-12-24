// Vier Murmeln: alle Sätze. Ohne Browser, damit die Tests sie prüfen können.
import { ROWS, TIPS_PER_ROUND, lines } from './engine.js';

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const COLORS = ['Rot', 'Blau'];

const wayOf = (line) => (line.every(([c]) => c === line[0][0]) ? 'Senkrecht' : line.every(([, r]) => r === line[0][1]) ? 'Waagerecht' : line.length > 7 ? 'Mehrfach' : 'Schräg');

function hinted({ tubes, hint, me, players }) {
  if (hint.why === 'sperren') return { big: 'Hier musst du sperren!', small: `Sonst hat ${players[1 - me].name} dort gleich vier.` };
  if (hint.why === 'gut') return { big: 'Nimm die markierte Röhre', small: 'Dort stehst du am besten.' };
  const after = tubes.map((t, i) => (i === hint.col ? [...t, me] : t));
  return { big: 'Hier hast du vier!', small: `${wayOf(lines(after, hint.col, tubes[hint.col].length))}. Tipp die Röhre an, dann fällt die Murmel.` };
}

// Die zwei Zeilen unter dem Brett.
export function headline(v) {
  const name = (seat) => v.players[seat].name;
  if (v.phase === 'end') {
    if (v.winner === null) return { big: 'Unentschieden', small: 'Alle Röhren sind voll.' };
    return { big: v.winner === v.me ? `Du gewinnst Runde ${v.round}!` : `${name(v.winner)} gewinnt Runde ${v.round}`, small: `${wayOf(v.line)} vier in einer Reihe.` };
  }
  if (v.turn === v.me) {
    if (v.hint) return hinted(v);
    return { big: 'Du bist dran', small: v.last ? `${name(v.last.seat)} hat Röhre ${v.last.col + 1} genommen.` : 'Tipp eine Röhre an, dann fällt die Murmel.' };
  }
  const small = v.me === null ? 'Du schaust zu.' : v.hint ? `${name(v.turn)} hat sich einen Tipp geholt.` : v.players[v.turn].bot ? 'Der Computer überlegt.' : '';
  return { big: `${name(v.turn)} ist dran`, small };
}

export function tubeLabel(v, col) {
  const t = v.tubes[col];
  const what = !t.length ? 'leer' : t.length === ROWS ? 'voll' : `${t.length} ${t.length === 1 ? 'Murmel' : 'Murmeln'}, oben ${COLORS[t.at(-1)]}`;
  return `Röhre ${col + 1}, ${what}`;
}

export function tipLabel({ hints, me }) {
  if (!hints || me === null) return 'Tipp';
  return hints[me] ? `Tipp, noch ${hints[me]}` : 'Kein Tipp mehr';
}

// Zeilen über dem Brett, wenn jemand fehlt. Mit seat und label gehört ein Knopf für den Spielleiter dazu.
export function warnings(v, { isHost = false, lost = false } = {}) {
  if (lost) return [{ text: 'Der Spielleiter ist gerade nicht erreichbar. Die Partie wartet.' }];
  return (v.away || []).flatMap((x, seat) => {
    if (!x || seat === v.me) return [];
    const { name } = v.players[seat];
    const gone = x === 'offline';
    const text = gone ? `${name} ist gerade nicht da. Die Partie wartet.` : `Für ${name} spielt gerade ein Computer.`;
    return [isHost ? { text, seat, on: gone, label: gone ? 'Computer einspringen lassen' : 'Lieber warten' } : { text }];
  });
}

export function rulesHTML(cfg) {
  const tips = { aus: '', drei: `Jede Runde hast du ${TIPS_PER_ROUND} Tipps.`, immer: 'Tipps kannst du dir so oft holen, wie du willst.' }[cfg.tips];
  return `<h3>So geht’s</h3>
<p>Ihr werft abwechselnd eine Murmel in eine Röhre, sie rollt bis ganz nach unten. Wer zuerst vier Murmeln der eigenen Farbe in einer Reihe hat, gewinnt die Runde: waagerecht, senkrecht oder schräg.</p>
<h4>Werfen</h4><p>Tipp eine Röhre an. Du kannst den Finger auch liegen lassen und zur richtigen Röhre schieben, die Murmel fällt erst beim Loslassen.</p>
${tips ? `<h4>Tipps</h4><p>${tips} Der Computer markiert dir dann eine gute Röhre. Die andere Person sieht, dass du einen Tipp genommen hast, aber nicht welchen.</p>` : ''}
<h4>Nächste Runde</h4><p>Den Anfang der ersten Runde lost die App aus, danach wechselt ihr euch ab. Sind alle Röhren voll, ist es unentschieden.</p>`;
}

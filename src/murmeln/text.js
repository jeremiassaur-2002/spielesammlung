// Vier Murmeln: alle Sätze. Ohne Browser, damit die Tests sie prüfen können.
import { ROWS, TIPS_PER_ROUND, lines } from './engine.js';

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const COLORS = ['Rot', 'Blau'];

const wayOf = (line) => (line.every(([c]) => c === line[0][0]) ? 'Senkrecht' : line.every(([, r]) => r === line[0][1]) ? 'Waagerecht' : line.length > 7 ? 'Mehrfach' : 'Schräg');

// v ist hier immer der Stand, dazu me (eigener Platz oder null), away und tip ({ col, why }, sobald er ausgerechnet ist).
function hinted({ tubes, tip, me, players }) {
  if (!tip) return { big: 'Einen Moment', small: 'Der Computer sucht eine gute Röhre.' };
  if (tip.why === 'sperren') return { big: 'Hier musst du sperren!', small: `Sonst hat ${players[1 - me].name} dort gleich vier.` };
  if (tip.why === 'gut') return { big: 'Nimm die markierte Röhre', small: 'Dort stehst du am besten.' };
  const after = tubes.map((t, i) => (i === tip.col ? [...t, me] : t));
  return { big: 'Hier hast du vier!', small: `${wayOf(lines(after, tip.col, tubes[tip.col].length))}. Tipp die Röhre an, dann fällt die Murmel.` };
}

// Die zwei Zeilen unter dem Brett.
export function headline(v) {
  const name = (seat) => v.players[seat].name;
  if (v.phase === 'end') {
    if (v.winner === null) return { big: 'Unentschieden', small: 'Alle Röhren sind voll.' };
    return { big: v.winner === v.me ? `Du gewinnst Runde ${v.round}!` : `${name(v.winner)} gewinnt Runde ${v.round}`, small: `${wayOf(v.line)} vier in einer Reihe.` };
  }
  if (v.turn === v.me) {
    if (v.hint === v.me) return hinted(v);
    return { big: 'Du bist dran', small: v.last ? `${name(v.last.seat)} hat Röhre ${v.last.col + 1} genommen.` : 'Tipp eine Röhre an, dann fällt die Murmel.' };
  }
  const small = v.me === null ? 'Du schaust zu.' : v.hint !== null ? `${name(v.turn)} hat sich einen Tipp geholt.` : v.players[v.turn].bot ? 'Der Computer überlegt.' : '';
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

// Zeilen über dem Brett, wenn jemand fehlt oder vertreten wird. Mit ui und label gehört ein Knopf dazu.
export function warnings(v, { lost = false } = {}) {
  if (lost) return [{ text: 'Der Spielleiter ist gerade nicht erreichbar. Die Partie wartet.' }];
  return v.players.flatMap(({ name }, seat) => {
    const x = v.away[seat];
    if (seat === v.me) return x === 'computer' ? [{ text: 'Für dich spielt gerade ein Computer.', ui: 'back', label: 'Selbst weiterspielen' }] : [];
    if (!x) return [];
    return [{ text: x === 'offline' ? `${name} ist gerade nicht da. So lange spielt ein Computer.` : `Für ${name} spielt gerade ein Computer.` }];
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

// Schiffe: alle Sätze. Ohne Browser, damit die Tests sie prüfen können.
// v ist die Sicht aus rules.js, dazu me (0, 1 oder null für Zuschauer), players [{ name }] und away.
import { FLEETS, HIT, SUNK, WATER, cellsOf, chart, fieldName } from './wanne.js';

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const NUM = ['kein', 'ein', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn'];
export const BOAT = { 2: 'Zweier', 3: 'Dreier', 4: 'Vierer', 5: 'Fünfer' };
// Annas, Hans’, Max’
export const of = (name) => (/[sßxz]$/i.test(name) ? `${name}’` : `${name}s`);

const nameIn = (v) => (seat) => (seat === v.me ? 'Du' : v.players[seat].name);
export const tubName = (v, owner) => (owner === v.me ? 'Deine Wanne' : `${of(v.players[owner].name)} Wanne`);
const fleetIn = (v) => FLEETS[v.cfg.flotte];
export const sunkIn = (v, owner) => { const hits = new Set(v.shots[1 - owner].filter((x) => x[1]).map((x) => x[0])); return fleetIn(v).map((n, i) => { const b = v.boats[owner] && v.boats[owner][i]; return !!b && cellsOf(n, b).every((c) => hits.has(c)); }); };
export function fleetLine(v, owner) {
  const left = sunkIn(v, owner).filter((x) => !x).length;
  const who = owner === v.me ? 'Du hast' : `${v.players[owner].name} hat`;
  return left ? `${who} noch ${left} ${left === 1 ? 'Boot' : 'Boote'}` : `${who} kein Boot mehr`;
}

// Was der letzte Schuss gebracht hat.
export function news(v) {
  const l = v.last;
  if (!l) return null;
  const mine = l.seat === v.me; const foe = 1 - l.seat; const field = fieldName(l.c);
  const i = v.boats[foe] ? fleetIn(v).findIndex((n, k) => v.boats[foe][k] && cellsOf(n, v.boats[foe][k]).includes(l.c)) : -1;
  const kind = i < 0 ? 'Boot' : BOAT[fleetIn(v)[i]];
  const again = v.phase === 'play' && v.turn === l.seat;
  if (mine) {
    if (!l.r) return `Daneben, auf ${field} ist nur Schaum.`;
    return l.r === 2 ? `Versenkt! Das war ${of(v.players[foe].name)} ${kind}.${again ? ' Du darfst nochmal.' : ''}` : `Treffer auf ${field}!${again ? ' Du darfst nochmal.' : ''}`;
  }
  const who = v.players[l.seat].name; const whose = foe === v.me ? 'deinen' : of(v.players[foe].name);
  if (!l.r) return `${who} hat auf ${field} danebengeschossen.`;
  if (l.r === 2) return `${who} hat ${foe === v.me && i < 0 ? 'dein' : whose} ${kind} versenkt.`;
  return foe === v.me && i >= 0 ? `${who} hat auf ${field} deinen ${kind} getroffen.` : `${who} hat auf ${field} getroffen.`;
}

// Die zwei Zeilen unter der Wanne. ui: { clash, aim, tip }
export function headline(v, { clash = false, aim = null, tip = null } = {}) {
  const name = nameIn(v); const foe = v.me === null ? null : 1 - v.me;
  if (v.phase === 'place') {
    if (v.me === null) { const open = [0, 1].filter((i) => !v.ready[i]).map(name); return { big: 'Gleich geht es los', small: open.length === 2 ? `${open.join(' und ')} stellen ihre Boote auf.` : `${open[0]} stellt noch auf.` }; }
    if (v.ready[v.me]) return { big: `${name(foe)} stellt noch auf`, small: 'Solange kannst du deine Boote noch umstellen.' };
    if (clash) return v.cfg.abstand === 'ja' ? { big: 'Da liegt etwas zu dicht', small: 'Um jedes Boot muss ein Feld frei bleiben, auch über Eck.' } : { big: 'Da liegt etwas übereinander', small: 'Schieb die rot umrandeten Boote auseinander.' };
    return { big: v.ready[foe] ? `${name(foe)} ist schon fertig` : 'Stell deine Boote auf', small: 'Zieh sie an ihren Platz. Antippen dreht sie.' };
  }
  if (v.phase === 'end') {
    const [a, b] = v.me === 1 ? [1, 0] : [0, 1]; const l = 1 - v.winner;
    const small = `${v.me === null ? `${name(v.winner)} hat alle Boote von ${name(l)} versenkt.` : v.winner === v.me ? `Alle Boote von ${name(l)} sind versenkt.` : 'Alle deine Boote sind versenkt.'}`;
    return { big: v.winner === v.me ? 'Du gewinnst!' : `${name(v.winner)} gewinnt`, small: v.score[0] + v.score[1] > 1 ? `${small} Nach Runden steht es ${v.score[a]} zu ${v.score[b]}.` : small };
  }
  if (v.turn === v.me) {
    if (aim !== null) return { big: `Ziel: ${fieldName(aim)}`, small: tip === aim ? tipText(v) : 'Tipp auf „Feuer!“ oder noch einmal auf das Feld.' };
    return { big: 'Du bist dran', small: news(v) || `Tipp in ${of(name(foe))} Wanne auf ein Feld.` };
  }
  return { big: `${name(v.turn)} ist dran`, small: news(v) || (v.me === null ? 'Du schaust zu.' : 'Du kannst schon mal zielen.') };
}
const tipText = (v) => (seen(v, 1 - v.me).m.includes(HIT) ? 'Da geht das getroffene Boot am ehesten weiter.' : 'Hier passen noch die meisten Boote hin.');

// Was in der Wanne von owner zu sehen ist, auch die Felder, auf denen sicher nichts mehr liegt.
export const seen = (v, owner) => chart(fleetIn(v), v.shots[1 - owner], v.phase === 'end' ? null : v.boats[owner] && v.boats[owner].map((b, i) => (sunkIn(v, owner)[i] ? b : null)), v.cfg.abstand === 'ja');
export function dryIn(v, owner) {
  const { m } = seen(v, owner); const done = new Set(v.shots[1 - owner].map((x) => x[0]));
  return [...m.keys()].filter((c) => m[c] === WATER && !done.has(c));
}
export function cellLabel(v, owner, c, m) {
  const hit = v.shots[1 - owner].find((x) => x[0] === c);
  const what = hit ? (m[c] === SUNK ? 'versenkt' : hit[1] ? 'Treffer' : 'daneben') : m[c] === WATER ? 'hier liegt nichts' : 'noch offen';
  return `${fieldName(c)}, ${what}`;
}
export const boatLabel = (n, b, clash) => `${BOAT[n]}, ${b.hoch ? 'hochkant' : 'quer'}, ab ${fieldName(b.y * 10 + b.x)}${clash ? ', liegt zu dicht' : ''}`;

// Zeile unter dem Namen des Spiels
export const subline = (v, owner) => (v.phase === 'place' ? `Runde ${v.round}, aufstellen` : tubName(v, owner));

// Zeilen über der Wanne, wenn jemand fehlt.
export function notices(v, lost = false) {
  if (lost) return [{ text: 'Der Spielleiter ist gerade nicht erreichbar. Die Partie wartet.' }];
  return [0, 1].flatMap((seat) => {
    if (!v.away[seat]) return [];
    if (seat === v.me) return [{ text: 'Gerade spielt ein Computer für dich.', act: 'back', label: 'Selbst weiterspielen' }];
    return [{ text: v.away[seat] === 'offline' ? `${v.players[seat].name} ist gerade nicht da. Solange spielt ein Computer.` : `Für ${v.players[seat].name} spielt gerade ein Computer.` }];
  });
}

export function rulesHTML(cfg) {
  const f = FLEETS[cfg.flotte]; const list = [5, 4, 3, 2].map((n) => [n, f.filter((x) => x === n).length]).filter((x) => x[1]).map(([n, k]) => `${NUM[k]} ${BOAT[n]}`);
  return `<h3>So geht’s</h3>
<p>Jeder versteckt ${NUM[f.length]} Spielzeugboote in seiner Badewanne. Wer zuerst alle vom anderen versenkt, gewinnt die Runde.</p>
<h4>Aufstellen</h4><p>Es gibt ${list.slice(0, -1).join(', ')} und ${list.at(-1)}. Die Zahl sagt, wie viele Felder ein Boot lang ist. Zieh die Boote an ihren Platz, antippen dreht sie. ${cfg.abstand === 'ja' ? 'Um jedes Boot muss ein Feld frei bleiben, auch über Eck.' : 'Boote dürfen sich berühren, aber nicht übereinander liegen.'} Sobald beide fertig sind, liegen sie fest.</p>
<h4>Schießen</h4><p>Tipp in der Wanne des anderen auf ein Feld, dann auf „Feuer!“. Schaum heißt daneben, ein Stern heißt Treffer. Ist ein Boot ganz getroffen, geht es unter, und du siehst es.${cfg.nochmal === 'ja' ? ' Nach einem Treffer darfst du nochmal.' : ' Danach ist immer der andere dran.'}</p>
${cfg.abstand === 'ja' ? '<p>Kleine Punkte zeigen Felder, auf denen wegen des Abstands nichts liegen kann.</p>' : ''}
<h4>Deine Wanne</h4><p>Unten links siehst du klein, was der andere trifft. Tipp darauf, dann wird sie groß.</p>
<h4>Nächste Runde</h4><p>Wer in der ersten Runde anfängt, wird ausgelost. Danach wechselt ihr euch ab.</p>`;
}

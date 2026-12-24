// Noch ein Wurf: Spielregeln (rein, ohne Netz und Oberfläche).
// Vier Würfel, zwei Paare, drei Kletterer, elf Wege von unten nach oben. Wer aufhört, schlägt ein Lager auf. Wer weiter
// würfelt und kein Paar mehr nutzen kann, rutscht auf das letzte Lager zurück.
export const LANES = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
// Stufen je Weg, die oberste ist der Gipfel. Häufige Summen haben längere Wege.
export const LEN = { 2: 3, 3: 4, 4: 6, 5: 8, 6: 10, 7: 12, 8: 10, 9: 8, 10: 6, 11: 4, 12: 3 };
export const CLIMBERS = 3;

export class RuleError extends Error {}
const no = (msg) => { throw new RuleError(msg); };
const copy = (s) => JSON.parse(JSON.stringify(s));
const perLane = (v) => Object.fromEntries(LANES.map((l) => [l, v]));

// phase: start (erster Wurf des Zuges), pick (Paare liegen, eins wählen, dann weiter oder Lager), bust (abgerutscht), end.
// step zählt jeden Wurf und jeden Zugwechsel: Ein Zug, der sich auf einen alten Stand bezieht, gilt nicht mehr.
export function createGame({ players, cfg, first = 0 }) {
  return {
    v: 1, seq: 1, step: 1, n: players.length, players, cfg,
    turn: first, phase: 'start', dice: null, options: [], sel: null, climbers: {}, rolls: 0,
    camps: players.map(() => perLane(0)), peaks: perLane(null), winners: null,
    stats: players.map(() => ({ turns: 0, busts: 0, best: 0 })),
    ev: [], evn: 0,
  };
}

const note = (s, e) => { s.ev.push({ i: ++s.evn, ...e }); if (s.ev.length > 24) s.ev.splice(0, s.ev.length - 24); };

// ---------- Paare und Wege ----------
// Die verschiedenen Arten, vier Würfel in zwei Paare zu teilen.
export function pairsOf(d) {
  const out = [];
  const seen = new Set();
  for (const [a, b, c, e] of [[0, 1, 2, 3], [0, 2, 1, 3], [0, 3, 1, 2]]) {
    const sums = [d[a] + d[b], d[c] + d[e]];
    const key = [...sums].sort((x, y) => x - y).join();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ dice: [[d[a], d[b]], [d[c], d[e]]], sums });
  }
  return out;
}

const free = (s, c, lane) => s.peaks[lane] === null && (c[lane] ? c[lane] < LEN[lane] : Object.keys(c).length < CLIMBERS);

// Eine Stufe höher; mit dem Schalter „überspringen“ an fremden Lagern vorbei.
function up(s, seat, c, lane) {
  let h = (c[lane] || s.camps[seat][lane]) + 1;
  if (s.cfg.jump) while (h < LEN[lane] && s.camps.some((x, i) => i !== seat && x[lane] === h)) h++;
  return { ...c, [lane]: h };
}

export function climb(s, seat, c, lanes) {
  let out = c;
  for (const l of lanes) if (free(s, out, l)) out = up(s, seat, out, l);
  return out;
}

// Geht beides, muss man beides nehmen. Reicht nur noch ein Kletterer für zwei neue Wege, darf man einen aussuchen.
export function lanesOf(s, c, [a, b]) {
  const x = free(s, c, a); const y = free(s, c, b);
  if (x && free(s, up(s, s.turn, c, a), b)) return [[a, b]];
  return [...(x ? [[a]] : []), ...(y && b !== a ? [[b]] : [])];
}

export function optionsFor(s, dice, c = s.climbers) {
  return pairsOf(dice).flatMap((p, pair) => lanesOf(s, c, p.sums).map((lanes) => ({ pair, lanes })));
}

// Wo die Kletterer mit der gerade gewählten Paarung stehen.
export const shown = (s) => (s.phase === 'pick' && s.sel !== null ? climb(s, s.turn, s.climbers, s.options[s.sel].lanes) : s.climbers);

// ---------- Chance ----------
const ROLLS = [];
for (let n = 0; n < 1296; n++) {
  const d = [n % 6, Math.floor(n / 6) % 6, Math.floor(n / 36) % 6, Math.floor(n / 216)].map((v) => v + 1);
  let mask = 0;
  for (let i = 0; i < 4; i++) for (let j = 0; j < i; j++) mask |= 1 << (d[i] + d[j]);
  ROLLS.push(mask);
}
// Anteil der 1296 möglichen Würfe, mit denen es weitergeht.
export function chanceOf(s, c = shown(s)) {
  let open = 0;
  for (const l of LANES) if (free(s, c, l)) open |= 1 << l;
  return ROLLS.reduce((k, m) => k + (m & open ? 1 : 0), 0) / ROLLS.length;
}

export const peaksOf = (s, seat) => LANES.filter((l) => s.peaks[l] === seat).length;

// ---------- Züge ----------
// dice: liefert vier Augenzahlen. Gewürfelt wird nur beim Spielleiter.
export function applyAction(old, a, dice) {
  if (a.t === 'next') { if (old.phase !== 'bust') no('Hier ist niemand abgerutscht'); } else {
    if (old.phase === 'end') no('Die Partie ist vorbei');
    if (a.seat !== old.turn || old.phase === 'bust') no('Du bist nicht dran');
    if (a.step !== old.step) no('Zu spät, es ist schon weitergegangen');
  }
  const s = copy(old);
  s.seq++;
  const choose = () => {
    if (s.phase !== 'pick') no('Erst würfeln');
    const i = a.sel === undefined ? s.sel : a.sel;
    if (!Number.isInteger(i) || i < 0 || i >= s.options.length) no('Such zuerst ein Paar aus');
    s.sel = i;
  };
  switch (a.t) {
    case 'sel': choose(); break;
    case 'roll':
      if (s.phase === 'pick') { choose(); commit(s); }
      roll(s, dice());
      break;
    case 'camp': choose(); commit(s); camp(s); break;
    case 'next': pass(s); break;
    default: no('Unbekannter Zug');
  }
  return s;
}

function commit(s) {
  const { lanes } = s.options[s.sel];
  s.climbers = shown(s);
  note(s, { e: 'climb', seat: s.turn, lanes });
}

function roll(s, dice) {
  s.step++;
  if (!s.rolls) s.stats[s.turn].turns++;
  s.rolls++;
  s.dice = dice;
  s.options = optionsFor(s, dice);
  s.sel = s.options.length === 1 ? 0 : null;
  s.phase = s.options.length ? 'pick' : 'bust';
  note(s, { e: 'roll', seat: s.turn, dice });
  if (s.phase === 'bust') { s.stats[s.turn].busts++; note(s, { e: 'bust', seat: s.turn, n: gain(s) }); }
}

// Stufen, die in diesem Zug dazugekommen sind.
export const gain = (s, c = s.climbers) => Object.keys(c).reduce((k, l) => k + c[l] - s.camps[s.turn][l], 0);

function camp(s) {
  const n = gain(s);
  s.stats[s.turn].best = Math.max(s.stats[s.turn].best, n);
  note(s, { e: 'camp', seat: s.turn, n });
  for (const l of LANES) {
    if (!s.climbers[l]) continue;
    s.camps[s.turn][l] = s.climbers[l];
    if (s.climbers[l] < LEN[l]) continue;
    s.peaks[l] = s.turn;
    s.camps.forEach((c, i) => { if (i !== s.turn) c[l] = 0; });
    note(s, { e: 'peak', seat: s.turn, lane: l });
  }
  const count = s.players.map((_, i) => peaksOf(s, i));
  if (count[s.turn] >= s.cfg.peaks) finish(s, [s.turn]);
  // Bei vielen Spielern kann jeder Weg vergeben sein, bevor jemand genug Gipfel hat.
  else if (LANES.every((l) => s.peaks[l] !== null)) { const top = Math.max(...count); finish(s, count.flatMap((c, i) => (c === top ? [i] : []))); } else pass(s);
}

function clearTurn(s) { s.climbers = {}; s.dice = null; s.options = []; s.sel = null; s.rolls = 0; s.step++; }
function pass(s) { clearTurn(s); s.turn = (s.turn + 1) % s.n; s.phase = 'start'; }
function finish(s, winners) { clearTurn(s); s.phase = 'end'; s.winners = winners; note(s, { e: 'win', seats: winners }); }

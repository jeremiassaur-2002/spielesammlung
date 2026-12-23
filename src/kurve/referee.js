// Schiedsrichter: läuft nur auf dem Handy des Spielleiters. Führt Runden, Punkte und Powerups.
// Der ganze Stand steckt in S (reines JSON), damit ihn jedes Handy kennt und notfalls weiterführen kann.
//   v Fassung, by Platz des Schiedsrichters, r laufende Rundennummer, no angezeigte Runde,
//   ph Phase (ready, count, run, pause, end, over), st Startplätze [x, y, Richtung], sc Punkte, al wer noch fährt,
//   it Powerups auf dem Feld [id, Art, x, y], fx eingesammelte [id, Art, Platz, Zeit, Zusatz], T Zeit in Schritten, cd Vorlauf,
//   sd Startwert für die Lücken dieser Runde, dt letzter gültiger Schritt je Ausgeschiedenem, why Grund (siehe WHY)
import { FIELD, TPS, ITEM_PROB, ITEM_MAX, ITEM_R, SPEED, POWERS, powersOn, goalFor, tenth } from './rules.js';
import { MAX_TICKS } from './check.js';

export const COUNT = 3 * TPS;
// Warum jemand raus ist: selbst gemeldet, oder vom Schiedsrichter festgestellt.
export const WHY = { self: 0, line: 1, move: 2, gone: 3 };

// Startplätze: Abstand zueinander, und niemand fährt gleich gegen die Wand.
export function startPlaces(n, rnd) {
  const out = [];
  for (let i = 0; i < n; i++) {
    let best = null, bestScore = -Infinity;
    for (let t = 0; t < 60; t++) {
      const x = 120 + rnd() * (FIELD - 240), y = 120 + rnd() * (FIELD - 240), dir = rnd() * Math.PI * 2;
      const ax = x + Math.cos(dir) * 260, ay = y + Math.sin(dir) * 260;
      const wall = Math.min(ax, ay, FIELD - ax, FIELD - ay);
      const near = Math.min(400, ...out.map((o) => Math.hypot(o[0] - x, o[1] - y)));
      const score = near + Math.min(0, wall - 40) * 3;
      if (score > bestScore) { bestScore = score; best = [tenth(x), tenth(y), Math.round(dir * 1000) / 1000]; }
      if (near >= 260 && wall >= 40) break;
    }
    out.push(best);
  }
  return out;
}

export class Referee {
  constructor({ n, seat, cfg, rnd = Math.random, state = null }) {
    this.n = n; this.seat = seat; this.rnd = rnd;
    this.pool = powersOn(cfg);
    if (state) {
      this.S = state;
      if (state.by !== seat) { state.by = seat; state.v += 100; }
    } else {
      this.S = { v: 1, by: seat, r: 1, no: 1, ph: 'ready', st: startPlaces(n, rnd), sc: Array(n).fill(0), al: Array(n).fill(1), dt: Array(n).fill(0), why: Array(n).fill(0), it: [], fx: [], more: [], id: 1, T: 0, cd: 0, win: null, sd: this.seed() };
    }
  }

  bump() { this.S.v++; }
  seed() { return Math.floor(this.rnd() * 2 ** 31); }
  alive() { return this.S.al.reduce((s, a) => s + a, 0); }

  // „Weiter“: nächste Runde, neue Partie oder Ende der Pause. present = wer gerade verbunden ist.
  next(present) {
    const S = this.S;
    if (S.ph === 'pause') { S.ph = 'count'; S.cd = COUNT; this.bump(); return true; }
    if (!['ready', 'end', 'over'].includes(S.ph) || present.filter(Boolean).length < 2) return false;
    if (S.ph === 'over') { S.sc = S.sc.map(() => 0); S.no = 0; S.win = null; }
    if (S.ph !== 'ready') { S.r++; S.no++; S.st = startPlaces(this.n, this.rnd); }
    S.al = present.map((p) => (p ? 1 : 0));
    S.dt = S.al.map(() => 0); S.why = S.al.map(() => 0); S.sd = this.seed();
    S.it = []; S.fx = []; S.more = []; S.T = 0;
    S.ph = 'count'; S.cd = COUNT;
    this.bump();
    return true;
  }

  pause() {
    if (this.S.ph !== 'run' && this.S.ph !== 'count') return false;
    this.S.ph = 'pause';
    this.bump();
    return true;
  }

  tick() {
    const S = this.S;
    if (S.ph === 'count') {
      if (--S.cd <= 0) { S.ph = 'run'; this.bump(); }
      return;
    }
    if (S.ph !== 'run') return;
    if (S.T >= MAX_TICKS) { S.al.fill(0); S.dt.fill(MAX_TICKS); this.finish(); this.bump(); return; }
    S.T++;
    if (this.rnd() < ITEM_PROB) this.spawn();
    while (S.more.length && S.more[0] <= S.T) { S.more.shift(); this.spawn(); }
  }

  spawn() {
    const S = this.S;
    if (!this.pool.length || S.it.length >= ITEM_MAX) return;
    const pow = this.pool[Math.floor(this.rnd() * this.pool.length)];
    const at = () => Math.round(ITEM_R + 12 + this.rnd() * (FIELD - 2 * ITEM_R - 24));
    S.it.push([S.id++, pow, at(), at()]);
    this.bump();
  }

  // Ein Spieler ist ausgeschieden: Jeder, der noch fährt, bekommt einen Punkt. at = sein letzter gültiger Schritt.
  death(seat, at = MAX_TICKS, why = WHY.self) {
    const S = this.S;
    if (!S.al[seat] || !['run', 'pause', 'count'].includes(S.ph)) return false;
    S.al[seat] = 0;
    S.dt[seat] = at;
    S.why[seat] = why;
    S.al.forEach((a, i) => { if (a) S.sc[i]++; });
    if (this.alive() <= 1) this.finish();
    this.bump();
    return true;
  }

  finish() {
    const S = this.S;
    const order = S.sc.map((p, i) => [p, i]).sort((a, b) => b[0] - a[0]);
    const won = order[0][0] >= goalFor(this.n) && order[0][0] - order[1][0] > 1;
    S.ph = won ? 'over' : 'end';
    S.win = won ? order[0][1] : null;
    S.cd = 0;
  }

  // Wer ein Powerup zuerst meldet, bekommt es. heads = je Platz { x, y, dir, have }.
  claim(seat, id, heads) {
    const S = this.S;
    const k = S.it.findIndex((it) => it[0] === id);
    if (k < 0 || !S.al[seat] || S.ph !== 'run') return false;
    let pow = S.it[k][1];
    S.it.splice(k, 1);
    if (pow === 'o_random') {
      const rest = this.pool.filter((p) => p !== 'o_random');
      pow = rest[Math.floor(this.rnd() * rest.length)];
    }
    if (pow) this.fire(pow, seat, heads);
    this.bump();
    return true;
  }

  fire(pow, seat, heads) {
    const S = this.S;
    let extra = null;
    if (pow === 'b_clear') extra = heads.map((h) => h.have);
    if (pow === 'b_more') S.more.push(S.T + 6, S.T + 12, S.T + 18);
    if (pow === 'r_swap') {
      let to = -1, best = Infinity;
      heads.forEach((h, i) => {
        const d = Math.hypot(h.x - heads[seat].x, h.y - heads[seat].y);
        if (i !== seat && S.al[i] && d < best) { best = d; to = i; }
      });
      if (to < 0) return;
      const pos = (h) => [tenth(h.x), tenth(h.y), Math.round(h.dir * 1000) / 1000];
      extra = [to, pos(heads[to]), pos(heads[seat])]; // neuer Ort für seat, neuer Ort für to
    }
    S.fx.push(extra ? [S.id++, pow, seat, S.T, extra] : [S.id++, pow, seat, S.T]);
  }
}

export const swapGap = Math.round(72 / SPEED); // nach dem Tausch so viele Schritte ohne Strich und Berührung
export const lasting = (pow) => POWERS[pow].dur || 0;

// Achtung die Kurve: Maße, Powerups und die Bewegung einer Linie. Ohne Bildschirm und Netz, damit testbar.
// Werte und Regeln nach „Achtung, die Kurve!“ von Eigil Nikolajsen (MIT, siehe LIZENZ-achtung.txt),
// umgerechnet auf ein Feld von 1000 × 1000 Einheiten und 60 Schritte je Sekunde.
export const FIELD = 1000;
export const TPS = 60;
export const SPEED = 2.4;            // Einheiten je Schritt
export const SIZE = 28 / 3;          // Liniendicke
export const HIT = SIZE / 1.8;       // Abstand der Fühler vom Kopf
export const BORDER = 20 / 3;        // Dicke der Wand
export const TURN = 0.06;            // Bogenmaß je Schritt
export const GAP_PROB = 0.005;       // Beginn einer Lücke, je Schritt
export const GAP_LEN = 10;           // Länge einer Lücke in Schritten
export const ITEM_PROB = 0.005;      // neues Powerup, je Schritt
export const ITEM_R = 32;            // Radius eines Powerups (Vorlage: 26,7, auf dem Handy zu klein)
export const ITEM_MAX = 30;
const SHRINK = 80, GROW = 50, INSET_MAX = 300, INSET_MIN = -HIT * 0.8, INSET_STEP = SHRINK / 30;
const LIMIT = 4;

export const COLORS = ['rgb(255,0,0)', 'rgb(0,255,0)', 'rgb(255,0,255)', 'rgb(0,255,255)', 'rgb(255,127,0)', 'rgb(200,200,200)'];

const LONG = 480, SHORT = 300;
// who: self = wer es einsammelt, others = alle anderen, all = alle, once = sofort und einmalig
export const POWERS = {
  g_slow: { name: 'Langsam', group: 'self', who: 'self', dur: LONG, speed: 0.5 },
  g_fast: { name: 'Schnell', group: 'self', who: 'self', dur: LONG, speed: 2 },
  g_thin: { name: 'Dünn', group: 'self', who: 'self', dur: LONG, size: 0.5 },
  g_side: { name: 'Seitenwechsel', group: 'self', who: 'self', dur: LONG, flag: 'side' },
  g_invisible: { name: 'Unsichtbar', group: 'self', who: 'self', dur: LONG, flag: 'invisible' },
  g_sine: { name: 'Sinus-Lenkung', group: 'self', who: 'self', dur: 240, flag: 'sine' },
  g_ghost: { name: 'Geist', group: 'self', who: 'self', dur: LONG, flag: 'ghost' },
  r_slow: { name: 'Langsam', group: 'enemy', who: 'others', dur: SHORT, speed: 0.5 },
  r_fast: { name: 'Schnell', group: 'enemy', who: 'others', dur: SHORT, speed: 2 },
  r_thick: { name: 'Dick', group: 'enemy', who: 'others', dur: SHORT, size: 2 },
  r_reverse: { name: 'Umkehren', group: 'enemy', who: 'others', dur: SHORT, flag: 'reverse' },
  r_sine: { name: 'Sinus-Lenkung', group: 'enemy', who: 'others', dur: 240, flag: 'sine' },
  r_swap: { name: 'Platz tauschen', group: 'enemy', who: 'once' },
  r_freeze: { name: 'Einfrieren', group: 'enemy', who: 'others', dur: 30, flag: 'freeze' },
  b_clear: { name: 'Spur löschen', group: 'global', who: 'once' },
  b_more: { name: 'Mehr Powerups', group: 'global', who: 'once' },
  b_sides: { name: 'Ränder offen', group: 'global', who: 'all', dur: LONG, flag: 'side' },
  b_shrink: { name: 'Feld verkleinern', group: 'global', who: 'all', dur: LONG, inset: SHRINK },
  b_grow: { name: 'Feld vergrößern', group: 'global', who: 'all', dur: LONG, inset: -GROW },
  o_random: { name: 'Zufall', group: 'random', who: 'once' },
};
export const POWER_IDS = Object.keys(POWERS);
export const GROUPS = [['self', 'Für dich'], ['enemy', 'Gegen die anderen'], ['global', 'Für alle'], ['random', 'Zufall']];

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
// Linien liegen auf Zehntel-Einheiten, so wie sie verschickt werden. So sind sie auf allen Handys gleich.
export const tenth = (v) => Math.round(v * 10) / 10;

// Beginnt bei diesem Schritt eine Lücke? Der Schiedsrichter gibt je Runde einen Startwert vor, daraus folgt auf jedem
// Handy dasselbe. So kann er nachrechnen, ob eine gemeldete Lücke echt ist.
export function chance(seed, seat, tick) {
  let h = (seed ^ Math.imul(seat + 1, 0x9e3779b1) ^ Math.imul(tick, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Lenkung je Schritt bei doppeltem oder halbem Bogen (turn) und Dicke (size).
export const turnBy = (turn, size) => (TURN * turn) / Math.pow(size, 0.3);

// Macht aus der Uhrzeit Schritte. Nach einem Ruckler läuft die verlorene Zeit mit 10 % mehr Tempo wieder ein,
// damit alle Handys gleich weit bleiben.
export class Clock {
  constructor() { this.last = 0; this.acc = 0; this.owed = 0; }
  reset() { this.last = 0; this.owed = 0; }
  steps(now) {
    const dt = Math.max(0, now - (this.last || now)), use = Math.min(250, dt);
    this.last = now;
    this.owed = Math.min(3000, this.owed + dt - use);
    const back = Math.min(this.owed, use * 0.1);
    this.owed -= back;
    this.acc += use + back;
    const k = Math.floor(this.acc * TPS / 1000);
    this.acc -= k * 1000 / TPS;
    return k;
  }
}

// ---------- Wirkungen ----------
// Liste laufender Wirkungen: { pow, seat, until } in Schritten der Runde.
export class Effects {
  constructor() { this.list = []; this.inset = 0; }
  reset() { this.list = []; this.inset = 0; }

  add(pow, seat, now, left) {
    const p = POWERS[pow];
    if (!p || !p.dur) return;
    this.list.push({ pow, seat, from: now, until: now + (left ?? p.dur) });
  }

  // Einmal je Schritt: Abgelaufenes entfernen, Feldrand nachziehen.
  step(now) {
    this.list = this.list.filter((e) => e.until > now);
    const want = clamp(this.list.reduce((s, e) => s + (POWERS[e.pow].inset || 0), 0), INSET_MIN, INSET_MAX);
    this.inset += clamp(want - this.inset, -INSET_STEP, INSET_STEP);
  }

  get sides() { return this.list.some((e) => e.pow === 'b_sides'); }

  // Was gerade für einen Platz gilt.
  of(seat, now) {
    const o = { speed: 1, size: 1, side: false, invisible: false, ghost: false, reverse: 0, freeze: false, turn: 1 };
    for (const e of this.list) {
      const p = POWERS[e.pow];
      if (p.who === 'self' && e.seat !== seat) continue;
      if (p.who === 'others' && e.seat === seat) continue;
      if (p.speed) o.speed *= p.speed;
      if (p.size) o.size *= p.size;
      if (p.flag === 'reverse') o.reverse++;
      else if (p.flag === 'sine') o.turn = Math.pow(2, Math.sin(((now - e.from) / p.dur) * Math.PI * 2));
      else if (p.flag) o[p.flag] = true;
    }
    o.speed = clamp(o.speed, 1 / LIMIT, LIMIT);
    o.size = clamp(o.size, 1 / LIMIT, LIMIT);
    return o;
  }
}

// ---------- Linien aller Spieler ----------
const CELL = 25, COLS = FIELD / CELL;
export class Trails {
  constructor() { this.reset(); }
  reset() { this.segs = []; this.grid = Array.from({ length: COLS * COLS }, () => []); }

  // Stück der Linie von Platz seat, das sein Schritt tick gezeichnet hat.
  add(seat, tick, x0, y0, x1, y1, w) {
    const s = { seat, tick, x0, y0, x1, y1, w };
    this.segs.push(s);
    this.index(s);
    return s;
  }

  index(s) {
    const r = s.w / 2 + 2;
    const c = (v) => clamp(Math.floor(v / CELL), 0, COLS - 1);
    for (let gy = c(Math.min(s.y0, s.y1) - r); gy <= c(Math.max(s.y0, s.y1) + r); gy++) {
      for (let gx = c(Math.min(s.x0, s.x1) - r); gx <= c(Math.max(s.x0, s.x1) + r); gx++) this.grid[gy * COLS + gx].push(s);
    }
  }

  // Alles bis einschließlich cut[seat] löschen (je Platz ein eigener Schnitt, auf allen Handys gleich).
  clear(cut) { this.keep((s) => s.tick > (cut[s.seat] ?? 0)); }

  keep(fn) {
    const keep = this.segs.filter(fn);
    this.reset();
    for (const s of keep) { this.segs.push(s); this.index(s); }
  }

  // Liegt der Punkt auf einer Linie? Enden sind gerade abgeschnitten, damit der Kopf die eigene Spitze nicht trifft.
  // only: nur Linien, für die das gilt (braucht der Prüfer).
  hit(x, y, me, { ghost = false, newest = Infinity, only = null } = {}) {
    if (x < 0 || y < 0 || x >= FIELD || y >= FIELD) return null;
    for (const s of this.grid[Math.floor(y / CELL) * COLS + Math.floor(x / CELL)]) {
      if (s.seat === me && (ghost || s.tick > newest)) continue;
      if (only && !only(s)) continue;
      const dx = s.x1 - s.x0, dy = s.y1 - s.y0, len = Math.hypot(dx, dy);
      if (!len) continue;
      const along = ((x - s.x0) * dx + (y - s.y0) * dy) / len;
      if (along < -1.2 || along > len) continue;
      if (Math.abs((x - s.x0) * dy - (y - s.y0) * dx) / len < s.w / 2 - 0.4) return s;
    }
    return null;
  }
}

// ---------- eigene Linie ----------
export function newHead([x, y, dir]) {
  return { x, y, dir, tick: 0, gap: false, gapFrom: 0, noLine: 0, dead: false };
}

export const SIDE_ANGLE = (55 * Math.PI) / 180;

// Ein Schritt. keys = {l, r}, fx = Effects, trails = Trails. Liefert { x, y, w, dead }.
// w = Liniendicke dieses Stücks, 0 = kein Strich (Lücke, unsichtbar oder Sprung). rnd(schritt) entscheidet über Lücken.
export function stepHead(h, seat, keys, fx, trails, now, rnd = Math.random) {
  const st = fx.of(seat, now);
  const px = h.x, py = h.y;
  const dir = h.dir;
  const step = SPEED * st.speed;
  h.tick++;
  h.x += Math.cos(dir) * step;
  h.y += Math.sin(dir) * step;
  if (!st.freeze) {
    const a = turnBy(st.turn, st.size) * (st.reverse ? -1 : 1);
    h.dir += ((keys.r ? 1 : 0) - (keys.l ? 1 : 0)) * a;
  }

  let jump = false;
  if (st.side) {
    for (const k of ['x', 'y']) {
      if (h[k] < 0) { h[k] += FIELD; jump = true; }
      if (h[k] >= FIELD) { h[k] -= FIELD; jump = true; }
    }
  } else {
    const lo = BORDER + HIT + fx.inset, hi = FIELD - lo;
    if (h.x < lo || h.x > hi || h.y < lo || h.y > hi) { h.dead = true; return { x: h.x, y: h.y, w: 0, dead: true }; }
  }

  if (!h.gap) {
    if (rnd(h.tick) < GAP_PROB) h.gap = true;
    h.gapFrom = h.tick;
  } else if (h.gapFrom < h.tick - (GAP_LEN / st.speed) * st.size) h.gap = false;
  const forced = h.tick <= h.noLine;

  const free = h.gap || forced || st.invisible;
  const w = free || jump ? 0 : SIZE * st.size;
  if (w) trails.add(seat, h.tick, tenth(px), tenth(py), tenth(h.x), tenth(h.y), tenth(w));

  // Wie in der Vorlage: In einer Lücke oder unsichtbar kommt man durch fremde Linien hindurch.
  if (!free) {
    const r = HIT * st.size, o = { ghost: st.ghost, newest: h.tick - 4 };
    const probe = (a, d, x = h.x, y = h.y) => trails.hit(x + Math.cos(dir + a) * d, y + Math.sin(dir + a) * d, seat, o);
    let hit = probe(0, r) || probe(0, 1) || probe(-SIDE_ANGLE, r) || probe(SIDE_ANGLE, r);
    // Bei hohem Tempo auch zwischen altem und neuem Platz fühlen, sonst springt man über dünne Linien.
    if (!hit && !jump) for (let d = SPEED; d < step && !hit; d += SPEED) hit = probe(0, 0, px + Math.cos(dir) * d, py + Math.sin(dir) * d);
    if (hit) { h.dead = true; return { x: h.x, y: h.y, w, dead: true }; }
  }
  return { x: h.x, y: h.y, w, dead: false };
}

export const touches = (h, st, it) => Math.hypot(h.x - it.x, h.y - it.y) < ITEM_R + HIT * st.size;

export const goalFor = (n) => (n - 1) * 10;

// ---------- Einstellungen ----------
export function normalizeCfg(cfg) {
  const c = cfg && typeof cfg === 'object' ? cfg : {};
  const off = Array.isArray(c.off) ? POWER_IDS.filter((id) => c.off.includes(id)) : [];
  return { off, direct: c.direct !== false };
}
export const powersOn = (cfg) => POWER_IDS.filter((id) => !normalizeCfg(cfg).off.includes(id));

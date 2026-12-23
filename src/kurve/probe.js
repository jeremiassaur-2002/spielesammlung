// Nur für die Testfassung ohne Netz (ctx.solo): simulierte Mitspieler auf demselben Gerät.
// Sie benutzen denselben Spielstand-Code und dieselben Pakete wie echte Handys, nur ohne Leitung dazwischen.
// In der echten App gibt es bewusst keine Computergegner.
import { FIELD } from './rules.js';
import { Session } from './session.js';

const NAMES = ['Test-Anna', 'Test-Ben', 'Test-Clara'];
const DELAY = 3; // Schritte, die ein Paket unterwegs ist (50 ms)

export function probeRoster(roster) {
  const out = [...roster];
  for (const name of NAMES) if (out.length < 4) out.push({ id: 'test-' + name, name, bot: true });
  return out;
}

// Weicht Wänden und Linien aus, sieht aber nicht weit und reagiert nicht jeden Schritt.
export function steer(s) {
  const h = s.head, SIGHT = 120;
  if (!h || h.dead) { s.keys = { l: false, r: false }; return; }
  const edge = 24 + Math.max(0, s.fx.inset);
  const free = (d) => {
    for (let k = 14; k < SIGHT; k += 6) {
      const x = h.x + Math.cos(d) * k, y = h.y + Math.sin(d) * k;
      if (x < edge || y < edge || x > FIELD - edge || y > FIELD - edge || s.trails.hit(x, y, -1)) return k;
    }
    return SIGHT;
  };
  const f = free(h.dir), l = free(h.dir - 0.7), r = free(h.dir + 0.7);
  if (f >= SIGHT) s.keys = { l: false, r: false };
  else if (!s.keys.l && !s.keys.r) s.keys = { l: l >= r, r: l < r }; // einmal gewählt, dabei bleiben
}

// Verhält sich für main.js wie Link.
export class Probe {
  constructor({ n, me, gameId, cfg, onPacket, now = () => Date.now(), rnd = Math.random }) {
    Object.assign(this, { n, me, onPacket });
    this.t = 0;
    this.wire = [];
    this.sims = Array.from({ length: n }, (_, i) => (i === me ? null : new Session({ gameId, n, me: i, cfg, isHost: () => false, hostSeat: () => me, now, rnd })));
  }

  pair(i) { return i !== this.me; }
  isDirect() { return true; }
  count() { return this.n - 1; }
  trying() { return false; }
  post(from, to, m) { this.wire.push({ at: this.t + DELAY, from, to, text: JSON.stringify(m) }); }
  send(i, m) { this.post(this.me, i, m); return true; }
  sendRoom() {}

  tick() {
    this.t++;
    const due = this.wire.filter((w) => w.at <= this.t);
    this.wire = this.wire.filter((w) => w.at > this.t);
    for (const w of due) {
      const m = JSON.parse(w.text);
      if (w.to === this.me) this.onPacket(w.from, m); else this.sims[w.to].receive(w.from, m);
    }
    this.sims.forEach((s, i) => {
      if (!s) return;
      if ((this.t + i * 2) % 5 === 0) steer(s);
      s.tick();
      if ((this.t + i) % 3) return;
      this.post(i, this.me, s.pack([this.me]));
    });
  }

  close() { this.wire = []; }
}

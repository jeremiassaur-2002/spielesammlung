// Schach als Spiel der Sammlung: verbindet Regeln (rules.js), gemeinsame Spielleitung (partie.js), Uhr und Brett (ui.js).
import { openPartie } from '../partie.js';
import { makeRules, normalize } from './rules.js';
import { settings } from './settings.js';
import { Spielzeit } from './uhr.js';
import { Brett } from './ui.js';

const ZEIT = 'zst.schach.zeit';
// Nur das Handy des Spielleiters führt die Uhr. Ihr Stand übersteht ein Neuladen.
const spielzeit = (ctx) => new Spielzeit({
  laden() { try { const x = JSON.parse(localStorage.getItem(ZEIT)); return x && x.g === ctx.gameId ? x.t : null; } catch { return null; } },
  sichern(t) { try { localStorage.setItem(ZEIT, JSON.stringify({ g: ctx.gameId, t })); } catch { /* egal */ } },
});

let open = null;
export default {
  settings,
  mount(container, ctx) {
    this.unmount();
    const brett = new Brett(container, ctx);
    const mine = { brett, partie: null, zeit: null };
    open = mine;
    if (ctx.isHost && normalize(ctx.cfg).uhr !== 'aus') mine.zeit = spielzeit(ctx).starte();
    const rules = makeRules({
      jetzt: () => (mine.zeit ? mine.zeit.jetzt() : Date.now()),
      gewollt: (seat) => !!mine.partie && !!mine.partie.proxy && mine.partie.proxy.has(seat),
    });
    // Der Spielleiter liefert den ersten Stand schon beim Öffnen, das Brett bekommt ihn danach.
    let first = null;
    mine.partie = openPartie(ctx, rules, {
      onView: (v, m) => { if (!mine.partie) first = [v, m]; else if (open === mine) brett.show(v, m); },
      onStatus: (x) => { if (open === mine) brett.status(x); },
    });
    brett.connect(mine.partie);
    if (first) brett.show(...first);
  },
  unmount() {
    if (!open) return;
    const { brett, partie, zeit } = open;
    open = null;
    if (partie) partie.stop();
    if (zeit) zeit.stop();
    brett.destroy();
  },
};

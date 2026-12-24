// Planetensiedler als Spiel der Sammlung: verbindet Tisch (ui.js) und Spielleitung (partie.js mit den Regeln aus game.js).
import { openPartie } from '../partie.js';
import { makeRules } from './game.js';
import { Table } from './ui.js';
import { settings } from './settings.js';

let open = null;
export default {
  settings,
  mount(container, ctx) {
    this.unmount();
    const mine = { table: new Table(container, ctx), p: null };
    open = mine;
    // Läuft einem Menschen die Zugzeit ab, macht der Computer nur das Nötigste.
    const rules = makeRules({ host: ctx.host, napping: (i) => !!mine.p && !!mine.p.auto && !mine.p.auto(i) });
    mine.p = openPartie(ctx, rules, {
      onView: (v, m) => { if (open === mine) mine.table.show(v, m); },
      onStatus: (x) => { if (open === mine) mine.table.status(x); },
    });
    mine.table.connect(mine.p);
  },
  unmount() {
    if (!open) return;
    const { table, p } = open;
    open = null;
    if (p) p.stop();
    table.destroy();
  },
};

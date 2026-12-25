// Noch ein Wurf als Spiel der Sammlung: verbindet Tisch (ui.js) und Regeln (rules.js) mit der gemeinsamen Partie.
import { openPartie } from '../partie.js';
import { rulesFor } from './rules.js';
import { Table } from './ui.js';
import { settings } from './settings.js';

let open = null;
export default {
  settings,
  mount(container, ctx) {
    this.unmount();
    const table = new Table(container, ctx);
    const mine = { table, session: null };
    open = mine;
    mine.session = openPartie(ctx, rulesFor(ctx.host), {
      onView: (v, m) => { if (open === mine) table.show(v, m); },
      onStatus: (x) => { if (open === mine) table.status(x); },
    });
    table.connect(mine.session);
  },
  unmount() {
    if (!open) return;
    const { table, session } = open;
    open = null;
    if (session) session.stop();
    table.destroy();
  },
};

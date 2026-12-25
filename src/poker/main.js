// Verbindet Tisch (ui.js), Regeln (rules.js) und die gemeinsame Spielleitung.
import { openPartie } from '../partie.js';
import { makeRules, patient } from './rules.js';
import { Table } from './ui.js';
import { settings } from './settings.js';

let open = null;
export default {
  settings,
  mount(container, ctx) {
    this.unmount();
    const table = new Table(container, ctx);
    const mine = { table, partie: null };
    open = mine;
    mine.partie = openPartie(ctx, patient(makeRules(), (i) => !!mine.partie && !!mine.partie.standIn && !!mine.partie.standIn(i)), {
      onView: (v, m) => { if (open === mine) table.show(v, m); },
      onStatus: (x) => { if (open === mine) table.status(x); },
    });
    table.connect(mine.partie);
  },
  unmount() {
    if (!open) return;
    const { table, partie } = open;
    open = null;
    if (partie) partie.stop();
    table.destroy();
  },
};

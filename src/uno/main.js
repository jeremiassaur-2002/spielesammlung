// Uno als Spiel der Sammlung: verbindet Tisch (ui.js) und Spielleitung (session.js).
import { openSession } from './session.js';
import { Table } from './ui.js';
import { settings } from './settings.js';

let open = null;
export default {
  settings,
  mount(container, ctx) {
    this.unmount();
    const table = new Table(container, ctx);
    open = { table, session: null };
    const mine = open;
    const session = openSession(ctx, {
      onView: (v) => { if (open === mine) table.show(v); },
      onStatus: (x) => { if (open === mine) table.status(x); },
    });
    open.session = session;
    table.connect(session);
  },
  unmount() {
    if (!open) return;
    const { table, session } = open;
    open = null;
    if (session) session.stop();
    table.destroy();
  },
};

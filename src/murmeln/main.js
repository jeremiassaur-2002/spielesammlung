// Vier Murmeln als Spiel der Sammlung: verbindet Brett (ui.js) und Spielleitung (session.js).
import { openSession } from './session.js';
import { Board } from './ui.js';
import { settings } from './settings.js';

let open = null;
export default {
  settings,
  mount(container, ctx) {
    this.unmount();
    const board = new Board(container, ctx);
    const mine = { board, session: null };
    open = mine;
    // Der Spielleiter liefert den ersten Stand schon beim Öffnen, das Brett bekommt ihn danach.
    let first = null;
    const session = openSession(ctx, {
      onView: (v) => { if (!mine.session) first = v; else if (open === mine) board.show(v); },
      onStatus: (x) => { if (open === mine) board.status(x); },
    });
    mine.session = session;
    board.connect(session);
    if (first) board.show(first);
  },
  unmount() {
    if (!open) return;
    const { board, session } = open;
    open = null;
    session.stop();
    board.destroy();
  },
};

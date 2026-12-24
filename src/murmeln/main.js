// Vier Murmeln als Spiel der Sammlung: verbindet Brett (ui.js), Regeln (rules.js) und die gemeinsame Spielleitung.
import { openPartie } from '../partie.js';
import { rules } from './rules.js';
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
    const session = openPartie(ctx, rules, {
      onView: (...x) => { if (!mine.session) first = x; else if (open === mine) board.show(...x); },
      onStatus: (x) => { if (open === mine) board.status(x); },
    });
    mine.session = session;
    board.connect(session);
    if (first) board.show(...first);
  },
  unmount() {
    if (!open) return;
    const { board, session } = open;
    open = null;
    session.stop();
    board.destroy();
  },
};

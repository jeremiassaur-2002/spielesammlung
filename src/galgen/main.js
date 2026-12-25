// Wörterraten an der Tafel als Spiel der Sammlung: verbindet Regeln, gemeinsame Spielleitung und Tafel (ui.js).
import { openPartie } from '../partie.js';
import { rulesFor } from './rules.js';
import { withBots } from './bots.js';
import { settings } from './settings.js';
import { Board } from './ui.js';

let open = null;
export default {
  settings,
  mount(container, ctx) {
    this.unmount();
    const board = new Board(container, ctx);
    const mine = { board, p: null };
    open = mine;
    mine.p = openPartie(ctx, withBots(rulesFor(ctx.host)), {
      onView: (v, m) => { if (open === mine) board.show(v, m); },
      onStatus: (x) => { if (open === mine) board.status(x); },
    });
    board.connect(mine.p);
  },
  unmount() {
    if (!open) return;
    const { board, p } = open;
    open = null;
    if (p) p.stop();
    board.destroy();
  },
};

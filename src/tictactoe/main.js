// Tic Tac Toe als Spiel der Sammlung: verbindet Regeln (rules.js), gemeinsame Spielleitung (partie.js) und Blatt (ui.js).
import { openPartie } from '../partie.js';
import { rules } from './rules.js';
import { settings } from './settings.js';
import { Sheet } from './ui.js';

let open = null;
export default {
  settings,
  mount(container, ctx) {
    this.unmount();
    const sheet = new Sheet(container, ctx);
    const mine = { sheet, partie: null };
    open = mine;
    // Der Spielleiter liefert den ersten Stand schon beim Öffnen, das Blatt bekommt ihn danach.
    let first = null;
    mine.partie = openPartie(ctx, rules, {
      onView: (v, m) => { if (!mine.partie) first = [v, m]; else if (open === mine) sheet.show(v, m); },
      onStatus: (x) => { if (open === mine) sheet.status(x); },
    });
    sheet.connect(mine.partie);
    if (first) sheet.show(...first);
  },
  unmount() {
    if (!open) return;
    const { sheet, partie } = open;
    open = null;
    if (partie) partie.stop();
    sheet.destroy();
  },
};

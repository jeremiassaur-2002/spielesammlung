// Schiffe als Spiel der Sammlung: verbindet Regeln (rules.js), gemeinsame Spielleitung (partie.js) und Wanne (ui.js).
import { openPartie } from '../partie.js';
import { rules } from './rules.js';
import { settings } from './settings.js';
import { Bath } from './ui.js';

let open = null;
export default {
  settings,
  mount(container, ctx) {
    this.unmount();
    const bath = new Bath(container, ctx);
    const mine = { bath, partie: null };
    open = mine;
    // Der Spielleiter liefert den ersten Stand schon beim Öffnen, die Wanne bekommt ihn danach.
    let first = null;
    mine.partie = openPartie(ctx, rules, {
      onView: (v, m) => { if (!mine.partie) first = [v, m]; else if (open === mine) bath.show(v, m); },
      onStatus: (x) => { if (open === mine) bath.status(x); },
    });
    bath.connect(mine.partie);
    if (first) bath.show(...first);
  },
  unmount() {
    if (!open) return;
    const { bath, partie } = open;
    open = null;
    if (partie) partie.stop();
    bath.destroy();
  },
};

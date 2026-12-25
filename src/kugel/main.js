// Kugelschieber als Spiel der Sammlung: verbindet Regeln (rules.js), gemeinsame Spielleitung (partie.js) und Scholle (ui.js).
import { openPartie } from '../partie.js';
import { rules } from './rules.js';
import { settings } from './settings.js';
import { Floe } from './ui.js';

let open = null;
export default {
  settings,
  mount(container, ctx) {
    this.unmount();
    const floe = new Floe(container, ctx);
    const mine = { floe, partie: null };
    open = mine;
    // Der Spielleiter liefert den ersten Stand schon beim Öffnen, die Scholle bekommt ihn danach.
    let first = null;
    mine.partie = openPartie(ctx, rules, {
      onView: (v, m) => { if (!mine.partie) first = [v, m]; else if (open === mine) floe.show(v, m); },
      onStatus: (x) => { if (open === mine) floe.status(x); },
    });
    floe.connect(mine.partie);
    if (first) floe.show(...first);
  },
  unmount() {
    if (!open) return;
    const { floe, partie } = open;
    open = null;
    if (partie) partie.stop();
    floe.destroy();
  },
};

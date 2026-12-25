// Mühle als Spiel der Sammlung: verbindet Regeln (rules.js), gemeinsame Spielleitung (partie.js) und Mühlstein (ui.js).
import { openPartie } from '../partie.js';
import { rules } from './rules.js';
import { settings } from './settings.js';
import { Millstone } from './ui.js';

let open = null;
export default {
  settings,
  mount(container, ctx) {
    this.unmount();
    const stone = new Millstone(container, ctx);
    const mine = { stone, partie: null };
    open = mine;
    // Der Spielleiter liefert den ersten Stand schon beim Öffnen, der Mühlstein bekommt ihn danach.
    let first = null;
    mine.partie = openPartie(ctx, rules, {
      onView: (v, m) => { if (!mine.partie) first = [v, m]; else if (open === mine) stone.show(v, m); },
      onStatus: (x) => { if (open === mine) stone.status(x); },
    });
    stone.connect(mine.partie);
    if (first) stone.show(...first);
  },
  unmount() {
    if (!open) return;
    const { stone, partie } = open;
    open = null;
    if (partie) partie.stop();
    stone.destroy();
  },
};

// Werwolf in der Sammlung: verbindet Dorf (ui.js), Regeln (rules.js) und gemeinsame Spielleitung.
import { openPartie } from '../partie.js';
import { rulesFor } from './rules.js';
import { settings } from './settings.js';
import { PROBE_NAMEN, probe } from './probe.js';
import { Village } from './ui.js';

let open = null;
export default {
  settings,
  mount(container, ctx) {
    this.unmount();
    let rules = rulesFor(ctx.host); let c = ctx;
    // Nur in der Testfassung und nur, wenn man allein ist: Testspieler füllen das Dorf.
    if (ctx.solo) {
      c = { ...ctx, roster: [...ctx.roster, ...PROBE_NAMEN.map((name, i) => ({ id: 'probe-' + i, name, bot: true }))] };
      rules = { ...rules, bot: probe, think: (s, i, rnd) => (s.phase === 'tag' ? 900 + rnd.int(900) : 200 + rnd.int(500)) };
    }
    const dorf = new Village(container, c);
    const mine = { dorf, p: null };
    open = mine;
    mine.p = openPartie(c, rules, {
      onView: (v, m) => { if (open === mine) dorf.show(v, m); },
      onStatus: (x) => { if (open === mine) dorf.status(x); },
    });
    dorf.connect(mine.p);
  },
  unmount() {
    if (!open) return;
    const { dorf, p } = open;
    open = null;
    if (p) p.stop();
    dorf.destroy();
  },
};

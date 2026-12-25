// Einstellungen im Warteraum (nutzt die Formular-Klassen der App).
import { FLAGS, ROUNDS, TIMERS, normalize } from './config.js';

const btn = (k, v, on, title, sub = '') => `<button type="button" data-k="${k}" data-v="${v}" class="${on ? 'on' : ''}" aria-pressed="${on}"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</button>`;
const TEXT = {
  second: ['Zweite Herz-10 schlägt die erste', 'Nur wenn beide im selben Stich liegen'],
  solos: ['Soli zum Ansagen', 'Damen, Buben, eine Farbe oder ohne Trumpf, allein gegen drei'],
  fuchs: ['Fuchs fangen', 'Ein Punkt für jedes Karo-Ass der anderen'],
  karlchen: ['Karlchen', 'Ein Punkt, wenn ein Kreuz-Bube den letzten Stich holt'],
  doko: ['Volle Stiche', 'Ein Punkt für jeden Stich mit 40 Augen oder mehr'],
  pigs: ['Schweinchen', 'Beide Karo-Asse in einer Hand sind die höchsten Trümpfe'],
  armut: ['Armut', 'Wer höchstens drei Trümpfe hat, darf sie weitergeben'],
  bock: ['Bockrunden', 'Nach besonderen Spielen zählen die nächsten vier doppelt'],
  augen: ['Augen anzeigen', 'Am Tisch steht, wer schon wie viele Augen hat'],
};
const flag = (c, k) => btn(k, 1, c[k], `${TEXT[k][0]}: ${c[k] ? 'an' : 'aus'}`, TEXT[k][1]);

export function formHTML(c) {
  const flags = (l) => `<div class="opts">${l.map((k) => flag(c, k)).join('')}</div>`;
  return `<div class="cfg">
<section><h4>Kartendeck</h4><div class="seg two">${btn('nines', 'mit', c.nines, 'Mit Neunen', '48 Karten, zwölf Stiche')}${btn('nines', 'ohne', !c.nines, 'Ohne Neunen', '40 Karten, zehn Stiche')}</div></section>
<section><h4>Sonderpunkte</h4>${flags(['fuchs', 'karlchen', 'doko'])}</section>
<section><h4>Hausregeln</h4>${flags(['solos', 'second', 'pigs', 'armut', 'bock'])}</section>
<section><h4>Anzeige</h4>${flags(['augen'])}</section>
<section><h4>Spiele</h4><div class="seg four">${ROUNDS.map((n) => btn('rounds', n, c.rounds === n, n || 'Offen')).join('')}</div>${c.rounds ? '' : '<p class="hint">Ihr spielt, bis der Spielleiter die Partie beendet.</p>'}</section>
<section><h4>Zugzeit</h4><div class="seg four">${TIMERS.map((t) => btn('timer', t, c.timer === t, t ? t + ' s' : 'Aus')).join('')}</div>${c.timer ? '<p class="hint">Ist die Zeit um, spielt ein Computer für dich.</p>' : ''}</section>
</div>`;
}

export function applyInput(c, k, v) {
  if (k === 'nines') return normalize({ ...c, nines: v === 'mit' });
  if (k in FLAGS) return normalize({ ...c, [k]: !c[k] });
  return normalize({ ...c, [k]: Number(v) });
}

export const settings = {
  normalize: (raw) => normalize(raw),
  problems: () => [],
  // Kurzform: Deck, Dauer und alles, was von der Voreinstellung abweicht.
  chips(raw) {
    const c = normalize(raw); const off = { solos: 'Ohne Soli', fuchs: 'Ohne Fuchs', karlchen: 'Ohne Karlchen', doko: 'Ohne volle Stiche', augen: 'Augen verdeckt' };
    const other = Object.keys(FLAGS).filter((k) => k !== 'nines' && c[k] !== FLAGS[k]).map((k) => (c[k] ? (k === 'second' ? 'Zweite Herz-10 schlägt' : TEXT[k][0]) : off[k] || `Ohne ${TEXT[k][0]}`));
    return [c.nines ? 'Mit Neunen' : 'Ohne Neunen', ...other, c.rounds ? `${c.rounds} Spiele` : 'Offenes Ende', ...(c.timer ? [`${c.timer} s Zugzeit`] : [])];
  },
  form(el, cfg, onChange) {
    let c = normalize(cfg);
    const draw = () => { el.innerHTML = formHTML(c); };
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-k]');
      if (!b || !el.contains(b)) return;
      const { k, v } = b.dataset;
      c = applyInput(c, k, v);
      draw();
      const again = el.querySelector(`[data-k="${k}"][data-v="${v}"]`);
      if (again) again.focus({ preventScroll: true });
      onChange(c);
    });
    draw();
    onChange(c);
  },
};

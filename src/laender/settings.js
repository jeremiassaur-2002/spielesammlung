// Einstellungen im Warteraum (nutzt die Formular-Klassen der App).
import { rollForm } from '../ui/dice.js';
import { HOLD } from './engine.js';
import { TIMERS, ROUNDS, normalize, problems, chips } from './config.js';

const btn = (k, v, on, title, sub = '') => `<button type="button" data-k="${k}" data-v="${v}" class="${on ? 'on' : ''}" aria-pressed="${on}"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</button>`;

export function formHTML(c) {
  let h = '<div class="cfg">';
  h += `<section><h4>Wer gewinnt?</h4><div class="opts">${btn('ziel', 'auftrag', c.ziel === 'auftrag', 'Geheime Aufträge', 'Jeder bekommt einen eigenen Auftrag, den nur er kennt.')}${btn('ziel', 'alles', c.ziel === 'alles', 'Alles erobern', 'Wer als Letzter noch Gebiete hat. Das dauert viel länger.')}</div></section>`;
  if (c.ziel === 'auftrag') h += `<section><h4>Auftrag geschafft, und dann?</h4><p class="hint">Erst musst du ihn eine Runde lang halten. Alle sehen ihn dann und können dich noch aufhalten.</p><div class="opts">${btn('sieg', 'halten', c.sieg === 'halten', 'Normale Partie', `Ab Runde ${HOLD.halten + 1} zählt ein geschaffter Auftrag sofort.`)}${btn('sieg', 'kurz', c.sieg === 'kurz', 'Kurze Partie', `Schon ab Runde ${HOLD.kurz + 1} zählt er sofort, meist ist dann nach vier oder fünf Runden Schluss.`)}</div></section>`;
  h += `<section><h4>Aktionskarten</h4><div class="opts">${btn('karten', 'um', c.karten, `Aktionskarten: ${c.karten ? 'an' : 'aus'}`, 'Wer in seinem Zug etwas erobert, zieht eine geheime Karte.')}</div></section>`;
  h += `<section><h4>Wer würfelt die Abwehr?</h4><div class="opts">${btn('abwehr', 'auto', c.abwehr === 'auto', 'Automatisch', 'Beide Würfe fallen gleichzeitig, das geht flott.')}${btn('abwehr', 'selbst', c.abwehr === 'selbst', 'Jeder selbst', 'Wer angegriffen wird, würfelt auf seinem Handy.')}</div></section>`;
  h += `<section><h4>Aufstellung</h4><div class="opts">${btn('start', 'selbst', c.start === 'selbst', 'Selbst verteilen', 'Alle stellen gleichzeitig und verdeckt auf.')}${btn('start', 'zufall', c.start === 'zufall', 'Zufällig', 'Es geht sofort los.')}</div></section>`;
  h += `<section><h4>Ende nach Runden</h4><div class="seg four">${ROUNDS.map((n) => btn('runden', n, c.runden === n, n ? String(n) : 'Aus')).join('')}</div><p class="hint">Ist dann niemand fertig, gewinnt, wer die meisten Gebiete hat.</p></section>`;
  h += `<section><h4>Zugzeit</h4><div class="seg four">${TIMERS.map((t) => btn('timer', t, c.timer === t, t ? t + ' s' : 'Aus')).join('')}</div><p class="hint">Gilt für jeden Schritt. Läuft sie ab, macht ein Computer das Nötigste und der Nächste ist dran.</p></section>`;
  return h + '</div>';
}
export function applyInput(c, k, v) {
  // Alles zu erobern kann ewig dauern, deshalb ist dann erst einmal ein Ende eingestellt. Es lässt sich ausschalten.
  if (k === 'ziel' && v !== c.ziel) return normalize({ ...c, ziel: v, runden: v === 'alles' && !c.runden ? 16 : v === 'auftrag' && c.runden === 16 ? 0 : c.runden });
  if (k === 'karten') return normalize({ ...c, karten: !c.karten });
  if (k === 'runden' || k === 'timer') return normalize({ ...c, [k]: Number(v) });
  if (['ziel', 'sieg', 'start', 'abwehr'].includes(k)) return normalize({ ...c, [k]: v });
  return c;
}
export const settings = {
  normalize: (raw) => normalize(raw),
  problems,
  chips,
  form(el, cfg, onChange) {
    let c = normalize(cfg);
    el.innerHTML = '<div></div>';
    const box = el.firstElementChild;
    const draw = () => { box.innerHTML = formHTML(c); };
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
    rollForm(el, c.roll, (roll) => { c = { ...c, roll }; onChange(c); });
    onChange(c);
  },
};

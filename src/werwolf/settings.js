// Einstellungen im Warteraum (Formular-Klassen der App).
import { isSolo } from '../ui/mode.js';
import { NAECHTE, TAGE, extrasOf, normalize, problems } from './config.js';
import { PROBE_NAMEN } from './probe.js';
import { ROLLEN } from './text.js';

const val = (v) => (v === true ? 'ja' : v === false ? 'nein' : String(v));
const seg = (n, k, cur, list) => `<div class="seg ${n}">${list.map(([v, t, small]) => { const on = cur === v; return `<button type="button" data-k="${k}" data-v="${val(v)}" class="${on ? 'on' : ''}" aria-pressed="${on}"><b>${t}</b>${small ? `<small>${small}</small>` : ''}</button>`; }).join('')}</div>`;
const KURZ = { seherin: 'schaut nachts in ein Haus', heiler: 'bewacht nachts ein Haus', hexe: 'rettet einmal, vergiftet einmal', jaeger: 'nimmt beim Sterben jemanden mit', amor: 'macht zwei zum Liebespaar' };

export function formHTML(c) {
  const rolle = (k) => `<button type="button" data-k="${k}" data-v="${c[k] ? 'nein' : 'ja'}" class="${c[k] ? 'on' : ''}" aria-pressed="${c[k]}"><b>${ROLLEN[k].name}</b><small>${KURZ[k]}</small></button>`;
  return `<div class="cfg">
<section><h4>Werwölfe</h4>${seg('five', 'woelfe', c.woelfe, [[0, 'Auto'], [1, 1], [2, 2], [3, 3], [4, 4]])}<p class="hint">Auto: einer bis 6 Spieler, zwei bis 11, drei bis 15, vier zu sechzehnt.</p></section>
<section><h4>Besondere Rollen</h4><div class="seg two">${Object.keys(KURZ).map(rolle).join('')}</div></section>
<section><h4>Der Spielleiter</h4>${seg('two', 'leiter', c.leiter, [['spielt', 'Spielt mit', 'Das Handy erzählt.'], ['erzaehlt', 'Ist Erzähler', 'Sieht alle Rollen, spielt nicht mit.']])}</section>
<section><h4>Wer stirbt</h4>${seg('two', 'zeigen', c.zeigen, [[true, 'Zeigt die Rolle'], [false, 'Rolle bleibt geheim']])}${seg('two', 'tote', c.tote, [['dorf', 'Sieht nur das Dorf', 'So kann niemand etwas verraten.'], ['alles', 'Sieht alle Rollen']])}</section>
<section><h4>Die Seherin erfährt</h4>${seg('two', 'blick', c.blick, [['wolf', 'Werwolf oder nicht'], ['rolle', 'Die genaue Rolle']])}</section>
<section><h4>Abstimmung</h4>${seg('two', 'wahl', c.wahl, [['offen', 'Offen', 'Jeder sieht, wer gegen wen stimmt.'], ['geheim', 'Geheim', 'Ihr seht nur die Zahlen.']])}</section>
<section><h4>Zeit am Tag</h4>${seg('four', 'tag', c.tag, TAGE.map((t) => [t, t ? `${t / 60} min` : 'Ohne']))}<p class="hint">Haben alle gestimmt, geht es sofort weiter.</p></section>
<section><h4>Zeit in der Nacht</h4>${seg('four', 'nacht', c.nacht, NAECHTE.map((t) => [t, `${t} s`]))}</section>
</div>`;
}
export function applyInput(c, k, v) {
  if (k === 'woelfe' || k === 'tag' || k === 'nacht') return normalize({ ...c, [k]: Number(v) });
  return normalize({ ...c, [k]: v === 'ja' ? true : v === 'nein' ? false : v });
}
export const chips = (raw) => {
  const c = normalize(raw);
  return [c.woelfe ? `${c.woelfe} ${c.woelfe === 1 ? 'Werwolf' : 'Werwölfe'}` : 'Werwölfe nach Spielerzahl', ...extrasOf(c).map((k) => ROLLEN[k].name),
    ...(c.leiter === 'erzaehlt' ? ['Spielleiter erzählt'] : []), ...(c.wahl === 'geheim' ? ['Geheime Wahl'] : []), ...(c.zeigen ? [] : ['Rollen bleiben geheim']), ...(c.tote === 'alles' ? ['Tote sehen alles'] : []),
    c.tag ? `${c.tag / 60} min am Tag` : 'Tag ohne Zeitgrenze'];
};

export const settings = {
  normalize: (raw) => normalize(raw),
  // Allein in der Testfassung kommen Testspieler dazu, die der Raum nicht mitzählt.
  problems: (cfg, n) => problems(cfg, isSolo(globalThis) && n <= 5 ? 1 + PROBE_NAMEN.length : n),
  chips,
  form(el, cfg, onChange) {
    let c = normalize(cfg);
    const draw = () => { el.innerHTML = formHTML(c); };
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-k]');
      if (!b) return;
      const { k } = b.dataset; const i = [...el.querySelectorAll(`[data-k="${k}"]`)].indexOf(b);
      c = applyInput(c, k, b.dataset.v);
      draw();
      el.querySelectorAll(`[data-k="${k}"]`)[i]?.focus({ preventScroll: true });
      onChange(c);
    });
    draw();
  },
};

// Bausteine der Oberfläche für Wizard Extreme: Chips, Vorrat, Vorhersage, Rückgabe, Texte.
import { CHIP_COLORS } from '../extreme.js';

export const CHIP_ORDER = ['y', 'b', 'p', 'g', 'r', 'w', 'k'];
export const CHIP_NAMES = { y: 'Gelb', b: 'Blau', p: 'Lila', g: 'Grün', r: 'Rot', w: 'Weiß', k: 'Schwarz' };
const CHIP_ADJ = { y: 'gelben', b: 'blauen', p: 'lila', g: 'grünen', r: 'roten', w: 'weißen', k: 'schwarzen' };
export const EMPTY_DRAFT = Object.freeze({ take: Object.freeze({ y: 0, b: 0, p: 0, g: 0, r: 0 }), steal: Object.freeze([]) });

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Der Schwarze Magier als kleine Figur (Hut, Umhang, Stab).
export const MAGE = '<svg class="mage" viewBox="0 0 24 32" aria-hidden="true"><path d="M12 1 L17 13 H7 Z" fill="#17131f"/><path d="M4 13.4 Q12 10.6 20 13.4 Q12 15.6 4 13.4Z" fill="#17131f"/><path d="M8.6 15 C6 20 5 26 4 31 H20 C19 26 18 20 15.4 15 Z" fill="#17131f"/><circle cx="12" cy="7.6" r="1.1" fill="#e0b050"/><path d="M21 31 L21.6 12" stroke="#5a4528" stroke-width="1.4"/><circle cx="21.6" cy="11" r="1.8" fill="#b38bff"/></svg>';

export const chipHTML = (c) => `<i class="chip c-${c}" title="${CHIP_NAMES[c]}"></i>`;

export function chipsHTML(chips, { magician = false, big = false } = {}) {
  let h = '';
  for (const c of CHIP_ORDER) for (let i = 0; i < (chips[c] || 0); i++) h += chipHTML(c);
  const label = CHIP_ORDER.filter((c) => chips[c]).map((c) => chips[c] + ' ' + CHIP_NAMES[c]).join(', ');
  return `<div class="xchips ${big ? 'big' : ''}" aria-label="${magician ? 'Schwarzer Magier' : label ? 'Chips: ' + label : 'keine Chips'}">${magician ? MAGE : ''}${h}</div>`;
}

export function supplyHTML(supply, magicianFree) {
  return `<div class="xsupply"><span class="cap">Vorrat</span><div class="row">${CHIP_ORDER.map((c) => `<span class="sup ${supply[c] ? '' : 'out'}" data-c="${c}" title="${CHIP_NAMES[c]}: ${supply[c]}">${chipHTML(c)}<b>${supply[c]}</b></span>`).join('')}</div>${magicianFree ? `<span class="free" title="Der Schwarze Magier ist noch frei">${MAGE}</span>` : ''}</div>`;
}

// ---------- Entwurf der eigenen Vorhersage ----------
const stealsOf = (draft, c) => draft.steal.filter((x) => x[0] === c).length;
export const draftCount = (draft, c) => draft.take[c] + stealsOf(draft, c);

// Von wem darf ich diese Farbe noch nehmen? Nur wenn der Vorrat der Farbe leer ist und noch Weiß da ist.
export function stealVictims(L, s, me, draft, c) {
  if (L.supply[c] - draft.take[c] > 0) return [];
  if (L.supply.w - draft.steal.length <= 0) return [];
  return (L.steal[c] || []).filter((v) => v !== me && s.chips[v][c] - draft.steal.filter((x) => x[0] === c && x[1] === v).length > 0);
}

export function addChip(L, s, me, draft, c, from = null) {
  if (from === null) {
    if (L.supply[c] - draft.take[c] <= 0) return draft;
    return { take: { ...draft.take, [c]: draft.take[c] + 1 }, steal: draft.steal.slice() };
  }
  if (!stealVictims(L, s, me, draft, c).includes(from)) return draft;
  return { take: { ...draft.take }, steal: [...draft.steal, [c, from]] };
}

export function removeChip(draft, c) {
  for (let i = draft.steal.length - 1; i >= 0; i--) {
    if (draft.steal[i][0] === c) return { take: { ...draft.take }, steal: draft.steal.filter((_, k) => k !== i) };
  }
  if (draft.take[c] > 0) return { take: { ...draft.take, [c]: draft.take[c] - 1 }, steal: draft.steal.slice() };
  return draft;
}

export const draftAction = (me, draft) => ({ t: 'predict', seat: me, take: { ...draft.take }, steal: draft.steal.map((x) => [x[0], x[1]]) });

function chipList(take, steal) {
  return CHIP_COLORS.map((c) => [c, (take[c] || 0) + steal.filter((x) => x[0] === c).length]).filter(([, k]) => k).map(([c, k]) => `${k} × ${CHIP_NAMES[c]}`);
}

export function predictPanelHTML(s, me, draft, L, name) {
  const total = CHIP_COLORS.reduce((a, c) => a + draftCount(draft, c), 0);
  const rows = CHIP_COLORS.map((c) => {
    const k = draftCount(draft, c);
    const left = L.supply[c] - draft.take[c];
    const victims = stealVictims(L, s, me, draft, c);
    const whites = L.supply.w - draft.steal.length;
    const others = (L.steal[c] || []).length || s.chips.some((x, i) => i !== me && x[c] > 0);
    const info = left > 0 ? `Vorrat ${left}` : victims.length ? 'leer – nehmen von:' : whites <= 0 && others ? 'leer, nicht mehr erhältlich' : 'leer';
    const from = victims.map((v) => `<button type="button" class="from" data-xfrom="${c}:${v}">${esc(name(v))} (${s.chips[v][c] - draft.steal.filter((x) => x[0] === c && x[1] === v).length})</button>`).join('');
    return `<div class="xrow" data-c="${c}"><span class="lbl">${chipHTML(c)}<span><b>${CHIP_NAMES[c]}${c === 'r' ? ' <em>Trumpf</em>' : ''}</b><small class="sup">${info}</small></span></span>`
      + `<button type="button" class="pm" data-xminus="${c}" ${k ? '' : 'disabled'} aria-label="${CHIP_NAMES[c]} weniger">−</button><b class="cnt">${k}</b>`
      + `<button type="button" class="pm" data-xplus="${c}" ${left > 0 ? '' : 'disabled'} aria-label="${CHIP_NAMES[c]} mehr">+</button>`
      + `${from ? `<span class="froms">${from}</span>` : ''}</div>`;
  }).join('');
  const send = total ? 'Vorhersage abgeben: ' + chipList(draft.take, draft.steal).join(', ') : 'Keine Chips nehmen';
  const mage = L.magicianFree
    ? `<button type="button" class="magebtn" data-xmage>${MAGE}<span><b>Schwarzen Magier nehmen</b><small>Du sagst nichts vorher, bekommst für Stiche keine Strafchips und störst die anderen. Am Rundenende zählt der Magier ${s.opts.xLong && s.round > s.numRounds / 2 ? 5 : s.opts.xBase} minus die schwarzen Chips der anderen.</small></span></button>`
    : '<p class="hint">Der Schwarze Magier ist in dieser Runde schon vergeben.</p>';
  return `<h3>Deine Vorhersage</h3><p>Nimm für jeden Stich, den du in einer Farbe machen willst, einen Chip. Weiß zählt später für jeden Stich.</p>
    <div class="xrows">${rows}</div>${mage}<div class="choice"><button type="button" class="wide" data-xsend>${esc(send)}</button></div>`;
}

export function returnPanelHTML(options) {
  return `<h3>Stich gewonnen</h3><p>Welchen Chip gibst du zurück?</p><div class="choice">${options.map((c) => `<button type="button" class="xret" data-xret="${c}">${chipHTML(c)}${c === 'w' ? 'Weiß (Joker)' : CHIP_NAMES[c]}</button>`).join('')}</div>`;
}

// Hinweis-Text zu einem Ereignis; null, wenn es nichts zu sagen gibt.
export function xEventText(e, s, me, name) {
  const du = (seat) => seat === me;
  const v = (seat, a, b) => (du(seat) ? a : b);
  switch (e.e) {
    case 'predict': {
      if (e.magician) return name(e.seat) + v(e.seat, ' nimmst', ' nimmt') + ' den Schwarzen Magier.';
      const list = chipList(e.take || {}, e.steal || []);
      if (!list.length) return name(e.seat) + v(e.seat, ' sagst', ' sagt') + ' keinen Stich vorher.';
      let t = name(e.seat) + v(e.seat, ' sagst', ' sagt') + ' vorher: ' + list.join(', ') + '.';
      for (const [c, from] of e.steal || []) {
        t += ' ' + name(e.seat) + v(e.seat, ' nimmst ', ' nimmt ') + (du(from) ? 'dir' : name(from)) + ' einen ' + CHIP_ADJ[c] + ' Chip ab, ' + (du(from) ? 'du bekommst' : name(from) + ' bekommt') + ' dafür einen weißen.';
      }
      return t;
    }
    case 'trick':
      if (e.choose) return null;
      if (e.mag) return name(e.winner) + v(e.winner, ' hast', ' hat') + ' den Magier und ' + v(e.winner, 'legst', 'legt') + ' den Stich ohne Strafchip beiseite.';
      if (e.ret) return name(e.winner) + v(e.winner, ' gibst', ' gibt') + ' einen ' + CHIP_ADJ[e.ret] + ' Chip zurück.';
      if (e.black) return name(e.winner) + v(e.winner, ' musst', ' muss') + ' einen schwarzen Chip nehmen.';
      if (e.none) return name(e.winner) + v(e.winner, ' hättest', ' hätte') + ' einen schwarzen Chip nehmen müssen, es sind keine mehr da.';
      return null;
    case 'return': return name(e.seat) + v(e.seat, ' gibst', ' gibt') + ' einen ' + CHIP_ADJ[e.chip] + ' Chip zurück.';
    default: return null;
  }
}

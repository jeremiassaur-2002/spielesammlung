// Hauskarten am Tisch: Texte und Panels (rein, ohne DOM).
import { cardName } from '../cards.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const VALUE = { JON: '7½', WOL: '9¾', KOB: '6½', SCH: '11⅞' };

// Überschrift der Farbwahl beim Ausspielen (auch Vampir als Kopie der Trumpfkarte).
export function suitAskTitle(card, st) {
  if (card === 'VAM') return 'Vampir als ' + cardName(st.trumpCard) + (VALUE[st.trumpCard] ? ' (' + VALUE[st.trumpCard] + ')' : '');
  return cardName(card) + (VALUE[card] ? ' (' + VALUE[card] + ')' : '');
}

const vonStichen = (n) => n + (n === 1 ? ' Stich' : ' Stichen');

export function elsterPanelHTML(st, me, L, nm) {
  const who = esc(nm(L.from));
  return `<h3>Elster</h3><p>${who} hat den Stich gewonnen${L.count > 1 ? ', mit der Schatztruhe zählt er doppelt' : ''}. Nimmst du ihn dir? Ausspielen wird trotzdem ${who}.</p>`
    + `<p class="hint">Du hast ${st.tricks[me]} von ${vonStichen(st.bids[me])}.</p>`
    + `<div class="choice"><button type="button" data-elster="1">Stich nehmen${L.count > 1 ? ' (2)' : ''}</button><button type="button" data-elster="0">Liegen lassen</button></div>`;
}

export function dirigentPanelHTML(st, me, L, nm) {
  return `<h3>Dirigent</h3><p>${esc(nm(L.winner))} hat den Stich gewonnen. Wer spielt den nächsten Stich aus?</p>`
    + `<div class="choice">${L.lead.map((i) => `<button type="button" data-lead="${i}"${i === L.winner ? ' class="dflt"' : ''}>${i === me ? 'Ich' : esc(st.players[i].name)}</button>`).join('')}</div>`;
}

// Hinweise (Toasts) zu Ereignissen der Hauskarten.
export function houseEventTexts(e, me, nm) {
  const verb = (s, du, er) => (s === me ? 'Du ' + du : nm(s) + ' ' + er);
  switch (e.e) {
    case 'elster':
      if (e.take) return [`Elster: ${verb(e.seat, 'nimmst', 'nimmt')} den Stich von ${e.from === me ? 'dir' : nm(e.from)}${e.count > 1 ? ' (zählt doppelt)' : ''}.`];
      return [`Elster: ${verb(e.seat, 'lässt', 'lässt')} ${e.from === me ? 'dir' : nm(e.from)} den Stich.`];
    case 'dirigent': return [`Dirigent: ${verb(e.lead, 'spielst', 'spielt')} als Nächstes aus.`];
    case 'oath': return [`Schwur: ${verb(e.seat, 'bekommst', 'bekommt')} in dieser Runde doppelte Punkte.`];
    case 'trick': {
      if (e.bomb) return [];
      const out = [];
      if (e.eis) out.push('Eisblock: In diesem Stich zählte kein Trumpf.');
      if (e.kob) out.push('Kobold: Die niedrigste Karte gewinnt.');
      if (e.count > 1) out.push('Schatztruhe: Der Stich zählt doppelt.');
      if (e.elster !== null && e.elster !== undefined) out.push(`${e.elster === me ? 'Du darfst' : nm(e.elster) + ' darf'} ihn mit der Elster nehmen.`);
      return out.length ? [out.join(' ')] : [];
    }
    default: return [];
  }
}

// Statuszeile, solange ein anderer über Elster oder Dirigent entscheidet.
export function waitingText(phase, who) {
  if (phase === 'elster') return who + ' entscheidet mit der Elster …';
  if (phase === 'dirigent') return who + ' bestimmt, wer ausspielt …';
  return null;
}

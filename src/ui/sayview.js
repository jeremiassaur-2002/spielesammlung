// Reaktionen am Tisch: Blatt zum Senden und Art der Sprechblase (rein, ohne DOM).
import { EMOJIS, MAX_SAY } from '../say.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Verlauf: neueste zuerst, Text immer maskiert.
export function sayLogHTML(log, nm) {
  const recent = log.slice(-8).reverse();
  return recent.length ? `<h4 class="sub">Zuletzt</h4>${recent.map((x) => `<p><b>${esc(nm(x))}</b> ${esc(x.txt)}</p>`).join('')}` : '';
}

// log: [{ seat, txt, mine }], älteste zuerst; nm(x) liefert den Namen.
export function sayFormHTML(log, nm) {
  return '<h3>Reagieren</h3>'
    + `<div class="emos">${EMOJIS.map((e) => `<button type="button" data-emo="${e}" aria-label="${e} schicken">${e}</button>`).join('')}</div>`
    + `<form class="sayform" id="sayForm"><input id="sayInput" type="text" maxlength="${MAX_SAY}" placeholder="Nachricht an alle" autocomplete="off" enterkeyhint="send" aria-label="Nachricht an alle"><button type="submit">Senden</button></form>`
    + `<div class="saylog" id="sayLog">${sayLogHTML(log, nm)}</div>`
    + '<div class="choice"><button type="button" data-sayoff>Reaktionen ausschalten</button><button type="button" data-close>Zurück</button></div>';
}

// Nur Emojis (höchstens drei): große Blase; sonst Textblase.
const PIC = /\p{Extended_Pictographic}/u;
const PART = /[\u200d\ufe0f\u20e3\u{1F3FB}-\u{1F3FF}\u{E0020}-\u{E007F}]/u;
export function bubbleKind(txt) {
  const cps = Array.from(String(txt).replace(/\s/g, ''));
  if (!cps.length) return 'txt';
  let pics = 0;
  for (const c of cps) {
    if (PIC.test(c)) pics++;
    else if (!PART.test(c)) return 'txt';
  }
  return pics >= 1 && pics <= 3 ? 'emo' : 'txt';
}

// Anzeigedauer: Emojis kurz, Text je nach Länge 4–8 s.
export function bubbleMs(kind, txt) {
  if (kind === 'emo') return 3000;
  return Math.min(8000, 4000 + Array.from(String(txt)).length * 50);
}

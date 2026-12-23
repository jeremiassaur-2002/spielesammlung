// Einstellungen der Meme-Runde im Warteraum. Aussehen (cfg, opts, seg) kommt vom Warteraum selbst.
import { normalize, chips, problems, SIEGER, STAPEL_NAMEN, TIPPEN, QUELLEN, ZIELE, ZEITEN } from './config.js';

const SIEGER_TEXT = {
  richter: 'Der Richter wählt den besten Spruch. Wer gewinnt, ist als Nächstes Richter.',
  reihum: 'Der Richter wählt, danach ist der Nächste in der Reihe dran.',
  abstimmung: 'Alle legen und stimmen ab, nur nicht für sich selbst.',
};
const TIPPEN_TEXT = {
  aus: 'Jeder hat 7 Karten.', j2: 'Zweimal im Spiel tippst du selbst statt eine Karte zu legen.', j5: 'Fünfmal im Spiel tippst du selbst.',
  immer: 'Selbst tippen geht in jeder Runde.', nur: 'Ohne Karten, alle schreiben selbst.',
};
const QUELLEN_TEXT = {
  eigene: 'Memes und Fotos, die ihr selbst hochladet.', frei: 'Berühmte Gemälde und alte Fotos, liegen der App bei.',
  imgflip: 'Rund 100 bekannte Vorlagen, geladen von <a href="https://imgflip.com" target="_blank" rel="noopener noreferrer">imgflip.com</a>.',
};

const taste = (k, v, an, titel, text = '') => `<button type="button" class="${an ? 'on' : ''}" data-meme="${k}" data-wert="${v}" aria-pressed="${an}"><b>${titel}</b>${text ? `<small>${text}</small>` : ''}</button>`;

export function formHTML(c) {
  const wahl = (k, namen, texte = {}) => Object.keys(namen).map((v) => taste(k, v, c[k] === v, namen[v], texte[v])).join('');
  const an = (k, namen, texte = {}) => Object.keys(namen).map((v) => taste(k + '.' + v, 'x', c[k][v], namen[v], texte[v])).join('');
  let h = `<section><h4>Wer kürt den Sieger?</h4><div class="opts">${wahl('sieger', SIEGER, SIEGER_TEXT)}</div></section>`;
  if (c.tippen !== 'nur') h += `<section><h4>Sprüche</h4><div class="opts">${an('stapel', STAPEL_NAMEN)}</div></section>`;
  h += `<section><h4>Selbst tippen</h4><div class="opts">${wahl('tippen', TIPPEN, TIPPEN_TEXT)}</div></section>`;
  h += `<section><h4>Bilder</h4><div class="opts">${an('bilder', QUELLEN, QUELLEN_TEXT)}</div></section>`;
  h += `<section><h4>Bilder bis zum Sieg</h4><div class="seg four">${ZIELE.map((z) => taste('ziel', z, c.ziel === z, String(z))).join('')}</div></section>`;
  h += `<section><h4>Zeit zum Legen</h4><div class="seg four">${ZEITEN.map((z) => taste('zeit', z, c.zeit === z, z ? z + ' s' : 'Aus')).join('')}</div></section>`;
  if (c.tippen !== 'nur') h += `<section><h4>Hand tauschen</h4><div class="opts">${taste('tausch', 'x', c.tausch, 'Tauschen erlaubt', '7 neue Karten kosten ein gewonnenes Bild.')}</div></section>`;
  return h;
}

// Ein Tipp im Formular: neue, geprüfte Einstellungen.
export function eingabe(cfg, k, v) {
  const d = normalize(cfg);
  const [a, b] = k.split('.');
  if (b && Object.hasOwn(d, a) && Object.hasOwn(d[a], b)) d[a][b] = !d[a][b];
  else if (k === 'tausch') d.tausch = !d.tausch;
  else if (k === 'ziel' || k === 'zeit') d[k] = Number(v);
  else if (k === 'sieger' || k === 'tippen') d[k] = v;
  return normalize(d);
}

function form(el, cfg, onChange) {
  let c = normalize(cfg);
  const zeichne = () => { el.innerHTML = `<div class="cfg">${formHTML(c)}</div>`; };
  el.onclick = (e) => {
    const t = e.target.closest('[data-meme]');
    if (!t || e.target.closest('a')) return;
    c = eingabe(c, t.dataset.meme, t.dataset.wert);
    const { meme, wert } = t.dataset;
    zeichne();
    el.querySelector(`[data-meme="${meme}"][data-wert="${wert}"]`)?.focus({ preventScroll: true });
    onChange(c);
  };
  zeichne();
}

export default { normalize, chips, problems, form };

// Gezeichnete Spielkarten (französisches Blatt), Rückseiten und der Fächer mit den eigenen Karten.
import { suitOf, rankOf, isJoker, isRed, cardName } from '../deck.js';

const RED = '#cf2140'; const BLACK = '#231a1d';
export const PIPS = {
  h: '<path d="M0 9C-14-1-9-10-4-9q3 0 4 4 1-4 4-4c5-1 10 8-4 18Z"/>',
  r: '<path d="M0-10 8 0 0 10-8 0Z"/>',
  p: '<path d="M0-10C10-1 11 5 5 6 3 6 1 5 1 3l2 7h-6l2-7c0 2-2 3-4 3C-11 5-10-1 0-10Z"/>',
  k: '<circle cy="-5" r="4.5"/><circle cx="-5" cy="2" r="4.5"/><circle cx="5" cy="2" r="4.5"/><path d="M-1 0h2l2 10h-6Z"/>',
};
const FACES = {
  B: (c) => `<path d="M-15 30q0-20 15-20t15 20Z" fill="${c}"/><circle cy="-2" r="11" fill="#f6c79c"/><path d="M-12 2q-3-9 1-13h22q4 4 1 13-3-8-12-8T-12 2Z" fill="#c77a2c"/><path d="M-14-10C-14-22 14-22 14-10Z" fill="${c}"/><path d="M9-18C14-30 22-28 20-20 17-16 13-16 9-18Z" fill="#f2b51c"/>`,
  D: (c) => `<path d="M-15 30q0-20 15-20t15 20Z" fill="${c}"/><circle cy="-2" r="11" fill="#f6c79c"/><path d="M-13 6c-4-20 4-22 13-22s17 2 13 22c-4-2-4-12-13-13-9 1-9 11-13 13Z" fill="#7a3a16"/><path d="M-9-16-7-26-2-19 0-28 2-19 7-26 9-16Z" fill="#f2b51c"/>`,
  K: (c) => `<path d="M-17 30q0-20 17-20t17 20Z" fill="${c}"/><circle cy="-3" r="11" fill="#f6c79c"/><path d="M-11-1q0 16 11 17T11-1Q6 6 0 5T-11-1Z" fill="#8f8f98"/><path d="M-12-11-14-26-6-18 0-28 6-18 14-26 12-11Z" fill="#f2b51c"/>`,
};
const JOKER = '<path d="M-15 0C-16-14-26-16-31-6-34-24-14-32-4-18-2-28 2-28 4-18 14-32 34-24 31-6 26-16 16-14 15 0Z" fill="#c8241c"/><path d="M-4-18C-10-12-8-4-6 0H6C8-4 10-12 4-18 2-26-2-26-4-18Z" fill="#e3b23c"/><circle cy="14" r="12" fill="#f6c79c"/><path d="M-6 17q6 6 12 0" stroke="#231a1d" stroke-width="2.4" fill="none" stroke-linecap="round"/>';

// Inhalt einer Karte als <g>-Teile, Mittelpunkt 0/0, Größe 74 × 106,5.
export function cardParts(c) {
  const col = isJoker(c) ? BLACK : isRed(c) ? RED : BLACK;
  const frame = '<rect x="-37" y="-53" width="74" height="106.5" rx="9" fill="#fff" stroke="#9db8b4" stroke-width="1.5"/>';
  if (isJoker(c)) return `${frame}<text x="-31" y="-31" font-family="Lilita One, Alegreya Sans, sans-serif" font-size="17" fill="${c === 'j1' ? RED : BLACK}">Joker</text><g transform="translate(0 14) scale(.95)">${JOKER}</g>`;
  const v = rankOf(c); const p = PIPS[suitOf(c)];
  return `${frame}<text x="-31" y="-28" font-family="Lilita One, Alegreya Sans, sans-serif" font-size="25" fill="${col}"${v === '10' ? ' textLength="25" lengthAdjust="spacingAndGlyphs"' : ''}>${v}</text><g transform="translate(-22 -13) scale(.8)" fill="${col}">${p}</g>${FACES[v] ? `<g transform="translate(6 16) scale(1.05)">${FACES[v](col)}</g>` : `<g transform="translate(6 18) scale(2.3)" fill="${col}">${p}</g>`}`;
}
// Rückseite: motif ist ein beliebiges SVG-Stück um 0/0 (etwa 40 × 60 groß).
export const backParts = ({ bg = '#0e3d38', edge = '#fff', motif = '<path d="M0-22 14 0 0 22-14 0Z" fill="#f2b51c"/>' } = {}) => `<rect x="-37" y="-53" width="74" height="106.5" rx="9" fill="${edge}" stroke="rgba(0,0,0,.35)" stroke-width="1.5"/><rect x="-31" y="-47" width="62" height="94.5" rx="6" fill="${bg}"/>${motif}`;

const wrap = (g, label) => `<svg class="kt" viewBox="-38 -54 76 108.5" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}>${g}</svg>`;
export const cardSVG = (c) => wrap(cardParts(c), cardName(c));
export const backSVG = (o) => wrap(backParts(o), 'verdeckte Karte');

// Lage der Karten im Fächer: eine Reihe, bei sehr vielen zwei. Von jeder Karte bleiben links mindestens 24 px frei.
export function fanLayout(n, W, { cw = 80, min = 24 } = {}) {
  if (!n) return { cw, ch: cw * 1.43, rows: 0, h: 0, at: [] };
  const w = Math.min(cw, W * 0.24);
  const per = Math.max(1, Math.floor((W - 12 - w) / min) + 1);
  const rows = Math.ceil(n / per);
  const ch = w * 1.43; const at = [];
  for (let r = 0, i = 0; r < rows; r++) {
    const k = Math.floor(n / rows) + (r >= rows - (n % rows) ? 1 : 0);
    const step = k > 1 ? Math.min(w * 0.92, (W - 12 - w) / (k - 1)) : 0;
    for (let j = 0; j < k; j++, i++) {
      const o = j - (k - 1) / 2;
      const bend = k > 1 ? o / ((k - 1) / 2) : 0;
      at.push({ x: W / 2 + o * step - w / 2, y: 16 + r * ch * 0.52 + bend * bend * 6, a: rows > 1 ? 0 : bend * Math.min(6, k), z: i });
    }
  }
  return { cw: w, ch, rows, h: 16 + (rows - 1) * ch * 0.52 + ch + 10, at };
}

// const hand = new Hand(el, { onTap(card) }); hand.update({ cards, picked, playable }); hand.stop();
// picked: angetippte Karten (stehen hoch), playable: Liste der erlaubten Karten oder null (alle normal zeigen).
export class Hand {
  constructor(el, { onTap = () => {}, face = cardSVG, name = cardName, cw = 80 } = {}) {
    Object.assign(this, { el, face, name, cw });
    el.classList.add('kt-hand');
    el.addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (b) onTap(b.dataset.c); });
    this.obs = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => { if (this.w !== el.clientWidth) this.draw(); });
    if (this.obs) this.obs.observe(el);
  }
  update(x) { this.x = x; this.draw(); }
  draw() {
    if (!this.x || !this.el.clientWidth) return;
    const { cards, picked = [], playable = null } = this.x;
    this.w = this.el.clientWidth;
    const L = fanLayout(cards.length, this.w, { cw: this.cw });
    this.el.style.height = Math.max(L.h, this.cw * 1.43 + 26) + 'px';
    // Vorhandene Karten behalten, damit sie weich an ihren neuen Platz rutschen.
    const old = new Map([...this.el.children].map((b) => [b.dataset.c, b]));
    cards.forEach((c, i) => {
      let b = old.get(c);
      old.delete(c);
      if (!b) { b = document.createElement('button'); b.type = 'button'; b.dataset.c = c; b.innerHTML = this.face(c); b.setAttribute('aria-label', this.name(c)); this.el.appendChild(b); }
      const p = L.at[i]; const up = picked.includes(c);
      b.className = (up ? 'up' : '') + (playable && !playable.includes(c) ? ' no' : '');
      b.setAttribute('aria-pressed', up);
      Object.assign(b.style, { width: r1(L.cw) + 'px', height: r1(L.ch) + 'px', transform: `translate(${r1(p.x)}px, ${r1(p.y - (up ? 14 : 0))}px) rotate(${r1(p.a)}deg)`, zIndex: p.z });
    });
    for (const b of old.values()) b.remove();
  }
  stop() { if (this.obs) this.obs.disconnect(); }
}
const r1 = (x) => Math.round(x * 10) / 10;

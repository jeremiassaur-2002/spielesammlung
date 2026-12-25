// Kugelschieber: Zeichnungen. Zwei eigene Ansichten: bunt am Abend und schwarz-weiß wie ein Druck mit der Walze.
// Die Farben stehen in kugel.css, hier stehen nur die Formen.
import { N, RING, STARTS, startCells } from './scholle.js';
import { spot } from './wahl.js';

export const T = 41; // Abstand zweier Felder
export const W = 392; export const H = 380;
export const VIEW = `${-W / 2} -180 ${W} ${H}`;
const r1 = (x) => Math.round(x * 10) / 10;
export const at = (c, flip) => { const p = spot(flip ? N - 1 - c : c); return { x: r1(p.x * T), y: r1(p.y * T) }; };

// ---------- Tiere ----------
const EYES = (x, y, r) => `<circle cx="${-x}" cy="${y}" r="${r}"/><circle cx="${x}" cy="${y}" r="${r}"/>`;
const LOOKS = {
  bunt: [
    `<circle r="18.5" fill="#1d2f5c"/><path d="M0-7C-5-14-15-10-14 0-13 9-6 14 0 14S13 9 14 0C15-10 5-14 0-7Z" fill="#fff"/><g fill="#0e1730">${EYES(6, -2, 2.6)}</g><path d="M-5 3.5Q0 1 5 3.5L0 10Z" fill="#ff9d1e"/>`,
    `<circle r="18.5" fill="#8a4b2f"/><path d="M-6 7v10.5q3 3 4-1V8ZM6 7v10.5q-3 3-4-1V8Z" fill="#fff" stroke="#4a2414" stroke-width="1.2"/><g fill="#e2b48c"><ellipse cx="-5" cy="5" rx="7.5" ry="6"/><ellipse cx="5" cy="5" rx="7.5" ry="6"/></g><ellipse rx="3.6" ry="2.4" fill="#4a2414"/><g fill="#1f0f08">${EYES(7.5, -6, 2.5)}</g><g fill="#8a4b2f">${EYES(7, 5, 1)}${EYES(4, 7.5, 1)}</g>`,
  ],
  // Der Pinguin ist fast ganz schwarz und mit weißen Schnitten gezeichnet, das Walross weiß mit schwarzen Strichen.
  sw: [
    `<circle r="18.5" fill="#111"/><path d="M0-4C-4-11-13-8-12 1-11 9-5 13 0 13S11 9 12 1C13-8 4-11 0-4Z" fill="#fff"/><g fill="#111">${EYES(5.5, 0, 2.4)}<path d="M-4.5 4.5Q0 2.5 4.5 4.5L0 10.5Z"/></g><path d="M-6-15q6-3 12 0M-9-12.500q9-4 18 0" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round"/>`,
    `<circle r="17.4" fill="#fff" stroke="#111" stroke-width="2.4"/><path d="M-11-10q3-3 6-3.500M11-10q-3-3-6-3.500M-14.500-3l3 1.500M14.500-3l-3 1.500" fill="none" stroke="#111" stroke-width="1.500" stroke-linecap="round"/><path d="M-6 8v9.500q3 3 4-1V9ZM6 8v9.500q-3 3-4-1V9Z" fill="#fff" stroke="#111" stroke-width="1.6"/><g fill="#fff" stroke="#111" stroke-width="1.8"><ellipse cx="-5.2" cy="5" rx="6.6" ry="5.4"/><ellipse cx="5.2" cy="5" rx="6.6" ry="5.4"/></g><g fill="#111"><ellipse rx="4" ry="2.8"/>${EYES(7.5, -6, 2.5)}${EYES(6.8, 4.5, 1)}${EYES(4, 7, 1)}</g>`,
  ],
};
export const animal = (seat, look) => LOOKS[look][seat];
export const icon = (seat, look, cls = '') => `<svg class="${cls}" viewBox="-20 -20 40 40" aria-hidden="true">${animal(seat, look)}</svg>`;

// ---------- Scholle ----------
// Umriss: Sechseck mit gebrochener Kante, passend zur Größe
export function outline(size, dy = 0, grow = 0) {
  const R = size * T + 31 + grow;
  const corners = Array.from({ length: 6 }, (_, i) => { const a = (Math.PI / 3) * i; return [Math.cos(a) * R, Math.sin(a) * R]; });
  const parts = Math.max(2, size + 1);
  const pts = corners.flatMap((p, i) => {
    const q = corners[(i + 1) % 6];
    return Array.from({ length: parts }, (_, k) => {
      const t = k / parts; const z = k === 0 ? -5 : [5, -1, 6, 1][(k - 1 + i) % 4];
      const x = p[0] + (q[0] - p[0]) * t; const y = p[1] + (q[1] - p[1]) * t; const d = Math.hypot(x, y);
      return `${r1(x + (x / d) * z)} ${r1(y + (y / d) * z + dy)}`;
    });
  });
  return `M${pts.join('L')}Z`;
}
export const floeSVG = (size) => `<path class="edge" d="${outline(size, 13)}"/><path class="ice" d="${outline(size)}"/>${RING.map((r, c) => {
  if (r > size) return '';
  const { x, y } = at(c, false);
  return `<circle class="pit" cx="${x}" cy="${y}" r="17"/><path class="lip" d="M${x - 14} ${y - 6}a15 15 0 0 1 28 0"/>`;
}).join('')}`;
// Risse zwischen dem äußeren Ring und dem Rest. k von 0 bis 1: wie weit sie schon sind.
export function cracks(size, k) {
  const R = (size - 0.5) * T; const n = size * 5; let main = ''; let side = '';
  const jag = (i) => ((i * 37 + 11) % 13) / 13 - 0.5; // immer dieselben Zacken
  for (let e = 0; e < 6; e++) {
    const p = [0, 1].map((j) => { const a = (Math.PI / 3) * (e + j); return [Math.cos(a) * R, Math.sin(a) * R]; });
    // Je weiter, desto länger reißt jede Seite auf, von einer Stelle nach beiden Richtungen.
    const mid = Math.round(n * (0.3 + 0.4 * (jag(e) + 0.5))); const reach = Math.ceil(n * (0.18 + 0.82 * k));
    const from = Math.max(0, mid - reach); const to = Math.min(n, mid + reach);
    for (let i = from; i <= to; i++) {
      const t = i / n; const f = i === 0 || i === n ? 1 : 1 + (jag(i + e * 7) * 15) / R;
      const x = r1((p[0][0] + (p[1][0] - p[0][0]) * t) * f); const y = r1((p[0][1] + (p[1][1] - p[0][1]) * t) * f);
      main += `${i === from ? 'M' : 'L'}${x} ${y}`;
      if (i % 3 === e % 3 && i > from && i < to) { const g = i % 2 ? 1.12 : 0.9; side += `M${x} ${y}L${r1(x * g + jag(i) * 12)} ${r1(y * g - jag(i) * 12)}`; }
    }
  }
  return `<path class="crack" d="${main}" style="stroke-width:${r1(2 + 3 * k)}"/><path class="crack" d="${side}" style="stroke-width:${r1(1 + 1.5 * k)}"/>`;
}
// Ein Eisbrocken für jedes Feld, das abbricht
export const chunk = (c, flip, i) => {
  const { x, y } = at(c, flip);
  const pts = Array.from({ length: 6 }, (_, k) => { const a = (Math.PI / 3) * k + Math.PI / 6; const r = 21 + ((i * 7 + k * 5) % 4); return `${r1(Math.cos(a) * r)} ${r1(Math.sin(a) * r)}`; });
  return `<g style="transform:translate(${x}px,${y}px)"><path class="ice" d="M${pts.join('L')}Z"/></g>`;
};
const WAVES = '<path d="M-188-140q14-8 28 0t28 0M134-158q12-8 24 0t24 0M-190 172q14-8 28 0t28 0M120 184q14-8 28 0t28 0M-176-106q10-6 20 0M150 126q10-6 20 0"/>';
export const boardSVG = () => `<svg viewBox="${VIEW}" aria-hidden="true"><g class="waves">${WAVES}</g><g class="floe"></g><g class="crk"></g><g class="chunks"></g><g class="trail"></g><g class="pick"></g><g class="balls"></g><g class="arrows"></g><g class="spray"></g></svg>`;

// Band unter einer Reihe von Feldern
export const band = (group, flip, cls) => {
  const p = [...group].sort((a, b) => a - b).map((c) => at(c, flip));
  const a = p[0]; const b = p[p.length - 1];
  return `<path class="${cls} b2" d="M${a.x} ${a.y}L${b.x + 0.01} ${b.y}"/><path class="${cls}" d="M${a.x} ${a.y}L${b.x + 0.01} ${b.y}"/>`;
};
// Pfeil neben der vordersten Kugel, mit Kerbe: Ein gleichseitiges Dreieck zeigt nach drei Seiten zugleich. deg zeigt in die Richtung auf dem Bildschirm
export const arrow = (c, flip, dir, on) => {
  const { x, y } = at(c, flip); const deg = ((dir * 60) + (flip ? 180 : 0)) % 360; const a = (deg * Math.PI) / 180; const d = on ? 36 : 32;
  return `<g transform="translate(${r1(x + Math.cos(a) * d)} ${r1(y + Math.sin(a) * d)}) rotate(${deg})"><path class="ar${on ? ' on' : ''}" d="${on ? 'M-13-13 13 0-13 13-6 0Z' : 'M-8-9 11 0-8 9-4 0Z'}"/></g>`;
};
export const spray = (x, y) => `<g class="drops" style="transform:translate(${r1(x)}px,${r1(y)}px)"><ellipse rx="24" ry="8"/>${[[-24, -14], [-12, -24], [2, -28], [15, -22], [26, -12]].map(([dx, dy], i) => `<circle r="${3.5 - (i % 2)}" style="--dx:${dx}px;--dy:${dy}px"/>`).join('')}</g>`;

// Leere und gefüllte Plätze unter dem Namen
export const slots = (n, goal, victim, look) => `<svg class="sl" viewBox="0 0 ${goal * 25} 24" aria-hidden="true">${Array.from({ length: goal }, (_, i) => (i < n ? `<g transform="translate(${12.5 + i * 25} 12) scale(.58)">${animal(victim, look)}</g>` : `<circle class="hole" cx="${12.5 + i * 25}" cy="12" r="9"/>`)).join('')}</svg>`;

// Kleines Bild einer Aufstellung für die Einstellungen
export const startIcon = (id) => {
  const cells = STARTS.includes(id) ? startCells(id) : null;
  return `<svg class="st" viewBox="-190 -172 380 344" aria-hidden="true">${RING.map((_, c) => { const { x, y } = at(c, false); const s = cells ? cells[c] : null; return `<circle cx="${x}" cy="${y}" r="${s === null ? 9 : 19}" class="s${s === null ? 'x' : s}"/>`; }).join('')}${cells ? '' : '<text y="62" text-anchor="middle">?</text>'}</svg>`;
};

export const ICON = {
  menu: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
};

// Gemeinsame Bausteine aller Kartendesigns. Karte: viewBox 0 0 100 140.
// Eigene Motive – keine Nachbildung fremder Kartengrafiken.

const f = (x) => (Math.round(x * 100) / 100).toString();

// Farbsymbole im Feld −10…10: Blau Tropfen, Rot Flamme, Grün Blatt, Gelb Sonne, Lila Mond.
function sunPath() {
  let d = '';
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 - Math.PI / 2;
    const p = (r, da) => `${f(Math.cos(a + da) * r)} ${f(Math.sin(a + da) * r)}`;
    d += `M${p(5.6, -0.2)} L${p(10, 0)} L${p(5.6, 0.2)}Z`;
  }
  return d + 'M0 -5.6 A5.6 5.6 0 1 1 0 5.6 A5.6 5.6 0 1 1 0 -5.6Z';
}
export const GLYPH = {
  b: 'M0 -10 C4 -4 7 0 7 3.5 A7 7 0 0 1 -7 3.5 C-7 0 -4 -4 0 -10Z',
  r: 'M0 -10 C2 -6 7 -3 6 3 C5.5 7 2.5 9.5 0 9.5 C-3 9.5 -6.5 7 -6.5 2.5 C-6.5 -1 -4 -2.5 -3.2 -6 C-1.5 -3.5 -0.8 -2.5 -0.5 -1 C1 -4 0.5 -7 0 -10Z',
  g: 'M0 -10 C7 -6 8 2 0 10 C-8 2 -7 -6 0 -10Z',
  y: sunPath(),
  p: 'M2.5 -9.6 A9.8 9.8 0 1 0 9.6 3.2 A7.6 7.6 0 1 1 2.5 -9.6Z',
};
// feine Zeichnung im Symbol (Blattader, Glanzpunkt), Farbe wählt das Design
export const GLYPH_DETAIL = {
  b: 'M-3.2 3.6 A3.4 3.4 0 0 0 -0.6 6.4',
  r: 'M0 1.5 C1.8 3 1.6 6 0 7.2 C-1.6 6 -1.8 3 0 1.5Z',
  g: 'M0 -7 V8 M0 -1 L3 -4 M0 3 L-3 0',
  y: 'M0 -2.8 A2.8 2.8 0 1 1 0 2.8 A2.8 2.8 0 1 1 0 -2.8Z',
  p: 'M-5.5 -1 l1 -2.2 l1 2.2 l2.2 1 l-2.2 1 l-1 2.2 l-1 -2.2 l-2.2 -1Z',
};

export function glyph(suit, cx, cy, r, attrs, rot = 0) {
  return `<path transform="translate(${f(cx)} ${f(cy)})${rot ? ` rotate(${rot})` : ''} scale(${f(r / 10)})" d="${GLYPH[suit]}" ${attrs}/>`;
}
export function glyphDetail(suit, cx, cy, r, attrs, rot = 0) {
  return `<path transform="translate(${f(cx)} ${f(cy)})${rot ? ` rotate(${rot})` : ''} scale(${f(r / 10)})" d="${GLYPH_DETAIL[suit]}" ${attrs}/>`;
}

// Anordnung der Bilder wie bei Spielkarten (x, y); untere Hälfte steht auf dem Kopf.
export const PIPS = {
  1: [[50, 70]],
  2: [[50, 34], [50, 106]],
  3: [[50, 34], [50, 70], [50, 106]],
  4: [[32, 34], [68, 34], [32, 106], [68, 106]],
  5: [[32, 34], [68, 34], [50, 70], [32, 106], [68, 106]],
  6: [[32, 34], [68, 34], [32, 70], [68, 70], [32, 106], [68, 106]],
  7: [[32, 34], [68, 34], [50, 52], [32, 70], [68, 70], [32, 106], [68, 106]],
  8: [[32, 34], [68, 34], [50, 52], [32, 70], [68, 70], [50, 88], [32, 106], [68, 106]],
  9: [[32, 34], [68, 34], [32, 58], [68, 58], [50, 70], [32, 82], [68, 82], [32, 106], [68, 106]],
  10: [[32, 34], [68, 34], [50, 46], [32, 58], [68, 58], [32, 82], [68, 82], [50, 94], [32, 106], [68, 106]],
};

// pip(x, y, r, rot) liefert das Bild in der Gestaltung des Designs.
export function pipsLayer(value, pip) {
  if (value === 1) return pip(50, 70, 21, 0);
  return (PIPS[value] || []).map(([x, y]) => pip(x, y, 8.4, y > 70 ? 180 : 0)).join('');
}

// Eckzeichen oben links und (gedreht) unten rechts.
export function corners(label, { fill, font = 'Cinzel, Georgia, serif', weight = 700, extra = '', glyphFn = null, stroke = '', fs: size = 0 }) {
  const len = String(label).length;
  const fs = size || (len >= 2 ? (String(label).includes('½') || String(label).includes('¾') ? 15 : 19) : 23);
  const one = `<text x="13" y="${len >= 2 ? 25 : 27}" text-anchor="middle" font-family="${font}" font-weight="${weight}" font-size="${fs}" ${len >= 2 && !/[½¾]/.test(label) ? 'letter-spacing="-1.2"' : ''} fill="${fill}" ${stroke}>${label}</text>${glyphFn ? glyphFn(13, 37) : ''}${extra}`;
  return `<g>${one}</g><g transform="rotate(180 50 70)">${one}</g>`;
}

export function star(cx, cy, r, fill, attrs = '') {
  let d = '';
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    d += (i ? 'L' : 'M') + f(cx + Math.cos(a) * rr) + ' ' + f(cy + Math.sin(a) * rr);
  }
  return `<path d="${d}Z" fill="${fill}" ${attrs}/>`;
}

export const SPECIAL_KEYS = ['Z', 'N', 'DRA', 'FEE', 'WER', 'JON', 'BOM', 'WOL', 'GES', 'VAM', 'HEX'];
export const SPECIAL_LABEL = { Z: 'Z', N: 'N', DRA: 'D', FEE: 'F', WER: 'W', JON: '7½', BOM: 'B', WOL: '9¾', GES: 'G', VAM: 'V', HEX: 'H' };
export const SPECIAL_NAME = { Z: 'ZAUBERER', N: 'NARR', DRA: 'DRACHE', FEE: 'FEE', WER: 'WERWOLF', JON: 'JONGLEUR', BOM: 'BOMBE', WOL: 'WOLKE', GES: 'GESTALTENWANDLER', VAM: 'VAMPIR', HEX: 'HEXE' };

export function specialKey(info, id) {
  if (info.type === 'wiz') return 'Z';
  if (info.type === 'narr') return 'N';
  return id;
}

// Namensband unten in der Mitte.
export function nameBand(key, { fill, bg = 'none', stroke = 'none', font = 'Cinzel, Georgia, serif', y = 118 }) {
  const name = SPECIAL_NAME[key];
  const long = name.length > 10;
  const w = Math.min(56, 10 + name.length * (long ? 3.2 : 5.2));
  return `${bg !== 'none' ? `<rect x="${f(50 - w / 2)}" y="${y - 8}" width="${f(w)}" height="12" rx="6" fill="${bg}" stroke="${stroke}" stroke-width=".8"/>` : ''}<text x="50" y="${y + 0.6}" text-anchor="middle" font-family="${font}" font-weight="700" font-size="${long ? 4.6 : name.length > 8 ? 6.4 : 7.2}" letter-spacing="${long ? 0.1 : 0.6}" fill="${fill}">${name}</text>`;
}

// Sonderkarten-Motive im Feld x 18…82, y 30…100. c: { ink, a1, a2, a3, light } – einfarbige Designs geben überall dieselbe Farbe.
export function emblem(key, c) {
  const ink = c.ink;
  const a1 = c.a1 || ink; const a2 = c.a2 || ink; const a3 = c.a3 || ink; const lt = c.light || '#fff';
  switch (key) {
    case 'Z': return `<path d="M50 36 L64 86 H36 Z" fill="${ink}"/><path d="M28 88 Q50 79 72 88 Q50 95 28 88Z" fill="${ink}"/><circle cx="50" cy="33" r="3.2" fill="${a1}"/>`
      + star(44, 60, 3.6, lt, 'opacity=".9"') + star(55, 73, 2.7, lt, 'opacity=".8"') + star(27, 50, 3, a1) + star(74, 54, 2.4, a1) + star(70, 38, 3.2, a1) + star(31, 70, 1.8, a1);
    case 'N': return `<path d="M50 52 C42 42 30 40 23 51 C32 51 39 56 42 65 Z" fill="${a1}"/><path d="M50 52 C58 42 70 40 77 51 C68 51 61 56 58 65 Z" fill="${a2}"/><path d="M42 65 Q50 47 58 65 Q50 69 42 65Z" fill="${a3}"/><circle cx="23" cy="52" r="3.4" fill="${a3}"/><circle cx="77" cy="52" r="3.4" fill="${a3}"/><circle cx="50" cy="46" r="2.6" fill="${a3}"/><path d="M37 69 Q50 79 63 69 L61 77 Q50 85 39 77Z" fill="${ink}"/><circle cx="44.5" cy="73" r="1.4" fill="${lt}"/><circle cx="55.5" cy="73" r="1.4" fill="${lt}"/>`;
    case 'DRA': return `<path d="M24 84 C26 64 40 52 56 52 C49 46 49 37 58 32 C60 41 67 43 74 43 C67 50 67 56 74 63 C63 60 59 65 57 74 C52 67 44 67 40 73 C35 78 30 81 24 84Z" fill="${ink}"/><path d="M58 32 L55 24 L62 30 Z M66 41 L70 33 L71 42 Z" fill="${ink}"/><circle cx="62.5" cy="41" r="1.9" fill="${a2}"/><path d="M74 45 C82 41 87 46 90 39 C88 51 80 51 74 49Z" fill="${a1}"/><path d="M76 46 C82 45 85 47 87 44" stroke="${a2}" stroke-width="1" fill="none"/>`;
    case 'FEE': return `<ellipse cx="37" cy="55" rx="12" ry="18" transform="rotate(-25 37 55)" fill="${a1}" opacity=".45"/><ellipse cx="63" cy="55" rx="12" ry="18" transform="rotate(25 63 55)" fill="${a1}" opacity=".45"/><ellipse cx="40" cy="75" rx="7" ry="11" transform="rotate(-35 40 75)" fill="${a1}" opacity=".6"/><ellipse cx="60" cy="75" rx="7" ry="11" transform="rotate(35 60 75)" fill="${a1}" opacity=".6"/><rect x="48" y="52" width="4" height="30" rx="2" fill="${ink}"/><circle cx="50" cy="49" r="3.6" fill="${ink}"/>` + star(50, 38, 4.4, a2) + star(32, 36, 1.8, a2) + star(69, 33, 1.6, a2);
    case 'WER': return `<circle cx="50" cy="58" r="21" fill="${a1}"/><circle cx="43" cy="51" r="3.2" fill="${a2}" opacity=".55"/><circle cx="57" cy="64" r="4.4" fill="${a2}" opacity=".55"/><circle cx="58" cy="49" r="2" fill="${a2}" opacity=".55"/><path d="M34 78 L47 40 M43 81 L56 43 M52 83 L65 47" stroke="${ink}" stroke-width="3.4" stroke-linecap="round"/>`;
    case 'JON': return `<path d="M30 64 Q50 16 70 64" stroke="${ink}" stroke-width="1.3" stroke-dasharray="2 3" fill="none"/><circle cx="31" cy="60" r="7" fill="${a1}"/><circle cx="50" cy="36" r="7" fill="${a2}"/><circle cx="69" cy="60" r="7" fill="${a3}"/><circle cx="29" cy="58" r="2" fill="${lt}" opacity=".6"/><circle cx="48" cy="34" r="2" fill="${lt}" opacity=".6"/><circle cx="67" cy="58" r="2" fill="${lt}" opacity=".6"/>`
      + `<circle cx="50" cy="73" r="6.5" fill="${ink}"/><path d="M36 100 Q37 84 50 83 Q63 84 64 100 Z" fill="${ink}"/><path d="M41 88 L32 71 M59 88 L68 71" stroke="${ink}" stroke-width="3.4" stroke-linecap="round"/>`;
    case 'BOM': return `<circle cx="47" cy="66" r="18" fill="${ink}"/><circle cx="40" cy="59" r="4.5" fill="${lt}" opacity=".35"/><rect x="53" y="44" width="10" height="8" rx="2" transform="rotate(30 58 48)" fill="${ink}"/><path d="M62 44 Q66 35 73 35" stroke="${a1}" stroke-width="2" fill="none"/>` + star(75, 33, 6, a2) + star(75, 33, 2.4, lt);
    case 'WOL': return `<path d="M28 68 A11 11 0 0 1 34 48 A15 15 0 0 1 63 43 A12 12 0 0 1 74 66 Z" fill="${ink}"/><path d="M51 67 L45 80 H53 L47 93" stroke="${a1}" stroke-width="3.2" fill="none" stroke-linejoin="round" stroke-linecap="round"/><path d="M36 74 l-2 6 M64 73 l-2 6" stroke="${a2}" stroke-width="1.6" stroke-linecap="round"/>`;
    case 'GES': return `<path d="M50 38 A24 24 0 0 0 50 86 Z" fill="${a1}"/><path d="M50 38 A24 24 0 0 1 50 86 Z" fill="${a2}"/>` + star(40, 57, 3.6, a3) + `<circle cx="60" cy="57" r="3.2" fill="${lt}"/><path d="M41 72 Q50 79 59 72" stroke="${lt}" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M50 30 V36 M50 88 V94" stroke="${ink}" stroke-width="1.5"/>`;
    case 'VAM': return `<path d="M50 52 C46 45 39 45 35 49 C29 44 20 47 16 56 C25 56 27 60 29 67 C33 62 40 62 44 67 C46 63 48 61 50 61 C52 61 54 63 56 67 C60 62 67 62 71 67 C73 60 75 56 84 56 C80 47 71 44 65 49 C61 45 54 45 50 52Z" fill="${ink}"/><path d="M46 61 L47.6 67.5 L49 61 M51 61 L52.4 67.5 L54 61" stroke="${lt}" stroke-width="1.3" fill="none"/><circle cx="50" cy="84" r="8" fill="${a1}" opacity=".85"/>`;
    case 'HEX': return `<path d="M50 30 L61 63 H39 Z" fill="${ink}"/><path d="M26 65 Q50 56 74 65 Q50 72 26 65Z" fill="${ink}"/><rect x="40" y="59" width="20" height="4" fill="${a1}"/><path d="M28 88 L72 74" stroke="${a2}" stroke-width="3.2" stroke-linecap="round"/><path d="M67 72 L82 67 L80 76 Z" fill="${a3}"/>` + star(70, 36, 2.6, a3) + star(30, 42, 2, a3);
    default: return '';
  }
}


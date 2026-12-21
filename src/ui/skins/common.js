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
  const frac = /[½¾⅞]/.test(String(label));
  const fs = size || (len >= 2 ? (frac ? (len >= 3 ? 12 : 15) : 19) : 23);
  const one = `<text x="13" y="${len >= 2 ? 25 : 27}" text-anchor="middle" font-family="${font}" font-weight="${weight}" font-size="${fs}" ${len >= 2 && !frac ? 'letter-spacing="-1.2"' : ''} fill="${fill}" ${stroke}>${label}</text>${glyphFn ? glyphFn(13, 37) : ''}${extra}`;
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

export const SPECIAL_KEYS = ['Z', 'N', 'DRA', 'FEE', 'WER', 'JON', 'BOM', 'WOL', 'GES', 'VAM', 'HEX', 'EIS', 'KOB', 'SCH', 'ELS', 'SWR', 'DIR'];
export const SPECIAL_LABEL = {
  Z: 'Z', N: 'N', DRA: 'D', FEE: 'F', WER: 'W', JON: '7½', BOM: 'B', WOL: '9¾', GES: 'G', VAM: 'V', HEX: 'H',
  EIS: 'Ei', KOB: '6½', SCH: '11⅞', ELS: 'El', SWR: 'S', DIR: 'Di',
};
export const SPECIAL_NAME = {
  Z: 'ZAUBERER', N: 'NARR', DRA: 'DRACHE', FEE: 'FEE', WER: 'WERWOLF', JON: 'JONGLEUR', BOM: 'BOMBE', WOL: 'WOLKE', GES: 'GESTALTENWANDLER', VAM: 'VAMPIR', HEX: 'HEXE',
  EIS: 'EISBLOCK', KOB: 'KOBOLD', SCH: 'SCHATZTRUHE', ELS: 'ELSTER', SWR: 'SCHWUR', DIR: 'DIRIGENT',
};

// Schneeflocke (sechs Arme mit kleinen Zweigen) als Linienzeichnung.
export function flake(cx, cy, r, color, w = 1.2) {
  let d = '';
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 - Math.PI / 2;
    d += `M${f(cx)} ${f(cy)} L${f(cx + Math.cos(a) * r)} ${f(cy + Math.sin(a) * r)}`;
    const ex = cx + Math.cos(a) * r * 0.58; const ey = cy + Math.sin(a) * r * 0.58;
    for (const s of [-1, 1]) d += `M${f(ex)} ${f(ey)} L${f(ex + Math.cos(a + s * 0.75) * r * 0.34)} ${f(ey + Math.sin(a + s * 0.75) * r * 0.34)}`;
  }
  return `<path d="${d}" stroke="${color}" stroke-width="${w}" stroke-linecap="round" fill="none"/>`;
}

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
    // Hauskarten
    case 'EIS': return `<path d="M27 52 L50 64 V90 L27 78 Z" fill="${ink}"/><path d="M50 64 L73 52 V78 L50 90 Z" fill="${a2}"/><path d="M50 40 L73 52 L50 64 L27 52 Z" fill="${a1}" stroke="${ink}" stroke-width=".8" stroke-linejoin="round"/>`
      + `<path d="M34 52 L50 43.8 M40 55.2 L53 48.6" stroke="${lt}" stroke-width="1.4" stroke-linecap="round" opacity=".85"/><path d="M31.5 62 V72 M35.5 64.4 V70" stroke="${lt}" stroke-width="1.2" stroke-linecap="round" opacity=".5"/>`
      + `<path d="M56 87 V93 M62.5 83.6 V91.5 M68.5 80.5 V85.5" stroke="${a2}" stroke-width="1.8" stroke-linecap="round"/>` + flake(74, 35, 6.4, a3, 1.3) + flake(26, 39, 4.2, a3, 1.1);
    case 'KOB': return `<path d="M38.5 51 C41 37 50 27 63.5 25.5 C58.5 31.5 58.5 39 62 51 Z" fill="${a1}"/><circle cx="64" cy="25.5" r="3.1" fill="${a3}"/>`
      + `<path d="M39 59 L19 49 L37.5 68 Z M61 59 L81 49 L62.5 68 Z" fill="${ink}"/><ellipse cx="50" cy="61.5" rx="13.5" ry="12.5" fill="${ink}"/>`
      + `<path d="M35.5 51.5 Q50 46 64.5 51.5 L64 55 Q50 50 36 55 Z" fill="${a2}"/>`
      + `<circle cx="44.5" cy="60" r="2.1" fill="${lt}"/><circle cx="55.5" cy="60" r="2.1" fill="${lt}"/><path d="M42.5 66.5 Q50 73 57.5 66.5" stroke="${lt}" stroke-width="1.6" fill="none" stroke-linecap="round"/><path d="M46.2 68.4 l1.1 2.3 M53.8 68.4 l-1.1 2.3" stroke="${lt}" stroke-width="1" stroke-linecap="round"/>`
      + `<path d="M41 78 L30 68.5 M59 78 L70 68.5" stroke="${ink}" stroke-width="3.6" stroke-linecap="round"/><path d="M40 74.5 Q50 71 60 74.5 L64 94 Q50 97 36 94 Z" fill="${ink}"/>`
      + `<rect x="37.4" y="82" width="25.2" height="3.4" fill="${a2}"/><rect x="47.5" y="81.3" width="5" height="4.8" rx="1" fill="${a3}"/>`;
    case 'SCH': return star(30, 40, 2.6, a3) + star(71, 37, 3.4, a3) + star(64, 29.5, 1.7, a3)
      + `<path d="M27 60 V53 C27 41.5 73 41.5 73 53 V60 Z" fill="${ink}"/><rect x="27" y="62" width="46" height="27" rx="2" fill="${ink}"/>`
      + `<path d="M38 70 H44.5 M56 76.5 H62.5 M38 81 H45" stroke="${lt}" stroke-width=".9" opacity=".4" stroke-linecap="round"/>`
      + `<path d="M33 46.2 V89 M67 46.2 V89" stroke="${a1}" stroke-width="3.4"/><rect x="25.8" y="58.4" width="48.4" height="4.8" rx="1" fill="${a1}"/><rect x="25.8" y="86" width="48.4" height="3.8" rx="1" fill="${a1}"/>`
      + `<rect x="45" y="58.6" width="10" height="12.4" rx="2" fill="${a2}"/><circle cx="50" cy="63.6" r="1.8" fill="${ink}"/><path d="M50 64.6 V68.4" stroke="${ink}" stroke-width="1.4" stroke-linecap="round"/>`
      + `<ellipse cx="23" cy="95" rx="5.2" ry="2.5" fill="${a3}"/><ellipse cx="24.5" cy="92.2" rx="5.2" ry="2.5" fill="${a3}" stroke="${ink}" stroke-width=".5"/><ellipse cx="77" cy="95" rx="4.6" ry="2.3" fill="${a3}" stroke="${ink}" stroke-width=".5"/>`;
    case 'ELS': return `<path d="M21 85 Q48 78 80 87" stroke="${a3}" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M66 83.5 l6 -6.5" stroke="${a3}" stroke-width="1.8" stroke-linecap="round"/>`
      + `<path d="M36.5 70 L17 92 L22.4 95.4 L41.5 74 Z" fill="${ink}"/><path d="M33 68 C33 57 43 51 54 53 C62 55 65 61 62 68 C58 76 42 79 33 68 Z" fill="${ink}"/>`
      + `<path d="M40 69 C42 62 50 60 57 63.5 C55 70 47 73 40 69 Z" fill="${lt}"/><path d="M37 60.5 C43 55 53 56 56 61 C49 62 42 64.5 37 60.5 Z" fill="${a2}"/>`
      + `<circle cx="60" cy="50" r="7.2" fill="${ink}"/><path d="M66 48 L76.5 50.6 L66 53.2 Z" fill="${ink}"/><circle cx="62.2" cy="48.4" r="1.3" fill="${lt}"/>`
      + `<circle cx="78.4" cy="54" r="3.5" fill="none" stroke="${a1}" stroke-width="1.7"/>` + star(78.4, 45, 2, a1)
      + `<path d="M46 76.5 L44.5 82.6 M51 76 L51.6 82.8" stroke="${ink}" stroke-width="1.6" stroke-linecap="round"/>`;
    case 'SWR': return `<path d="M51.6 26 V19 M38 31 L33.6 25.6 M65.4 31 L69.8 25.6 M30 44 L23.6 41.6 M73.4 44 L79.8 41.6" stroke="${a3}" stroke-width="1.7" stroke-linecap="round"/>`
      + `<path d="M42.4 70 C38.4 63 34.4 57 31.8 50 A3.2 3.2 0 0 1 37.6 47.6 C40.2 53 43.8 58 47.2 62 Z" fill="${ink}"/>`
      + `<path d="M44.6 63 V37 A3.3 3.3 0 0 1 51.2 37 V63 Z M51.8 63 V33 A3.3 3.3 0 0 1 58.4 33 V63 Z" fill="${ink}"/>`
      + `<path d="M58.2 60.5 C58.8 55.8 65.6 55.8 65.8 61 C65.8 64.4 60 65 58.2 63.4 Z" fill="${ink}"/><path d="M42 62 H64.6 C66.6 66.4 66.6 74 64.6 80 C62.6 86 56.6 89 51.4 89 C45.4 89 41.2 85 41.2 79 Z" fill="${ink}"/>`
      + `<path d="M51.5 41 V62 M58.3 60 V63.6" stroke="${lt}" stroke-width=".9" opacity=".75"/><path d="M45 70.5 Q52 73.6 61 70.5" stroke="${lt}" stroke-width=".9" fill="none" opacity=".5"/>`
      + `<path d="M42.6 88.2 H60.4 L61.4 97 H41.6 Z" fill="${a1}"/><path d="M43 92.4 H61" stroke="${lt}" stroke-width=".8" opacity=".6"/>`;
    case 'DIR': return `<path d="M25.5 74 C27 52 49 37.5 63.5 45.5 C74 51.5 70.5 66 58.5 64.5" stroke="${a2}" stroke-width="1.7" fill="none" stroke-dasharray="2.6 2.6" stroke-linecap="round"/>`
      + `<path d="M33.5 91 L68 42.4" stroke="${ink}" stroke-width="2.2" stroke-linecap="round"/><rect x="-2.7" y="-6.4" width="5.4" height="12.8" rx="2.6" fill="${a1}" transform="translate(31.4 94) rotate(35)"/>` + star(69.4, 40.4, 3.6, a3)
      + `<ellipse cx="50.5" cy="84" rx="4.3" ry="3.1" transform="rotate(-20 50.5 84)" fill="${ink}"/><path d="M54.4 82.6 V66" stroke="${ink}" stroke-width="1.6"/><path d="M54.4 66 C58.6 68 60.6 72 58.6 76.4" stroke="${ink}" stroke-width="1.5" fill="none" stroke-linecap="round"/>`
      + `<ellipse cx="65.4" cy="82" rx="3.7" ry="2.7" transform="rotate(-20 65.4 82)" fill="${ink}"/><ellipse cx="75.4" cy="78" rx="3.7" ry="2.7" transform="rotate(-20 75.4 78)" fill="${ink}"/><path d="M68.8 80.8 V66 M78.8 76.8 V62" stroke="${ink}" stroke-width="1.4"/><path d="M68.8 66 L78.8 62 V65.4 L68.8 69.4 Z" fill="${ink}"/>`;
    case 'HEX': return `<path d="M50 30 L61 63 H39 Z" fill="${ink}"/><path d="M26 65 Q50 56 74 65 Q50 72 26 65Z" fill="${ink}"/><rect x="40" y="59" width="20" height="4" fill="${a1}"/><path d="M28 88 L72 74" stroke="${a2}" stroke-width="3.2" stroke-linecap="round"/><path d="M67 72 L82 67 L80 76 Z" fill="${a3}"/>` + star(70, 36, 2.6, a3) + star(30, 42, 2, a3);
    default: return '';
  }
}


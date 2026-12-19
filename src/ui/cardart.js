// Eigene Kartengestaltung als SVG (keine Originalgrafiken).
import { cardInfo } from '../cards.js';

export const SUIT_COLOR = { b: '#2b5da8', r: '#b8322a', g: '#2e7d4f', y: '#c98f12' };
export const SUIT_SOFT = { b: '#dfe8f6', r: '#f6e0dc', g: '#ddefe3', y: '#f8ecd0' };

// Farbsymbole: Blau = Tropfen, Rot = Flamme, Grün = Blatt, Gelb = Sonne
export function suitGlyph(suit, cx, cy, r, fill) {
  const s = r / 10;
  const T = (d) => `<path transform="translate(${cx} ${cy}) scale(${s})" d="${d}" fill="${fill}"/>`;
  switch (suit) {
    case 'b': return T('M0 -10 C4 -4 7 0 7 3.5 A7 7 0 0 1 -7 3.5 C-7 0 -4 -4 0 -10Z');
    case 'r': return T('M0 -10 C2 -6 7 -3 6 3 C5.5 7 2.5 9.5 0 9.5 C-3 9.5 -6.5 7 -6.5 2.5 C-6.5 -1 -4 -2.5 -3.2 -6 C-1.5 -3.5 -0.8 -2.5 -0.5 -1 C1 -4 0.5 -7 0 -10Z');
    case 'g': return T('M0 -10 C7 -6 8 2 0 10 C-8 2 -7 -6 0 -10Z') + `<path transform="translate(${cx} ${cy}) scale(${s})" d="M0 -7 V8" stroke="#fff" stroke-opacity=".55" stroke-width="1.1" fill="none"/>`;
    case 'y': {
      let rays = '';
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        rays += `<line x1="${(Math.cos(a) * 6.2).toFixed(2)}" y1="${(Math.sin(a) * 6.2).toFixed(2)}" x2="${(Math.cos(a) * 9.6).toFixed(2)}" y2="${(Math.sin(a) * 9.6).toFixed(2)}" stroke="${fill}" stroke-width="2" stroke-linecap="round"/>`;
      }
      return `<g transform="translate(${cx} ${cy}) scale(${s})"><circle r="4.8" fill="${fill}"/>${rays}</g>`;
    }
    default: return '';
  }
}

const SPECIAL = {
  Z: { label: 'Z', bg: '#2e2257', bg2: '#4a3a86', ink: '#f2d98b', frame: '#d8b65a' },
  N: { label: 'N', bg: '#dfe6e6', bg2: '#f6f8f7', ink: '#4e6066', frame: '#8aa0a6' },
  DRA: { label: 'D', bg: '#3a0d0d', bg2: '#7a1b14', ink: '#f6c36b', frame: '#d9973a' },
  FEE: { label: 'F', bg: '#f1e9fb', bg2: '#fdfbff', ink: '#7b4fb0', frame: '#b79ae0' },
  WER: { label: 'W', bg: '#1d2433', bg2: '#38445e', ink: '#e9edf5', frame: '#9aa7c2' },
  JON: { label: '7½', bg: '#fff4dc', bg2: '#fffaf0', ink: '#9a5b12', frame: '#e0a640' },
  BOM: { label: 'B', bg: '#26272b', bg2: '#45474d', ink: '#ff8a3d', frame: '#ff8a3d' },
  WOL: { label: '9¾', bg: '#e6f1fb', bg2: '#f8fbff', ink: '#3a6c9a', frame: '#8fb6da' },
  GES: { label: 'G', bg: '#e9e3d4', bg2: '#f7f3e9', ink: '#5b4a2e', frame: '#a8946a' },
  VAM: { label: 'V', bg: '#2a0f18', bg2: '#57172b', ink: '#f2b8c6', frame: '#c45a75' },
  HEX: { label: 'H', bg: '#1f2a1d', bg2: '#3b5233', ink: '#d6f0a8', frame: '#8fbf5c' },
};

function emblem(id, ink) {
  switch (id) {
    case 'Z': return `<path d="M50 34 L63 84 H37 Z" fill="${ink}" opacity=".95"/><path d="M30 86 Q50 78 70 86 Q50 92 30 86Z" fill="${ink}"/><circle cx="50" cy="31" r="3.2" fill="${ink}"/>`
      + star(43, 58, 3.4, '#2e2257') + star(55, 70, 2.6, '#2e2257') + star(28, 48, 2.8, ink) + star(73, 52, 2.2, ink) + star(70, 36, 3, ink);
    case 'N': return `<path d="M50 48 C42 40 32 40 26 50 C34 50 40 54 42 62 Z" fill="#c0504d"/><path d="M50 48 C58 40 68 40 74 50 C66 50 60 54 58 62 Z" fill="#3d7a5a"/><path d="M42 62 Q50 46 58 62 Q50 66 42 62Z" fill="#c9a44c"/><circle cx="26" cy="51" r="3" fill="#c9a44c"/><circle cx="74" cy="51" r="3" fill="#c9a44c"/><path d="M38 66 Q50 74 62 66 L60 72 Q50 78 40 72Z" fill="${ink}"/>`;
    case 'DRA': return `<path d="M28 80 C30 62 42 52 56 52 C50 46 50 38 58 34 C60 42 66 44 72 44 C66 50 66 56 72 62 C62 60 58 64 56 72 C52 66 44 66 40 72 C36 76 32 78 28 80Z" fill="${ink}"/><circle cx="62" cy="41" r="1.8" fill="#3a0d0d"/><path d="M73 45 C80 42 84 46 86 40 C84 50 78 50 73 49Z" fill="#ff7a3c"/>`;
    case 'FEE': return `<ellipse cx="38" cy="54" rx="12" ry="17" transform="rotate(-25 38 54)" fill="${ink}" opacity=".35"/><ellipse cx="62" cy="54" rx="12" ry="17" transform="rotate(25 62 54)" fill="${ink}" opacity=".35"/><ellipse cx="41" cy="73" rx="7" ry="10" transform="rotate(-35 41 73)" fill="${ink}" opacity=".5"/><ellipse cx="59" cy="73" rx="7" ry="10" transform="rotate(35 59 73)" fill="${ink}" opacity=".5"/><rect x="48" y="50" width="4" height="30" rx="2" fill="${ink}"/>` + star(50, 42, 4, '#e3b341');
    case 'WER': return `<circle cx="50" cy="58" r="20" fill="#f3efe0"/><circle cx="43" cy="52" r="3" fill="#d8d2bd"/><circle cx="56" cy="64" r="4" fill="#d8d2bd"/><path d="M36 74 L48 40 M44 78 L56 44 M52 80 L64 48" stroke="#b33" stroke-width="3" stroke-linecap="round"/>`;
    case 'JON': return `<circle cx="34" cy="62" r="7" fill="#b8322a"/><circle cx="50" cy="44" r="7" fill="#2b5da8"/><circle cx="66" cy="62" r="7" fill="#2e7d4f"/><path d="M34 62 Q50 20 66 62" stroke="${ink}" stroke-width="1.4" stroke-dasharray="2 3" fill="none"/><path d="M38 82 Q50 74 62 82" stroke="${ink}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
    case 'BOM': return `<circle cx="48" cy="64" r="17" fill="#111"/><circle cx="42" cy="58" r="4" fill="#555"/><rect x="54" y="42" width="9" height="8" rx="2" transform="rotate(30 58 46)" fill="#555"/><path d="M62 42 Q66 34 72 34" stroke="#c9a44c" stroke-width="2" fill="none"/>` + star(74, 32, 5, ink);
    case 'WOL': return `<path d="M30 66 A10 10 0 0 1 36 48 A14 14 0 0 1 62 44 A11 11 0 0 1 72 64 Z" fill="${ink}" opacity=".85"/><path d="M50 66 L45 78 H52 L47 90" stroke="#e3b341" stroke-width="3" fill="none" stroke-linejoin="round"/>`;
    case 'GES': return `<path d="M50 38 A22 22 0 0 0 50 82 Z" fill="#2e2257"/><path d="M50 38 A22 22 0 0 1 50 82 Z" fill="#c0504d"/>` + star(41, 56, 3.4, '#f2d98b') + `<circle cx="59" cy="56" r="3" fill="#fff"/><path d="M42 70 Q50 76 58 70" stroke="#fff" stroke-width="2" fill="none"/>`;
    case 'VAM': return `<path d="M50 52 C46 46 40 46 36 50 C30 46 22 48 18 56 C26 56 28 60 30 66 C34 62 40 62 44 66 C46 62 48 60 50 60 C52 60 54 62 56 66 C60 62 66 62 70 66 C72 60 74 56 82 56 C78 48 70 46 64 50 C60 46 54 46 50 52Z" fill="${ink}"/><path d="M46 60 L47.5 66 L49 60 M51 60 L52.5 66 L54 60" stroke="#fff" stroke-width="1.2" fill="none"/>`;
    case 'HEX': return `<path d="M50 30 L60 62 H40 Z" fill="${ink}"/><path d="M28 64 Q50 56 72 64 Q50 70 28 64Z" fill="${ink}"/><rect x="40" y="58" width="20" height="4" fill="#8a5bb0"/><path d="M30 84 L70 72" stroke="#8a6a3a" stroke-width="3" stroke-linecap="round"/><path d="M66 70 L80 66 L78 74 Z" fill="#c9a44c"/>`;
    default: return '';
  }
}

function star(cx, cy, r, fill) {
  let d = '';
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    d += (i ? 'L' : 'M') + (cx + Math.cos(a) * rr).toFixed(2) + ' ' + (cy + Math.sin(a) * rr).toFixed(2);
  }
  return `<path d="${d}Z" fill="${fill}"/>`;
}

let uid = 0;

export function cardSVG(id) {
  const info = cardInfo(id);
  const g = 'g' + (uid++).toString(36);
  if (info.type === 'num') {
    const c = SUIT_COLOR[info.suit];
    const v = String(info.value);
    return `<svg viewBox="0 0 100 140" class="cardsvg" aria-hidden="true"><defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fffdf6"/><stop offset="1" stop-color="#f1e9d6"/></linearGradient></defs>
<rect x="1" y="1" width="98" height="138" rx="8" fill="url(#${g})" stroke="#cfc3a6" stroke-width="1.2"/>
<rect x="6" y="6" width="88" height="128" rx="5" fill="none" stroke="${c}" stroke-width="1.6" opacity=".55"/>
<rect x="24" y="34" width="52" height="72" rx="26" fill="${SUIT_SOFT[info.suit]}"/>
${suitGlyph(info.suit, 50, 62, 19, c)}
<text x="50" y="100" text-anchor="middle" font-family="Cinzel, Georgia, serif" font-weight="700" font-size="20" fill="${c}">${v}</text>
<text x="12" y="27" text-anchor="start" font-family="Cinzel, Georgia, serif" font-weight="700" font-size="${v.length > 1 ? 21 : 24}" fill="${c}">${v}</text>
${suitGlyph(info.suit, 19, 38, 6.5, c)}
<g transform="rotate(180 50 70)"><text x="12" y="27" text-anchor="start" font-family="Cinzel, Georgia, serif" font-weight="700" font-size="${v.length > 1 ? 21 : 24}" fill="${c}">${v}</text>${suitGlyph(info.suit, 19, 38, 6.5, c)}</g>
</svg>`;
  }
  const key = info.type === 'wiz' ? 'Z' : info.type === 'narr' ? 'N' : id;
  const t = SPECIAL[key];
  const small = t.label.length > 1 ? 16 : 22;
  return `<svg viewBox="0 0 100 140" class="cardsvg" aria-hidden="true"><defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${t.bg2}"/><stop offset="1" stop-color="${t.bg}"/></linearGradient></defs>
<rect x="1" y="1" width="98" height="138" rx="8" fill="url(#${g})" stroke="${t.frame}" stroke-width="1.4"/>
<rect x="6" y="6" width="88" height="128" rx="5" fill="none" stroke="${t.frame}" stroke-width="1.2" opacity=".8"/>
${emblem(key, t.ink)}
<text x="12" y="27" font-family="Cinzel, Georgia, serif" font-weight="700" font-size="${small}" fill="${t.ink}">${t.label}</text>
<g transform="rotate(180 50 70)"><text x="12" y="27" font-family="Cinzel, Georgia, serif" font-weight="700" font-size="${small}" fill="${t.ink}">${t.label}</text></g>
</svg>`;
}

export function backSVG() {
  const g = 'k' + (uid++).toString(36);
  return `<svg viewBox="0 0 100 140" class="cardsvg" aria-hidden="true"><defs><pattern id="${g}" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="12" height="12" fill="#5b1a2b"/><path d="M0 6 H12 M6 0 V12" stroke="#7d2a3e" stroke-width="1.4"/><circle cx="6" cy="6" r="1.4" fill="#c9a44c" opacity=".7"/></pattern></defs>
<rect x="1" y="1" width="98" height="138" rx="8" fill="#f4ecd8" stroke="#cfc3a6" stroke-width="1.2"/>
<rect x="6" y="6" width="88" height="128" rx="5" fill="url(#${g})"/>
<circle cx="50" cy="70" r="17" fill="#5b1a2b" stroke="#c9a44c" stroke-width="2"/>${star(50, 70, 11, '#c9a44c')}
</svg>`;
}

// Kreidezeichnungen: das Männchen, das Strich für Strich entsteht, und der Schneemann, der schmilzt.
const WEISS = '#f4f1e6'; const GELB = '#ffd76a'; const ROT = '#ff8f7a'; const KOHLE = '#26383a'; const HOLZ = '#d9a86c';
const r1 = (x) => Math.round(x * 10) / 10;

export const ICON = {
  menu: '<svg viewBox="0 0 22 22" aria-hidden="true"><path d="M3 5.5h16M3 11h16M3 16.5h16" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
  stift: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 17l1-4.5L13.5 3a1.8 1.8 0 0 1 2.5 0l1 1a1.8 1.8 0 0 1 0 2.5L7.5 16Z" fill="currentColor"/></svg>',
  strich: '<svg viewBox="-20 -20 40 40" aria-hidden="true"><path d="M-13 11Q0 0 14-12" stroke="#ff8f7a" stroke-width="4" stroke-linecap="round" fill="none"/></svg>',
};

// Ränder leicht ausgefranst, wie mit Kreide gezogen.
const KREIDE = '<filter id="gm-kreide" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency=".55" numOctaves="2" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="3.2"/></filter>';
const VIEW = '-104 -108 212 216';

// ---------- Männchen ----------
// Teile in der Reihenfolge, in der gezeichnet wird: [Pfad, Farbe]
const TEILE = [
  ['M-92 96q60-5 128 0M-58 95C-60 40-57-40-59-96', WEISS], // Boden und Pfosten
  ['M-61-95C-20-98 30-95 62-97M-58-52-22-95', WEISS], // Balken und Strebe
  ['M61-97q2 12 0 24', WEISS], // Seil
  ['M61-73C46-74 40-62 41-52 42-38 52-31 62-32 76-33 82-44 81-55 80-66 73-73 61-73Z', GELB], // Kopf
  ['gesicht', GELB],
  ['M61-32q2 26 0 56', GELB], // Bauch
  ['M61-18Q44-8 34 8', GELB], ['M61-18Q78-8 90 6', GELB], // Arme
  ['M61 24Q50 44 44 66', GELB], ['M61 24Q72 44 80 66', GELB], // Beine
];
// So viele Teile stehen nach jedem Fehler, der erste Wert gilt vor dem ersten.
const STUFEN = { 5: [3, 5, 6, 8, 9, 10], 7: [3, 4, 5, 6, 7, 8, 9, 10], 10: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] };
export const teile = (fehler, max) => (STUFEN[max] || STUFEN[7])[Math.max(0, Math.min(max, fehler))];

// Je weniger noch fehlt, desto mulmiger wird ihm.
function gesicht(rest, frei) {
  const augen = rest === 0 ? '<path d="M50.5-59.5l6 6M56.5-59.5l-6 6M66-59.5l6 6M72-59.5l-6 6" stroke-width="2.8"/>' : `<circle cx="54" cy="-56" r="2.6" fill="${GELB}" stroke="none"/><circle cx="69" cy="-56" r="2.6" fill="${GELB}" stroke="none"/>`;
  const mund = frei || rest > 3 ? 'M54-45q7.5 7 15 0' : rest > 1 ? 'M55-42.5h13' : 'M55-40.5q6.5-6 13 0';
  return `<g fill="none" stroke="${GELB}" stroke-width="3" stroke-linecap="round">${augen}<path d="${mund}"/></g>`;
}
export function maennchen(fehler, max, { neu = false, frei = false } = {}) {
  const da = teile(fehler, max); const vor = neu ? teile(fehler - 1, max) : da; const rest = max - fehler;
  const strich = ([d, c], i) => (d === 'gesicht' ? `<g${i >= vor ? ' class="gm-ein"' : ''}>${gesicht(rest, frei)}</g>`
    : `<path d="${d}" stroke="${c}"${i >= vor ? ` class="gm-neu" pathLength="1" style="animation-delay:${(i - vor) * 0.25}s"` : ''}/>`);
  // Was noch fehlt, ist schon dünn vorgezeichnet.
  const fehlt = frei ? '' : TEILE.slice(da).filter(([d]) => d !== 'gesicht').map(([d]) => `<path d="${d}"/>`).join('');
  return `<svg viewBox="${VIEW}" role="img" aria-label="${bildText('maennchen', fehler, max)}"><defs>${KREIDE}</defs><g fill="none" stroke="${WEISS}" stroke-width="3" stroke-dasharray="1 9" stroke-linecap="round" opacity=".55">${fehlt}</g><g fill="none" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" filter="url(#gm-kreide)">${TEILE.slice(0, da).map(strich).join('')}${frei && da === 4 ? gesicht(rest, true) : ''}</g></svg>`;
}

// ---------- Schneemann ----------
// f: 0 frisch gebaut, 1 geschmolzen. Dazwischen stufenlos, damit das Schmelzen weich läuft.
const mix = (a, b, f) => a + (b - a) * f;
const HUT = `<path d="M-15-3-13-30Q0-34 13-30L15-3Z" fill="${GELB}"/><path d="M-14.5-11Q0-7 14.5-11L15-3Q0 1-15-3Z" fill="${ROT}"/><path d="M-26-3Q0 6 26-3" fill="none" stroke="${GELB}" stroke-width="6" stroke-linecap="round"/>`;
const MOEHRE = `<path d="M0-4 24 1 0 5Q-3 0 0-4Z" fill="#ff9d4d"/><path d="M8-2.5v3M14-1v2.5" stroke="#c9682a" stroke-width="1.6" stroke-linecap="round"/>`;
function sonne(f, strahlen, max) {
  const r = mix(12, 17, f);
  return `<g transform="translate(-70 -72)" stroke="${GELB}" stroke-width="4.5" stroke-linecap="round" fill="none"><circle r="${r1(r)}" fill="${GELB}" fill-opacity="${r1(mix(0.15, 1, f))}"/>${Array.from({ length: strahlen }, (_, i) => `<path transform="rotate(${r1((360 / max) * i)})" d="M0 ${r1(-r - 6)}V${r1(-r - 14)}"/>`).join('')}</g>`;
}
export function schneemann(f, { strahlen = 0, max = 7, text = '' } = {}) {
  const G = 92; const x = f * 9;
  const teich = `<ellipse cx="6" cy="${G}" rx="${r1(mix(48, 92, f))}" ry="${r1(mix(4, 13, f))}" fill="#a9d3e2" fill-opacity="${r1(mix(0.12, 0.6, f) * 10) / 10}" stroke="#d3ecf4" stroke-width="3"/>`;
  let mann;
  if (f >= 0.999) {
    mann = `<g transform="translate(-34 82) rotate(-14)">${HUT}</g><g transform="translate(18 92) rotate(9)">${MOEHRE}</g><path d="M56 88q10-10 24-10M62 95l22 3" stroke="${HOLZ}" stroke-width="4" stroke-linecap="round" fill="none"/><path d="M-6 98q14 6 34 2" stroke="${ROT}" stroke-width="7" stroke-linecap="round" fill="none"/><g fill="${KOHLE}"><circle cx="2" cy="86" r="3.4"/><circle cx="48" cy="98" r="3.4"/><circle cx="-62" cy="95" r="3.4"/></g>`;
  } else {
    const b = { rx: mix(43, 34, f), ry: mix(39, 13, f) }; const m = { rx: mix(31, 24, f), ry: mix(28, 11, f) }; const h = { rx: mix(22, 18, f), ry: mix(21, 11, f) };
    const yb = G - b.ry; const ym = yb - b.ry * 0.82 - m.ry * 0.72; const yh = ym - m.ry * 0.78 - h.ry * 0.72;
    const xm = x * 0.4; const kugel = (cx, cy, o) => `<ellipse cx="${r1(cx)}" cy="${r1(cy)}" rx="${r1(o.rx)}" ry="${r1(o.ry)}"/>`;
    const arm = (d) => `<path d="M${r1(xm + d * m.rx * 0.85)} ${r1(ym - 2)}q${d * 16} ${r1(mix(-10, 6, f))} ${d * 30} ${r1(mix(-26, 20, f))}m0 0l${d * 9} ${r1(mix(-3, 4, f))}m${-d * 9} ${r1(mix(3, -4, f))}l${d * 1} ${r1(mix(-10, 9, f))}" stroke="${HOLZ}" stroke-width="4" stroke-linecap="round" fill="none"/>`;
    const mund = [-2, -1, 0, 1, 2].map((i) => `<circle cx="${r1(x + i * 4.2)}" cy="${r1(yh + h.ry * 0.52 + (4 - i * i) * mix(1, -0.8, f) - 1)}" r="1.5"/>`).join('');
    const tropfen = f > 0.05 ? [[-1, 0.2], [1, 0.45], [-1, 0.8], [1, 0.95]].map(([d, w], i) => (f > w * 0.6 ? `<path transform="translate(${r1(xm + d * (m.rx + 9 + i))} ${r1(mix(ym + 8, G - 10, w))})" d="M0-6Q4.5 1 0 3-4.5 1 0-6Z" fill="#d3ecf4"/>` : '')).join('') : '';
    mann = `${arm(-1)}${arm(1)}<g fill="#edf1ee" stroke="#fff" stroke-width="3">${kugel(0, yb, b)}${kugel(xm, ym, m)}${kugel(x, yh, h)}</g>
<path d="M${r1(x - h.rx * 0.8)} ${r1(yh + h.ry * 0.86)}Q${r1((x + xm) / 2)} ${r1(yh + h.ry * 1.25)} ${r1(x + h.rx * 0.8)} ${r1(yh + h.ry * 0.86)}m-5 2l${r1(4 + 3 * f)} ${r1(mix(20, 13, f))}" stroke="${ROT}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
<g fill="${KOHLE}"><circle cx="${r1(x - 7)}" cy="${r1(yh - h.ry * 0.22)}" r="2.7"/><circle cx="${r1(x + 7)}" cy="${r1(yh - h.ry * 0.22)}" r="2.7"/>${mund}<circle cx="${r1(xm)}" cy="${r1(ym - m.ry * 0.05)}" r="3"/><circle cx="${r1(xm)}" cy="${r1(ym + m.ry * 0.45)}" r="3"/><circle cx="0" cy="${r1(yb - b.ry * 0.3)}" r="3.4"/></g>
<g transform="translate(${r1(x)} ${r1(yh + h.ry * 0.1)}) rotate(${r1(mix(0, 48, f))})">${MOEHRE}</g><g transform="translate(${r1(x + f * 5)} ${r1(yh - h.ry * 0.72)}) rotate(${r1(mix(-5, 24, f))})">${HUT}</g>${tropfen}`;
  }
  return `<svg viewBox="${VIEW}" role="img" aria-label="${text}"><defs>${KREIDE}</defs><g filter="url(#gm-kreide)">${sonne(f, strahlen, max)}${teich}${mann}</g></svg>`;
}

export function bildText(bild, fehler, max) {
  const rest = max - fehler;
  if (bild === 'schneemann') return rest <= 0 ? 'Der Schneemann ist geschmolzen' : fehler ? `Schneemann, der schmilzt, ${fehler} von ${max} Fehlern` : 'Schneemann, noch ganz';
  return rest <= 0 ? 'Das Männchen ist fertig gezeichnet' : fehler ? `Galgen mit Männchen, ${fehler} von ${max} Fehlern` : 'Leerer Galgen';
}
export const zeichne = (bild, fehler, max, o = {}) => (bild === 'schneemann' ? schneemann(fehler / max, { strahlen: Math.round(fehler), max, text: bildText(bild, Math.round(fehler), max) }) : maennchen(fehler, max, o));

// Während sich jemand ein Wort ausdenkt
export const DENKEN = `<svg viewBox="-104 -84 208 168" aria-hidden="true"><defs>${KREIDE}</defs><g filter="url(#gm-kreide)" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M-52 26C-84 28-92-6-66-16-70-46-34-62-14-46 2-72 48-66 52-38 84-40 92 2 62 16 56 36 26 38 14 26-4 42-38 42-52 26Z" stroke="${WEISS}" stroke-width="5"/><g class="gm-frage" stroke="${GELB}" stroke-width="7"><path d="M-14-20C-14-40 18-40 16-20 15-8 0-8 0 6"/><path d="M0 18v.5"/></g><circle cx="-48" cy="52" r="9" stroke="${WEISS}" stroke-width="4.5"/><circle cx="-66" cy="72" r="5" stroke="${WEISS}" stroke-width="4"/></g></svg>`;

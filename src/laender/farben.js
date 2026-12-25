// Farben und Fahnen der sechs Plätze. Jede Fahne hat auch eine eigene Form, damit man sie nicht nur an der Farbe erkennt.
export const INK = '#0c2c47';
const WHITE = '#ffffff';
export const SIDES = [
  { bg: '#e0312f', ink: WHITE, shape: 'M0-20H33l-6 10 6 10H0Z' },
  { bg: '#fff1d0', ink: INK, shape: 'M0-20H29V0H0Z' },
  { bg: '#ffc21f', ink: INK, shape: 'M0-20H22L34-10 22 0H0Z' },
  { bg: '#6a3fb5', ink: WHITE, shape: 'M0-20H27Q35-20 35-10T27 0H0Z' },
  { bg: '#1f7a45', ink: WHITE, shape: 'M0-20H34L27 0H0Z' },
  { bg: '#5b3a29', ink: WHITE, shape: 'M0-20H27L34 0H0Z' },
];
export const NOBODY = { bg: '#7d8790', ink: WHITE, shape: 'M0-20H29V0H0Z' };
export const side = (i) => (i >= 0 && SIDES[i]) || NOBODY;
// Kleine Fahne für Namen und Listen
export function flagSVG(i, pole = INK) {
  const s = side(i);
  return `<svg class="lf" viewBox="-3 -23 41 31" aria-hidden="true"><path d="M0 6V-21" stroke="${pole}" stroke-width="3.500" stroke-linecap="round"/><path d="${s.shape}" fill="${s.bg}" stroke="${s.ink === WHITE ? WHITE : INK}" stroke-width="2.200" stroke-linejoin="round"/></svg>`;
}

// Der Spielplan: 36 Gebiete in neun Zonen, Grenzen an Land und Schifflinien. Alles eigene Einteilung.
import { FORM, LAND, W, H } from './form.js';

export { W, H };
// Zone: Name, Nachschub für die ganze Zone, Platz der Beschriftung [Länge, Breite], Gebiete
const Z = [
  ['Polarkreis', 4, [-16, 74.3], ['Yukon', 'Hudsonbucht', 'Nordmeer', 'Beringmeer']],
  ['Nordamerika', 4, [-147, 36], ['Rocky Mountains', 'Mississippi', 'Appalachen', 'Mexiko']],
  ['Südamerika', 3, [-13, -15], ['Karibik', 'Amazonas', 'Anden', 'Pampa']],
  ['Europa', 5, [-24, 51], ['Biskaya', 'Nordsee', 'Ostsee', 'Donau']],
  ['Sahara und Orient', 5, [-42, 25], ['Atlas', 'Nil', 'Euphrat', 'Arabien']],
  ['Afrika', 3, [68, -17], ['Sahel', 'Kongo', 'Kilimandscharo', 'Kalahari']],
  ['Nordasien', 5, [170, 74.5], ['Wolga', 'Taiga', 'Baikal', 'Seidenstraße']],
  ['Ostasien', 4, [162, 27], ['Gobi', 'Jangtse', 'Fuji', 'Ganges']],
  ['Inselwelt', 3, [160, 6], ['Mekong', 'Sunda', 'Outback', 'Südsee']],
];
// Platz der Fahne [Länge, Breite]
const PIN = {
  Yukon: [-128, 63], Hudsonbucht: [-76, 56], Nordmeer: [-42, 71], Beringmeer: [150, 64],
  'Rocky Mountains': [-114, 42], Mississippi: [-96, 39], Appalachen: [-81, 36], Mexiko: [-103, 24],
  Karibik: [-72, 6], Amazonas: [-53, -8], Anden: [-73, -12], Pampa: [-65, -33],
  Biskaya: [-2, 43], Nordsee: [7, 52.5], Ostsee: [22, 62], Donau: [23, 46],
  Atlas: [0, 30], Nil: [25, 25], Euphrat: [44, 35], Arabien: [47, 21.5],
  Sahel: [4, 14], Kongo: [20, -3], Kilimandscharo: [40, 5], Kalahari: [22, -25],
  Wolga: [46, 57], Taiga: [78, 61], Baikal: [112, 61], 'Seidenstraße': [64, 44],
  Gobi: [102, 44], Jangtse: [108, 29], Fuji: [137, 37], Ganges: [78, 22],
  Mekong: [101, 16], Sunda: [113, -1], Outback: [134, -25], 'Südsee': [143, -6],
};
// Schifflinien: von, nach, Verlauf [Länge, Breite]. Die Linie über den Rand des Plans hat zwei Stücke.
const S = [
  ['Yukon', 'Beringmeer', [[-170, 65], [-162, 65.5]], [[188, 65], [190, 65]]],
  ['Hudsonbucht', 'Nordmeer', [[-60, 60], [-50, 66]]],
  ['Nordmeer', 'Nordsee', [[-22, 65], [-6, 57]]],
  ['Appalachen', 'Biskaya', [[-70, 41], [-35, 47], [-8, 45]]],
  ['Appalachen', 'Karibik', [[-79, 27], [-76, 21]]],
  ['Pampa', 'Kalahari', [[-55, -34], [-20, -40], [17, -33]]],
  ['Biskaya', 'Atlas', [[-6, 37], [-5, 34.5]]],
  ['Donau', 'Nil', [[21, 37], [23, 32]]],
  ['Arabien', 'Kilimandscharo', [[45, 13], [47, 10.5]]],
  ['Kalahari', 'Outback', [[33, -28], [75, -38], [114, -30]]],
  ['Jangtse', 'Fuji', [[121, 33], [127, 35]]],
  ['Fuji', 'Beringmeer', [[142, 44], [144, 50]]],
  ['Sunda', 'Outback', [[128, -10], [131, -13]]],
  ['Sunda', 'Südsee', [[122, -3], [131, -3]]],
  ['Outback', 'Südsee', [[142, -12], [141, -10]]],
];
// Neuseeland gehört zur Südsee: nur gezeichnet, kein Übergang.
const EXTRA = [[[153, -9], [168, -35]]];

const mil = (b) => -(1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * b * Math.PI / 180))) * 180 / Math.PI;
const TOP = mil(77);
export const at = ([l, b]) => [Math.round((l + 170) * 10), Math.round((mil(b) - TOP) * 10)];

export const AREAS = Z.flatMap(([, , , list], zone) => list.map((name) => ({ name, zone, pin: at(PIN[name]), d: FORM[name][0], box: FORM[name][1] }))).map((a, id) => ({ id, ...a }));
export const N = AREAS.length;
export const idOf = Object.fromEntries(AREAS.map((a) => [a.name, a.id]));
export const ZONES = Z.map(([name, bonus, spot, list], id) => ({ id, name, bonus, spot: at(spot), areas: list.map((n) => idOf[n]) }));
export const LANES = S.map(([a, b]) => [idOf[a], idOf[b]]);
export const LINES = [...S.flatMap(([, , ...l]) => l), ...EXTRA].map((l) => l.map(at));
export const BORDERS = LAND.map(([a, b]) => [idOf[a], idOf[b]]);

const links = (list) => { const o = AREAS.map(() => []); for (const [a, b] of list) { o[a].push(b); o[b].push(a); } return o; };
export const BY_LAND = links(BORDERS);
export const NEXT = links([...BORDERS, ...LANES]);
export const near = (a, b) => NEXT[a].includes(b);

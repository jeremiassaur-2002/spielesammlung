// Budenbesitzer: der Plan. 32 Felder im Quadrat, im Uhrzeigersinn ab dem Kassenhäuschen links oben. Sieben Sorten zu je
// drei Buden, drei Haltestellen der Festbahn, vier Durchsagen und vier Ecken.
export const GROUPS = {
  suess: { name: 'Süßes', chain: 40 },
  imbiss: { name: 'Imbiss', chain: 55 },
  werfen: { name: 'Wurfbuden', chain: 70 },
  wasser: { name: 'Wasserspaß', chain: 90 },
  karussell: { name: 'Karussells', chain: 110 },
  geister: { name: 'Gruselbuden', chain: 130 },
  hoehe: { name: 'Höhenluft', chain: 160 },
};
const bude = (g, name, price) => ({ k: 'bude', g, name, price });
const halt = (name) => ({ k: 'halt', g: 'halt', name, price: 135 });
const ansage = () => ({ k: 'ansage', name: 'Durchsage' });

export const FIELDS = [
  { k: 'kasse', name: 'Kassenhäuschen' },
  bude('suess', 'Zuckerwatte Wolke sieben', 80),
  bude('suess', 'Mandelrösterei Knackpunkt', 80),
  ansage(),
  bude('suess', 'Lebkuchen Herzensbrecher', 90),
  bude('imbiss', 'Pommes Doppelt frittiert', 110),
  halt('Haltestelle Haupteingang'),
  bude('imbiss', 'Crêpes Olala', 110),
  { k: 'los', name: 'Losbude' },
  bude('imbiss', 'Bratwurst Ringelpietz', 130),
  bude('werfen', 'Dosenwerfen Scheppermann', 145),
  bude('werfen', 'Ringewerfen Knapp daneben', 145),
  ansage(),
  bude('werfen', 'Pfeilwerfen Volltreffer', 165),
  bude('wasser', 'Entenangeln Quietschfidel', 185),
  bude('wasser', 'Tretboote Kapitän Schluckauf', 185),
  { k: 'spiegel', name: 'Spiegellabyrinth' },
  halt('Haltestelle Ententeich'),
  bude('wasser', 'Wasserrutsche Bauchplatscher', 205),
  bude('karussell', 'Kettenkarussell Drehwurm', 225),
  bude('karussell', 'Autoscooter Blechschaden', 225),
  ansage(),
  bude('karussell', 'Krake Grünes Gesicht', 250),
  bude('geister', 'Geisterbahn Knochenklapper', 270),
  { k: 'wiese', name: 'Festwiese' },
  bude('geister', 'Gruselkabinett Gänsehaut', 270),
  bude('geister', 'Spukschloss Zähneklappern', 295),
  halt('Haltestelle Waldrand'),
  bude('hoehe', 'Riesenrad Wolkenkratzer', 325),
  ansage(),
  bude('hoehe', 'Freifallturm Magenheber', 325),
  bude('hoehe', 'Achterbahn Schreihals', 370),
];
export const SIZE = FIELDS.length;
export const at = (k) => FIELDS.findIndex((f) => f.k === k);
export const KASSE = 0;
export const LOS = at('los'); export const SPIEGEL = at('spiegel'); export const WIESE = at('wiese');
export const HALTS = FIELDS.flatMap((f, i) => (f.k === 'halt' ? [i] : []));
export const OWNABLE = FIELDS.flatMap((f, i) => (f.price ? [i] : []));
export const members = Object.fromEntries([...Object.keys(GROUPS), 'halt'].map((g) => [g, OWNABLE.filter((i) => FIELDS[i].g === g)]));

// ---------- Geld ----------
export const LOHN = 160; // jedes Mal, wenn man vorwärts am Kassenhäuschen vorbeikommt oder dort landet
export const LOTS = [0, 50, 150]; // Losbude: Niete, Trostpreis, Hauptgewinn
export const FARE = [0, 30, 75, 140]; // Fahrpreis, je nachdem wie viele Haltestellen der Besitzer hat
export const ZELT = 4; // höchste Stufe
export const MAX_LEVEL = 4;
export const SET = 3; // so viele Buden hat jede Sorte
const five = (x) => Math.round(x / 5) * 5;
// Eintritt je Stufe: ohne Kette, eine, zwei, drei Lichterketten, Festzelt
export const tariff = (f) => { const p = FIELDS[f].price; return [Math.round(p / 10), five(p * 0.45), five(p * 1.1), five(p * 2), five(p * 3)]; };
export const chainCost = (f) => GROUPS[FIELDS[f].g].chain;
export const half = (n) => Math.floor(n / 2);
export const redeemCost = (f) => Math.ceil(FIELDS[f].price * 0.6); // verpfändet bringt die Hälfte, auslösen kostet etwas mehr

// Lage auf dem Quadrat: Spalte und Zeile, neun Felder je Seite
export const SIDE = SIZE / 4 + 1;
export const cellOf = (i) => { const q = SIDE - 1; const [s, r] = [Math.floor(i / q), i % q]; return s === 0 ? [r, 0] : s === 1 ? [q, r] : s === 2 ? [q - r, q] : [0, q - r]; };

// Einstellungen im Warteraum. Kommen über das Netz, deshalb wird alles auf bekannte Werte gebracht.
export const BILD = ['maennchen', 'schneemann'];
export const QUELLE = ['reihum', 'computer'];
export const RUNDEN = [1, 2, 3]; // so viele Wörter denkt sich jeder aus
export const ANZAHL = [3, 5, 10, 15]; // Wörter vom Computer
export const SCHWERE = ['leicht', 'mittel', 'schwer'];
export const FEHLER = [5, 7, 10];
export const WEITER = ['naechster', 'nochmal'];
export const ZEITEN = [0, 20, 40, 60];

const one = (list, x, std) => (list.includes(x) ? x : std);
export function normalize(raw) {
  const c = raw && typeof raw === 'object' ? raw : {};
  return {
    bild: one(BILD, c.bild, 'maennchen'),
    quelle: one(QUELLE, c.quelle, 'reihum'),
    runden: one(RUNDEN, c.runden, 1),
    anzahl: one(ANZAHL, c.anzahl, 5),
    schwere: one(SCHWERE, c.schwere, 'mittel'),
    fehler: one(FEHLER, c.fehler, 7),
    weiter: one(WEITER, c.weiter, 'naechster'),
    zeit: one(ZEITEN, c.zeit, 0),
  };
}
export const wordsTotal = (c, players) => (c.quelle === 'computer' ? c.anzahl : c.runden * players);
export const problems = (cfg, n) => (n < 2 ? ['Es braucht mindestens zwei Spieler.'] : []);
export function chips(c) {
  return [
    c.bild === 'maennchen' ? 'Männchen' : 'Schneemann',
    c.quelle === 'computer' ? `${c.anzahl} Wörter vom Computer, ${c.schwere}` : c.runden === 1 ? 'Jeder denkt sich ein Wort aus' : `Jeder denkt sich ${c.runden} Wörter aus`,
    `${c.fehler} Fehler erlaubt`,
    ...(c.weiter === 'nochmal' ? ['Richtig geraten: nochmal'] : []),
    ...(c.zeit ? [`${c.zeit} s je Zug`] : []),
  ];
}

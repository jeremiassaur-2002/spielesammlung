// Budenbesitzer: die Durchsagen. Texte stehen in text.js, hier nur, was sie tun (siehe play in engine.js).
// Vier Durchsagen verändern den ganzen Jahrmarkt, bis der, der sie ausgelöst hat, wieder an der Reihe ist.
export const CARDS = {
  finder: { get: 60 },
  zeitung: { get: 95 },
  muell: { pay: 45 },
  stempel: { pay: 75 },
  strom: { perLevel: 15 }, // Stromrechnung: je Lichterkette, ein Festzelt zählt wie vier
  buchhaltung: { perStall: 15 },
  kapelle: { fromAll: 25 },
  limo: { toAll: 20 },
  pony: { die: true },
  schilder: { goto: 'spiegel' },
  zaun: { goto: 'wiese' },
  glueck: { goto: 'los' },
  freikarte: { ticket: 1 },
  elektriker: { voucher: 1 },
  pruefer: { richest: 110 },
  orchester: { poorest: 30 },
  regen: { effect: 'regen' },
  ausfall: { effect: 'ausfall' },
  andrang: { effect: 'andrang' },
  motto: { effect: 'motto' },
};
export const CARD_IDS = Object.keys(CARDS);

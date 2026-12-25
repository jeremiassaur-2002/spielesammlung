// Computer-Stufen. Computer-Plätze tragen ihre Stufe (players[i].lvl), Menschen-Plätze nutzen die
// Vertretungs-Stufe des Spielleiters (opts.standIn), wenn der Computer für sie spielt.
export const LEVELS = ['leicht', 'mittel', 'schwer', 'experte', 'ultra'];
// Allwissend gibt es nur für Computer-Plätze, nicht als Vertretung (sonst lohnte es sich, wegzugehen).
export const BOT_LEVELS = [...LEVELS, 'allwissend'];
export const LEVEL_NAMES = { leicht: 'Leicht', mittel: 'Mittel', schwer: 'Schwer', experte: 'Experte', ultra: 'Ultra', allwissend: 'Allwissend' };
// Was alle sehen: Dass ein Computer die Karten kennt, sieht nur der Spielleiter bei der Auswahl.
export const publicLevelName = (l) => (normalizeLevel(l) === 'allwissend' ? 'Computer' : LEVEL_NAMES[normalizeLevel(l)]);
// Was jede Stufe wirklich kann, je Spiel. Steht bei der Auswahl; neue Spiele mit Computern brauchen hier einen Eintrag.
const HINTS = {
  wizard: {
    leicht: 'Macht absichtlich Fehler. Gut für Einsteiger.',
    mittel: 'Schätzt seine Hand ab und spielt nach festen Regeln.',
    schwer: 'Merkt sich jede gespielte Karte und wer welche Farbe nicht mehr hat.',
    experte: 'Spielt vor jedem Zug viele mögliche Kartenverteilungen durch.',
    ultra: 'Denkt bis zu 3 Sekunden nach und rechnet viel mehr mögliche Kartenverteilungen durch als Experte.',
    allwissend: 'Kennt die Karten aller Spieler. Die anderen sehen davon nichts, bei ihnen steht nur „Computer“.',
  },
  uno: {
    leicht: 'Legt meist irgendeine erlaubte Karte. Gut für Einsteiger.',
    mittel: 'Spielt nach festen Regeln und übersieht manchmal etwas.',
    schwer: 'Merkt sich, wem welche Farbe fehlt, und spielt mögliche Verteilungen durch.',
    allwissend: 'Kennt die Karten aller Spieler. Die anderen sehen davon nichts, bei ihnen steht nur „Computer“.',
  },
  phasen: {
    leicht: 'Wirft oft irgendetwas ab und vergisst manchmal das Auslegen.',
    mittel: 'Sammelt gezielt für seine Aufgabe.',
    schwer: 'Zählt mit, welche Karten noch kommen können, und gönnt dem Nächsten nichts.',
  },
  planet: {
    leicht: 'Baut oft nach Laune und bietet selbst keinen Tausch an.',
    mittel: 'Plant voraus und macht ab und zu Fehler.',
    schwer: 'Plant genau, handelt viel und bremst, wer vorne liegt.',
  },
  buden: {
    leicht: 'Kauft und baut nach Laune.',
    mittel: 'Hält immer etwas Geld zurück und rechnet beim Handeln mit.',
    schwer: 'Schätzt, was eine Bude noch einbringt und was der nächste Wurf kosten kann. Schlägt selbst gute Tauschgeschäfte vor.',
  },
  laender: {
    leicht: 'Greift oft unüberlegt an und hört früh wieder auf.',
    mittel: 'Plant zwei Eroberungen voraus und verfolgt seinen Auftrag.',
    schwer: 'Plant drei Eroberungen voraus und achtet darauf, wer kurz vor dem Sieg steht.',
  },
  poker: {
    leicht: 'Geht fast immer mit und blufft kaum.',
    mittel: 'Rechnet seine Gewinnchance aus, achtet aber nicht darauf, wie die anderen spielen.',
    schwer: 'Schätzt ein, was die anderen nach ihren Einsätzen haben, und blufft gezielt.',
  },
  skat: {
    leicht: 'Spielt nach einfachen Regeln und ab und zu irgendeine Karte.',
    mittel: 'Merkt sich die gespielten Karten und spielt nach festen Regeln.',
    schwer: 'Spielt vor jeder Karte viele mögliche Verteilungen durch.',
  },
  durak: {
    leicht: 'Spielt, was gerade passt, und verschwendet dabei Trümpfe.',
    mittel: 'Greift klein an, schlägt billig und spart hohe Trümpfe.',
    schwer: 'Merkt sich alle Karten und probiert jeden Zug in Gedanken aus.',
  },
  schummler: {
    leicht: 'Zweifelt aus dem Bauch heraus und lügt nur, wenn er muss.',
    mittel: 'Schätzt grob, ob eine Ansage stimmen kann, und mogelt ab und zu.',
    schwer: 'Rechnet aus, wie wahrscheinlich eine Lüge ist, und mogelt gern, solange wenig auf dem Spiel steht.',
  },
  doppelkopf: {
    leicht: 'Spielt oft irgendeine erlaubte Karte und achtet nicht auf seinen Partner.',
    mittel: 'Spielt nach Faustregeln.',
    schwer: 'Spielt vor jeder Karte viele mögliche Verteilungen durch.',
  },
  arschloch: {
    leicht: 'Legt oft irgendetwas Erlaubtes und passt manchmal ohne Not.',
    mittel: 'Beginnt mit niedrigen Karten und hebt Bomben auf.',
    schwer: 'Merkt sich alle Karten und spielt den Rest der Runde in Gedanken durch.',
  },
  rotz: {
    leicht: 'Spielt drauflos.',
    mittel: 'Rechnet Punkte zusammen und ärgert, wer vorne liegt.',
    schwer: 'Schätzt seine Gewinnchance und denkt an Urkunde, Abwehr und Zusatzzüge.',
  },
  schach: {
    leicht: 'Sieht nur den eigenen Zug und übersieht oft etwas.',
    mittel: 'Sieht auch deine Antwort voraus, schätzt aber nicht ganz genau.',
    schwer: 'Rechnet gut eine Sekunde lang so viele Züge voraus, wie er schafft.',
  },
  muehle: {
    leicht: 'Sieht nur den eigenen Zug und übersieht auch mal eine Mühle.',
    mittel: 'Sieht auch deine Antwort voraus, schätzt aber nicht ganz genau.',
    schwer: 'Rechnet fast eine Sekunde lang so viele Züge voraus, wie er schafft.',
  },
  schiffe: {
    leicht: 'Bleibt nach einem Treffer oft dran, schießt sonst wild herum.',
    mittel: 'Verfolgt Treffer in einer Linie und sucht nur manchmal mit Muster.',
    schwer: 'Rechnet aus, wo noch die meisten Boote hinpassen, und versteckt die eigenen gut.',
  },
  wurf: {
    leicht: 'Hört nach Gefühl auf, mal zu früh und mal zu spät.',
    mittel: 'Spielt nach festen Regeln und sichert rechtzeitig.',
    schwer: 'Rechnet vor jedem Wurf aus, ob sich Weiterwürfeln lohnt.',
  },
  wurm: {
    leicht: 'Nimmt oft gleich den erstbesten Teller.',
    mittel: 'Sichert sich früh einen Wurm und spielt nach festen Regeln.',
    schwer: 'Rechnet vor jedem Wurf aus, ob sich Weiterwürfeln lohnt.',
  },
  maexchen: {
    leicht: 'Sagt meist die Wahrheit und zweifelt nach Gefühl.',
    mittel: 'Lügt und zweifelt wie ein geübter Mensch.',
    schwer: 'Hat vorher viele hundert Runden geübt und ist schwer zu durchschauen.',
  },
  fuchs: {
    leicht: 'Schätzt über den Daumen und liegt oft daneben.',
    mittel: 'Rechnet aus, wie wahrscheinlich ein Gebot stimmt.',
    schwer: 'Achtet auch darauf, wer was geboten hat und wie der Nächste wohl reagiert.',
  },
  tictactoe: {
    leicht: 'Übersieht oft, dass jemand gleich gewinnt.',
    mittel: 'Gewinnt und sperrt, wenn es geht, plant aber nicht weit voraus.',
    schwer: 'Ist im klassischen Spiel nicht zu schlagen und denkt im großen weit voraus.',
  },
  murmeln: {
    leicht: 'Übersieht manchmal eine offene Vier und legt sonst irgendwohin.',
    mittel: 'Sieht zwei Züge voraus.',
    schwer: 'Rechnet eine halbe Sekunde lang so viele Züge voraus, wie er schafft.',
  },
  kugel: {
    leicht: 'Sieht nur den eigenen Zug und übersieht manches.',
    mittel: 'Sieht auch deine Antwort voraus, schätzt aber nicht ganz genau.',
    schwer: 'Rechnet fast eine Sekunde lang so viele Züge voraus, wie er schafft.',
  },
  galgen: {
    leicht: 'Kennt keine ganzen Wörter und rät einfach häufige Buchstaben.',
    mittel: 'Kennt einige Wörter und greift manchmal daneben.',
    schwer: 'Kennt viele Wörter und nutzt auch den Hinweis.',
  },
};
export const levelHint = (gameId, lvl) => (Object.hasOwn(HINTS, gameId) && HINTS[gameId][lvl]) || '';

export const normalizeLevel = (x) => (BOT_LEVELS.includes(x) ? x : 'mittel');

export function levelOf(s, seat) {
  const p = s.players[seat];
  return p && p.bot ? normalizeLevel(p.lvl) : normalizeLevel(s.opts && s.opts.standIn);
}

export const normalizeStandIn = (x) => (LEVELS.includes(x) ? x : 'mittel');
// Diese Stufen rechnen länger und laufen im Hintergrund.
export const isThinker = (l) => l === 'ultra' || l === 'allwissend';

// Spieler-Eintrag für den Spielzustand: Computer mit Stufe, Menschen ohne.
export const playerEntry = (p) => ({ id: p.id, name: p.name, bot: !!p.bot, ...(p.bot ? { lvl: normalizeLevel(p.lvl) } : {}) });

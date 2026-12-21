// Tipps für Wizard und Wizard Extreme, in eigenen Worten (nach den Spielregeln, den Tipps auf Board Game Arena
// und dem, was die Computer-Stufen gelernt haben). Jeder Tipp sagt selbst, zu welchen Regeln er passt.
import { hasSpecial } from './config.js';

const W = (c) => c.game === 'wizard';
const X = (c) => c.game === 'extreme';
// Trumpf und Bedienen gibt es in Wizard außer bei „Einfarbig“.
const T = (c) => W(c) && c.variant !== 'einfarbig';
const sp = (id) => (c) => W(c) && hasSpecial(c, id);
const hs = (id) => (c) => W(c) && c.house.includes(id);
const ALL = () => true;

export const TIPS = [
  // Wizard allgemein
  { id: 'w-sure', when: W, text: 'Zauberer und Narren sind deine sichersten Karten: Ein Zauberer holt fast immer den Stich, ein Narr verliert ihn fast immer. Zähl sie zuerst, wenn du deine Ansage überlegst.' },
  { id: 'w-players', when: T, text: 'Je mehr Leute mitspielen, desto weniger ist eine hohe Karte wert. Zu dritt gewinnt eine Dame oft, zu sechst wird sie leicht überstochen, vor allem ohne Trumpf.' },
  { id: 'w-last', when: W, text: 'Wer als Letzter in einen Stich spielt, sieht alle anderen Karten. Dort kannst du genau entscheiden, ob du den Stich nimmst oder knapp darunter bleibst.' },
  { id: 'w-void', when: T, text: 'Spiel eine kurze Farbe leer: Hast du sie nicht mehr, darfst du trumpfen oder abwerfen. So bestimmst du später selbst, ob du einen Stich willst.' },
  { id: 'w-lowtrump', when: T, text: 'Ein kleiner Trumpf zum Ausspielen lockt die hohen Trümpfe der anderen heraus. Das lohnt sich, wenn du selbst noch einen starken Trumpf hältst.' },
  { id: 'w-others', when: W, text: 'Achte auf die Ansagen der anderen: Wer noch Stiche braucht, spielt hoch. Wer schon genug hat, wirft lieber ab und schiebt dir Stiche zu.' },
  { id: 'w-early', when: W, text: 'Hol sichere Stiche nicht zu früh. Wer seine Ansage schon erfüllt hat, bekommt am Ende oft ungewollte Stiche zugeschoben.' },
  { id: 'w-zero', when: W, text: 'Eine Null ist in großen Runden riskant: Mit vielen Karten rutscht schnell ein Stich durch. Sag 0 nur mit wirklich schwachen Karten an.' },
  { id: 'w-miss', when: W, text: 'Daneben kostet 10 Punkte pro Stich Abstand. Eine knapp verfehlte Ansage ist also viel besser als eine weit verfehlte.' },
  { id: 'w-voids', when: T, text: 'Merk dir, wer eine Farbe nicht bedienen konnte: Er hat sie nicht mehr und kann beim nächsten Mal in diese Farbe hineintrumpfen.' },
  { id: 'w-high', when: T, text: 'Zähl mit, welche hohen Karten schon gefallen sind. Sind die Zauberer und die höchsten Trümpfe draußen, wird deine nächsthöhere Karte zum sicheren Stich.' },
  { id: 'w-pm1', when: (c) => W(c) && c.bid === 'pm1', text: '±1-Regel: Die Ansagen dürfen zusammen nicht genau die Kartenzahl ergeben. Mindestens einer verfehlt also seine Ansage. Sorg dafür, dass du es nicht bist.' },
  { id: 'w-dealer', when: (c) => W(c) && c.bid === 'pm1', text: 'Als Geber sagst du zuletzt an und kennst alle Ansagen, aber eine Zahl ist dir verboten. Überleg dir früh, ob du lieber einen Stich mehr oder weniger ansagst.' },
  { id: 'w-sum', when: (c) => W(c) && (c.bid === 'pm1' || c.bid === 'free'), text: 'Liegt die Summe der Ansagen über der Kartenzahl, wird um jeden Stich gekämpft. Liegt sie darunter, will kaum jemand Stiche, und irgendwer bekommt sie trotzdem.' },
  { id: 'w-hidden', when: (c) => W(c) && (c.bid === 'hidden' || c.bid === 'secret'), text: 'Bei verdeckten Ansagen weißt du nicht, was die anderen vorhaben. Sag lieber vorsichtig an und lies ihre Pläne aus den ersten Stichen.' },
  { id: 'w-hellsehen', when: (c) => W(c) && c.variant === 'hellsehen', text: 'Hellsehen: In Runde 1 siehst du nur die Karten der anderen. Haben sie Zauberer oder hohe Trümpfe, sag für deine eigene, unbekannte Karte eher 0 an.' },
  // Sonderkarten der Jubiläumsausgaben
  { id: 's-dra', when: sp('DRA'), text: 'Der Drache schlägt sogar jeden Zauberer. Nur die Fee im selben Stich gewinnt gegen ihn: Hast du die Fee, lohnt sich das Warten auf den Drachen.' },
  { id: 's-fee', when: sp('FEE'), text: 'Die Fee verliert fast immer und ist eine prima Karte zum Abwerfen. Fällt aber der Drache in denselben Stich, gewinnt sie.' },
  { id: 's-bom', when: sp('BOM'), text: 'Mit der Bombe bekommt niemand den Stich. Spiel sie, wenn dir oder einem anderen genau dieser Stich zu viel wäre.' },
  { id: 's-wol', when: sp('WOL'), text: 'Wer den Wolken-Stich gewinnt, ändert seine Ansage um 1. So rettet dich die Wolke, wenn du gerade einen Stich zu viel oder zu wenig hast.' },
  { id: 's-jon', when: sp('JON'), text: 'Nach einem Jongleur-Stich gibt jeder eine Karte nach links. Gib weiter, was du loswerden willst, etwa einen hohen Trumpf, wenn du keine Stiche mehr brauchst.' },
  { id: 's-ges', when: sp('GES'), text: 'Der Gestaltenwandler ist Zauberer oder Narr, ganz wie du willst. Heb ihn dir für den Schluss der Runde auf, dann passt er fast immer.' },
  { id: 's-wer', when: sp('WER'), text: 'Mit dem Werwolf bestimmst du Trumpf, bevor angesagt wird. Nimm deine stärkste Farbe, oder „kein Trumpf“, wenn du wenig Stiche willst.' },
  { id: 's-vam', when: sp('VAM'), text: 'Der Vampir wird zur aufgedeckten Trumpfkarte. Liegt dort ein Zauberer, hast du praktisch einen zweiten Zauberer auf der Hand.' },
  { id: 's-hex', when: sp('HEX'), text: 'Mit der Hexe tauschst du nach dem Stich eine Handkarte gegen eine Karte aus dem Stich. So holst du dir eine starke Karte oder wirst eine gefährliche los.' },
  // Hauskarten
  { id: 'h-eis', when: hs('EIS'), text: 'Im Eisblock-Stich zählt kein Trumpf. Spiel ihn, wenn jemand auf seinen hohen Trumpf baut.' },
  { id: 'h-kob', when: hs('KOB'), text: 'Im Kobold-Stich gewinnt die niedrigste Karte. Kleine Karten werden plötzlich zu Stichen, große Trümpfe zu Verlierern.' },
  { id: 'h-sch', when: hs('SCH'), text: 'Der Stich mit der Schatztruhe zählt doppelt. Mit ihr darfst du sogar einen Stich mehr ansagen, als du Karten hast.' },
  { id: 'h-els', when: hs('ELS'), text: 'Mit der Elster entscheidest du nach dem Stich, ob du ihn nimmst. Heb sie für den Stich auf, der dir am Ende noch fehlt.' },
  { id: 'h-swr', when: hs('SWR'), text: 'Der Schwur verdoppelt deine Punkte dieser Runde, auch den Abzug. Spiel ihn nur, wenn deine Ansage so gut wie sicher ist.' },
  { id: 'h-dir', when: hs('DIR'), text: 'Mit dem Dirigenten bestimmst du, wer den nächsten Stich ausspielt. Gib das Ausspielen dem, der es am wenigsten gebrauchen kann.' },
  // Wizard Extreme
  { id: 'x-red', when: X, text: 'Rot ist immer Trumpf. Wer eine Farbe nicht mehr hat, kann mit Rot stechen und gibt dafür einen roten Chip oder einen der angespielten Farbe zurück.' },
  { id: 'x-chips', when: X, text: 'Nimm nur Chips für Stiche, die du wirklich machst: Jeder übrige Farbchip kostet am Ende 2 Strafpunkte.' },
  { id: 'x-black', when: X, text: 'Ein Stich ohne passenden Chip bringt einen schwarzen Chip, der 3 kostet. Ein übriger Chip ist also billiger als ein ungeplanter Stich.' },
  { id: 'x-white', when: X, text: 'Weiße Chips passen zu jedem Stich, kosten aber 4, wenn sie übrig bleiben. Bekommst du einen, hol dir bald einen Stich dafür.' },
  { id: 'x-steal', when: X, text: 'Ist eine Farbe leer, kannst du den Chip einem Mitspieler wegnehmen. Er bekommt dafür einen weißen, der für ihn teuer wird, wenn er ihn nicht loswird.' },
  { id: 'x-magician', when: X, text: 'Der Schwarze Magier lohnt sich mit einer Hand, die schwer zu planen ist: Er bekommt für Stiche keine Strafchips und profitiert von den schwarzen Chips der anderen.' },
  { id: 'x-lead', when: X, text: 'Spiel keine Farbe aus, für die du keinen Chip mehr hast, wenn du den Stich gewinnen könntest. Sonst bekommst du einen schwarzen Chip.' },
  // Für alle
  { id: 'a-hold', when: ALL, text: 'Halte eine Karte gedrückt, dann siehst du ihre Regel. Das hilft besonders bei Sonderkarten, die du selten hast.' },
  { id: 'a-menu', when: ALL, text: 'Im Menü findest du den Punkteblock, den letzten Stich und die Regeln dieser Partie. Bist du dran, geht es von selbst zurück zum Tisch.' },
  { id: 'a-trainer', when: (c) => c.trainer.mode !== 'off', text: 'Ist der Trainer-Tipp an, zeigt der Knopf „Tipp“, was der Experte an deiner Stelle spielen würde.' },
  { id: 'a-timer', when: (c) => c.timer.sec > 0, text: 'Mit Zugzeit läuft deine Uhr, sobald du dran bist. Schau rechtzeitig auf deine Karten, statt im Menü zu stöbern.' },
];

// Texte der Tipps, die zu diesen (normalisierten) Regeln passen, in fester Reihenfolge.
export function tipsFor(cfg) {
  return TIPS.filter((t) => t.when(cfg)).map((t) => t.text);
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Blatt am Tisch: ein Tipp mit Zähler, „Nächster Tipp“ und zurück zum Spiel.
export function tipsSheetHTML(text, i, total) {
  return `<h3>Tipp ${i + 1} von ${total}</h3><p class="tiptext">${esc(text)}</p>`
    + '<div class="choice"><button type="button" id="tipNext">Nächster Tipp</button><button type="button" class="wide" data-close>Zurück zum Spiel</button></div>';
}

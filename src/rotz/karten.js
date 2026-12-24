// Alle Karten und Ereignisse. Sämtliche Texte sind für dieses Spiel selbst erfunden.
// Eigenschaften: k Krach, c Chaos, f Frechheit, t Trotz. Humor: h harmlos, d derb (ab 18).
// Derb heißt Schimpfwörter, Körperfunktionen und fertige Eltern. Nichts Sexuelles, keine Gewalt gegen das Kind.
export const TRAITS = ['k', 'c', 'f', 't'];
export const TRAIT_NAMES = { k: 'Krach', c: 'Chaos', f: 'Frechheit', t: 'Trotz' };
export const AGES = [3, 6, 9, 13];
export const HUMOR = ['h', 'd'];

const UP = [4, 3, 3, 2, 2]; // Streiche: fünf je Alter und Eigenschaft
const DOWN = [-4, -3, -2]; // Brave Karten: drei je Alter und Eigenschaft

// TEXTE[Humor][Alter][Eigenschaft] = erst die fünf Streiche, dann die drei braven Karten, jeweils die stärksten zuerst.
export const TEXTE = {
  h: [
    {
      k: ['Trommelt auf allen Töpfen', 'Singt um fünf Uhr früh', 'Kreischt im Supermarkt', 'Fragt neunzig Mal warum', 'Hupt mit Opas Rollator', 'Macht drei Stunden Mittagsschlaf', 'Flüstert in der Bücherei', 'Summt leise vor sich hin'],
      c: ['Malt die Tapete neu', 'Füttert den Drucker mit Keksen', 'Räumt alle Schubladen aus', 'Badet den Teddy im Klo', 'Streut Reis im ganzen Flur', 'Sortiert die Bauklötze nach Farbe', 'Isst, ohne zu kleckern', 'Stellt die Schuhe ins Regal'],
      f: ['Nennt Oma eine Rosine', 'Leckt an fremden Eistüten', 'Streckt dem Kinderarzt die Zunge raus', 'Versteckt Papas Brille', 'Ruft: Tschüss, Doofi!', 'Sagt Bitte und Danke', 'Teilt den letzten Keks', 'Malt Mama ein Herz'],
      t: ['Wirft sich an der Kasse hin', 'Isst nur noch runde Sachen', 'Geht keinen Schritt weiter', 'Will die blaue Tasse. Nein, die rote!', 'Zieht die Mütze wieder aus', 'Geht ohne Theater ins Bett', 'Putzt gern Zähne', 'Lässt sich die Nase putzen'],
    },
    {
      k: ['Wünscht sich ein Schlagzeug. Kriegt es.', 'Testet jede Fahrradklingel im Laden', 'Spielt Feuerwehr, mit Sirene', 'Erzählt den Witz noch mal', 'Hüpft auf dem Dachboden', 'Hört anderen einfach zu', 'Liest still ein Buch', 'Meldet sich, statt zu rufen'],
      c: ['Angelt mit dem Schulranzen', 'Züchtet Schnecken im Bett', 'Beklebt den Fernseher mit Stickern', 'Verliert die dritte Mütze', 'Schneidet sich selbst den Pony', 'Packt den Ranzen am Vorabend', 'Faltet seine Wäsche', 'Spitzt alle Stifte an'],
      f: ['Tauscht Papas Uhr gegen ein Eis', 'Gibt der Lehrerin eine Fünf', 'Verrät allen Mamas Alter', 'Schiebt den Brokkoli dem Bruder hin', 'Schummelt beim Versteckenspielen', 'Entschuldigt sich von selbst', 'Trägt Oma die Tasche', 'Grüßt den Busfahrer'],
      t: ['Geht nur im Dinokostüm zur Schule', 'Sagt: Die Hausaufgaben hat der Wind', 'Trägt im Schnee Sandalen', 'Zählt aus Prinzip nur bis neun', 'Weigert sich, schon sechs zu sein', 'Macht die Hausaufgaben sofort', 'Zieht die Regenhose an', 'Probiert den Spinat'],
    },
    {
      k: ['Blockflöte geschenkt', 'Rülpst das Alphabet', 'Gründet eine Band im Keller', 'Kommentiert jedes Fußballspiel', 'Dribbelt durchs Treppenhaus', 'Setzt Kopfhörer auf', 'Verlegt die Blockflöte', 'Löst im Garten Rätsel'],
      c: ['Baut einen Vulkan im Wohnzimmer', 'Fährt Skateboard im Baumarkt', 'Backt ohne Rezept und ohne Form', 'Sammelt Stöcke. Drinnen.', 'Sät Kresse ins Sofa', 'Putzt das ganze Bad', 'Räumt freiwillig auf', 'Bringt den Müll raus'],
      f: ['Bietet das Haus im Internet an', 'Kaugummi in Omas Dutt', 'Fälscht Papas Unterschrift', 'Duzt den Schulleiter', 'Nimmt Eintritt fürs Bad', 'Schreibt Oma einen Brief', 'Lobt Papas Kartoffelsalat', 'Hält allen die Tür auf'],
      t: ['Zieht ins Baumhaus und bleibt dort', 'Streikt mit eigenem Plakat', 'Badet nur mit Socken', 'Duscht nur bei Vollmond', 'Trägt denselben Pulli seit Ostern', 'Gibt zu, dass Mama recht hat', 'Geht pünktlich ins Bett', 'Kämmt sich ohne Anlass'],
    },
    {
      k: ['Dreht den Bass auf, bis der Putz rieselt', 'Knallt jede Tür zweimal', 'Telefoniert im Bus auf Lautsprecher', 'Seufzt so, dass es alle hören', 'Lernt Dudelsack per Video', 'Sagt einen ganzen Tag kein Wort', 'Schließt die Tür ganz leise', 'Hört jetzt Harfenmusik'],
      c: ['Lädt aus Versehen 200 Gäste ein', 'Im Zimmer wächst etwas', 'Färbt die Haare und die Badewanne', 'Hortet vierzehn Gläser am Bett', 'Kocht Nudeln ohne Wasser', 'Bezieht sein Bett selbst', 'Räumt die Spülmaschine aus', 'Findet den Wäschekorb'],
      f: ['Antwortet Mama nur mit Daumen hoch', 'Schreibt eine Rechnung fürs Müllraustragen', 'Stellt Papa als Mitbewohner vor', 'Verdreht die Augen bis zum Anschlag', 'Nennt alles vor 2010 Mittelalter', 'Fragt, wie euer Tag war', 'Lacht über Papas Witz', 'Bedankt sich fürs Abholen'],
      t: ['Zieht aus. In den Keller.', 'Isst nur noch, was beige ist', 'Kommt zum Essen, wann es will', 'Jacke? Bei minus zehn? Nö.', 'Hat dazu eine andere Meinung', 'Kommt mit zum Wandern', 'Legt das Handy weg', 'Zieht eine Jacke an'],
    },
  ],
  d: [
    {
      k: ['Brüllt in der Kirche: Kacka!', 'Kreischt, bis der Vermieter kündigt', 'Erstes Wort: Scheiße', 'Weckt euch um vier. Am Sonntag.', 'Pupst laut in die Trauerrede', 'Schläft durch. Ihr weint vor Glück.', 'Heult ausnahmsweise bei Oma', 'Hält endlich mal die Klappe'],
      c: ['Kotzt ins neue Auto', 'Malt mit dem Inhalt der Windel', 'Kackt in den Sandkasten', 'Schmiert Rotz ans Sofa', 'Pinkelt in die Zimmerpalme', 'Trifft zum ersten Mal das Töpfchen', 'Kotzt höflich in den Eimer', 'Wischt den Rotz ins Taschentuch'],
      f: ['Sagt Tante Gerda, dass sie stinkt', 'Nennt den Pfarrer Pupsgesicht', 'Beißt den Zahnarzt', 'Fragt eure Chefin, wieso sie so alt ist', 'Rotzt Papa aufs Hemd und grinst', 'Sagt Danke statt Scheiße', 'Findet Tante Gerda hübsch', 'Popelt nur noch heimlich'],
      t: ['Liegt brüllend im Möbelhaus', 'Verweigert das Klo. Aus Prinzip.', 'Will zu Mama. Nein, nicht zu der!', 'Spuckt den Biobrei an die Wand', 'Hält die Luft an, bis ihr nachgebt', 'Isst den verdammten Brokkoli', 'Lässt euch mal allein aufs Klo', 'Zieht die Scheißschuhe selbst an'],
    },
    {
      k: ['Furzt das Schullied, alle Strophen', 'Dichtet Kacklieder in der Aula', 'Ruft durchs Lokal: Papa muss kacken!', 'Rülpst beim Schulfoto', 'Flucht wie Mama beim Einparken', 'Hält einen ganzen Film lang den Mund', 'Furzt nur noch leise', 'Flucht jetzt auf Französisch'],
      c: ['Bringt Läuse für alle mit', 'Spült den Autoschlüssel ins Klo', 'Vergisst den Fisch im Ranzen', 'Klebt Popel unter den Esstisch', 'Kotzt beim Wandertag in die Mütze', 'Putzt das Klo. Und trifft es sogar.', 'Kratzt die Popel wieder ab', 'Wäscht sich die Griffel'],
      f: ['Erzählt der Lehrerin, wie Papa sie nennt', 'Nennt den Nachbarn Arschgeige', 'Fragt Oma, was es mal erbt', 'Findet euer Essen scheiße', 'Zeigt dem Blitzer den Mittelfinger', 'Lügt höflich über euer Essen', 'Nennt den Nachbarn beim Namen', 'Zeigt den Mittelfinger nur in der Tasche'],
      t: ['Sagt zu allem: Mir scheißegal', 'Behauptet, Duschen sei Folter', 'Hat keinen Bock auf Montag', 'Unterschreibt den Tadel mit Popel', 'Stinkt aus Überzeugung', 'Duscht, bevor es jemand riecht', 'Gibt zu: War doch mein Furz', 'Steht auf, ohne zu fluchen'],
    },
    {
      k: ['Kriegt von Oma eine Tröte. Danke, Oma.', 'Rülpst in die Schweigeminute', 'Testet das Echo mit Schimpfwörtern', 'Furzt ins Schulmikrofon', 'Zankt lauter als ihr beide', 'Fährt zwei Wochen ins Zeltlager. Ruhe.', 'Tröte weg. Keiner war es.', 'Rülpst mit geschlossenem Mund'],
      c: ['Flutet das Bad und den Nachbarn drunter', 'Trocknet Kuhfladen auf der Heizung', 'Verstopft das Klo mit Knete', 'Vergräbt die Fernbedienung im Katzenklo', 'Hat was im Haar. Es lebt.', 'Wischt die Kotze selbst weg', 'Wirft die Kuhfladen raus', 'Wechselt freiwillig die Socken'],
      f: ['Bewertet eure Erziehung: ein Stern', 'Nennt den Schiri Vollpfosten', 'Verkauft Lösungen. Alle falsch.', 'Sagt Opa, er riecht nach Keller', 'Fragt die Tante nach ihrem Ex', 'Gibt eurer Erziehung zwei Sterne', 'Schleimt, ohne Geld zu wollen', 'Flucht nur noch innerlich'],
      t: ['Diskutiert, bis ihr heulend aufgebt', 'Macht einen Scheiß. Nämlich gar nichts.', 'Klo putzen? Eher zieht es aus.', 'Isst drei Tage nur Ketchup', 'Sagt: Ihr habt mich doch gewollt', 'Hält sich an den verdammten Plan', 'Gibt nach zwei Stunden auf. Ihr auch.', 'Macht es. Und flucht dabei.'],
    },
    {
      k: ['Übt um Mitternacht Metal-Geschrei', 'Brüllt: Ihr ruiniert mein Leben!', 'Furzt und beschuldigt den Hund', 'Hustet beim Elternabend: Bullshit', 'Flucht im Schlaf. Laut.', 'Ist so beleidigt, dass es still ist', 'Hat Metal satt. Jetzt Harfe.', 'Flucht nur noch ins Kissen'],
      c: ['Im Zimmer lebt was. Es hat Zähne.', 'Züchtet Schimmel. Nennt ihn Jürgen.', 'Kocht Chili. Das Klo ist Zeuge.', 'Stopft Socken hinters Sofa. Seit Mai.', 'Nimmt Deo statt Wasser', 'Räumt auf. Findet den Fußboden.', 'Beerdigt Jürgen mit Würde', 'Lüftet, bevor jemand umkippt'],
      f: ['Nennt euch beim Elternabend Anfänger', 'Stellt Papas Schnarchen ins Netz', 'Sagt zu Mama: Okay, Fossil', 'Schenkt euch ein Buch über Erziehung', 'Fragt, ob ihr das ernst meint. Euer Leben.', 'Sagt: Hab euch lieb, ihr Nasen', 'Findet euch nur noch peinlich, nicht scheiße', 'Löscht das Schnarchvideo'],
      t: ['Drei Stunden zu spät. Mit Pizza. Für sich.', 'Rasiert sich eine Augenbraue ab', 'Familienfest? Nur über eure Leiche', 'Macht das Gegenteil. Egal wovon.', 'Scheißt auf Zimmerlautstärke', 'Umarmt euch vor der ganzen Klasse', 'Übersteht das Familienfest ohne Skandal', 'Bringt euch auch ein Stück Pizza mit'],
    },
  ],
};

// Besondere Karten. n: Anzahl im Stapel bei einem oder bei beiden Humorstapeln.
export const KINDS = {
  noe: { n: [4, 6], name: 'Nö!', def: true, rule: 'Wehrt eine Karte gegen dein Kind ab.' },
  selber: { n: [2, 3], name: 'Selber!', def: true, rule: 'Die Karte trifft stattdessen das Kind, von dem sie kam.' },
  petze: { n: [2, 3], name: 'Petze', rule: 'Der letzte Streich eines anderen Kindes zählt nicht mehr.' },
  mit: { n: [2, 3], name: 'Mitläufer', rule: 'Dein Kind macht den letzten Streich eines anderen Kindes nach.' },
  klau: { n: [2, 3], name: 'Klau', rule: '' },
  frei: { n: [2, 3], name: 'Sturmfrei', rule: 'Spiel sofort zwei weitere Karten.' },
};
export const KLAU = 3;
const SPRUCH = {
  h: {
    noe: ['Das war der Hund', 'Ich war das gar nicht', 'Hab ich nicht gehört', 'Mach ich gleich. Also nie.', 'Heute ist Gegenteiltag', 'Meine Finger waren gekreuzt'],
    selber: ['Selber, selber, lachen alle Kälber', 'Alles zurück, hoch zehn', 'Ich bin Gummi, das prallt ab'],
    petze: ['Das sag ich Mama', 'Ein anonymer Zettel', 'Die Nachbarin hat alles gesehen'],
    mit: ['Will ich auch!', 'Die anderen dürfen das doch auch', 'Guck mal, was ich kann'],
    klau: { k: 'Klaut die Trillerpfeife', c: 'Leiht sich die Unordnung', f: 'Klaut den besten Spruch', t: 'Nimmt den Dickkopf mit' },
    frei: ['Oma passt auf', 'Die Eltern telefonieren', 'Der Babysitter ist eingeschlafen'],
  },
  d: {
    noe: ['Scheiß drauf', 'Kein Bock', 'Mir doch wurscht', 'Der Furz war es, nicht ich', 'Leider gerade auf dem Klo', 'Red mit meinem Rücken'],
    selber: ['Selber, du Stinkstiefel', 'Nimm deinen Mist zurück', 'Wer es riecht, der war es'],
    petze: ['Der Scheiß kommt raus', 'Es gibt Fotos', 'Klatschtante Gerda weiß Bescheid'],
    mit: ['Den Mist kann ich auch', 'Boah, ich auch!', 'Halt mal meinen Saft'],
    klau: { k: 'Krallt sich die Tröte', c: 'Nimmt den Saustall mit', f: 'Klaut das beste Schimpfwort', t: 'Hat jetzt die miesere Laune' },
    frei: ['Oma passt auf. Oma pennt.', 'Eltern platt, Bahn frei', 'Die Eltern streiten übers Navi'],
  },
};

// Kennung einer Karte: Humor, Alter, Eigenschaft, Nummer ('h0k3'), besondere Karten: Art, Humor, Nummer ('noe-h2', 'klau-dc').
const known = new Map();
for (const h of HUMOR) {
  TEXTE[h].forEach((age, a) => { for (const t of TRAITS) age[t].forEach((title, i) => known.set(`${h}${a}${t}${i}`, Object.freeze({ kind: i < 5 ? 'streich' : 'brav', t, v: i < 5 ? UP[i] : DOWN[i - 5], title, h, age: a }))); });
  for (const kind of Object.keys(KINDS)) {
    if (kind === 'klau') for (const t of TRAITS) known.set(`klau-${h}${t}`, Object.freeze({ kind, t, v: KLAU, title: SPRUCH[h].klau[t], h }));
    else SPRUCH[h][kind].forEach((title, i) => known.set(`${kind}-${h}${i}`, Object.freeze({ kind, title, h })));
  }
}
export const cardOf = (id) => (typeof id === 'string' ? known.get(id) || null : null);
export const allCards = () => [...known.keys()];

// Stapel für ein Alter. humor: ['h'], ['d'] oder beide. defence: gibt es in diesem Alter Abwehrkarten?
export function deckFor(age, humor, rnd, defence = true) {
  const ids = humor.flatMap((h) => TRAITS.flatMap((t) => TEXTE[h][age][t].map((_, i) => `${h}${age}${t}${i}`)));
  for (const [kind, x] of Object.entries(KINDS)) {
    if (x.def && !defence) continue;
    const pool = allCards().filter((id) => id.startsWith(kind + '-') && humor.includes(cardOf(id).h));
    ids.push(...rnd.shuffle(pool).slice(0, x.n[humor.length - 1]));
  }
  return rnd.shuffle(ids);
}

// Was in einem Alter anders ist.
export const TWISTS = {
  plus: (t) => `Streiche mit ${TRAIT_NAMES[t]} zählen 1 mehr.`,
  streng: () => 'Alle braven Karten sind 1 stärker.',
  lieb: () => 'Alle braven Karten sind 1 schwächer.',
  hand: () => 'Alle halten eine Karte mehr.',
  stumm: () => '„Nö!“ und „Selber!“ gibt es in diesem Alter nicht.',
  trost: () => 'Das bravste Kind bekommt am Ende dieses Alters 3 Punkte.',
};
export const URKUNDE = 5;
export const TROST = 3;
// Ein Ereignis je Alter und Eigenschaft: [Besonderheit, Titel, Text]
export const EREIGNISSE = {
  h: [
    { k: ['plus', 'Musikgarten', 'Jedes Kind bekommt eine Rassel. Die Erzieherin hat Ohrstöpsel.'], c: ['hand', 'Matschtag', 'Der Wasserhahn im Garten klemmt. Er klemmt auf.'], f: ['streng', 'Oma kommt zu Besuch', 'Alle sollen sich benehmen. Oma hat Schokolade dabei.'], t: ['trost', 'Fotograf im Kindergarten', 'Stillsitzen, lächeln, sauberes Hemd. Genau.'] },
    { k: ['trost', 'Einschulung', 'Eine Aula, achtzig Kinder, ein Mikrofon.'], c: ['plus', 'Ausflug zum Bauernhof', 'Zwölf Gummistiefel sind schon weg.'], f: ['streng', 'Elternsprechtag', 'Die Lehrerin hat eine Liste. Sie ist laminiert.'], t: ['stumm', 'Schwimmkurs', 'Unter Wasser hört dich keiner.'] },
    { k: ['plus', 'Schulkonzert', 'Achtundzwanzig Blockflöten. Kein Notausgang.'], c: ['hand', 'Kindergeburtstag', 'Fünfzehn Kinder, eine Torte, kein Plan.'], f: ['lieb', 'Vertretungsstunde', 'Der Neue heißt Herr Sanft. Er hat noch Hoffnung.'], t: ['trost', 'Wandertag', 'Zwanzig Kilometer. Es nieselt.'] },
    { k: ['plus', 'Sturmfreies Wochenende', 'Die Eltern sind weg, die Boxen sind da.'], c: ['hand', 'Zimmer mit Schloss', 'Der Schlüssel steckt innen.'], f: ['streng', 'Familienfeier', 'Onkel Rüdiger hält eine Rede. Sie hat Kapitel.'], t: ['stumm', 'Urlaub in der Berghütte', 'Kein Netz, keine Ausreden.'] },
  ],
  d: [
    { k: ['plus', 'Flug in den Urlaub', 'Vier Stunden. Reihe 17 hasst euch jetzt schon.'], c: ['hand', 'Magen-Darm im Kindergarten', 'Es kommt aus allen Richtungen. Es kommt zu euch.'], f: ['streng', 'Taufe bei den Schwiegereltern', 'Das schlimmste Schimpfwort kennt es seit gestern.'], t: ['trost', 'Töpfchentraining', 'Ein Erfolg ist, wenn der Teppich überlebt.'] },
    { k: ['lieb', 'Elternabend', 'Drei Stunden auf winzigen Stühlen. Im Thermobecher ist kein Kaffee.'], c: ['plus', 'Läusealarm', 'Alle kratzen sich. Du jetzt auch.'], f: ['trost', 'Neue Nachbarn', 'Sie grillen, sie grüßen, sie ahnen nichts.'], t: ['stumm', 'Zahnarzt', 'Mund auf, Klappe zu.'] },
    { k: ['plus', 'Acht Stunden Stau', 'Alle müssen mal. Keiner kann.'], c: ['hand', 'Übernachtungsparty', 'Neun Kinder, ein Klo.'], f: ['trost', 'Schulaufführung', 'Dein Kind spielt den Baum. Der Baum flucht.'], t: ['streng', 'Gespräch beim Rektor', 'Er hat Kekse hingestellt. Das ist kein gutes Zeichen.'] },
    { k: ['plus', 'Pubertät, Stufe eins', 'Die Türen haben jetzt Gefühle.'], c: ['hand', 'Hausparty', 'Der Teppich war mal beige.'], f: ['streng', 'Abendessen mit der Chefin', 'Die Beförderung hängt an diesem Kind. Viel Glück.'], t: ['lieb', 'Praktikum in Papas Firma', 'Nach zwei Tagen kündigt Papa.'] },
  ],
};
// Kennung eines Ereignisses: Humor, Alter, Eigenschaft ('h2c').
export function eventOf(id) {
  if (typeof id !== 'string' || id.length !== 3 || !HUMOR.includes(id[0]) || !'0123'.includes(id[1]) || !TRAITS.includes(id[2])) return null;
  const [twist, title, text] = EREIGNISSE[id[0]][Number(id[1])][id[2]];
  return { t: id[2], twist, title, text };
}

// Vier Alter, vier Eigenschaften: Jede ist genau einmal dran.
export function drawEvents(humor, rnd) { return rnd.shuffle(TRAITS).map((t, a) => `${rnd.pick(humor)}${a}${t}`); }

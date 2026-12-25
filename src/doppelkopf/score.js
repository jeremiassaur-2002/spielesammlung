// Ansagen und Abrechnung. Grundlage sind die Turnierregeln (Quellen in README.md).
// Parteien: 're' und 'ko' (Kontra). Stufe einer Partei: −1 nichts, 0 Re oder Kontra, 1 keine 90, 2 keine 60, 3 keine 30,
// 4 schwarz.
export const LEVELS = 5;
const other = (p) => (p === 're' ? 'ko' : 're');

// So viele Karten muss man für eine Stufe noch in der Hand haben. size: Karten am Anfang (12, ohne Neunen 10), shift:
// Klärt sich eine Hochzeit erst im zweiten oder dritten Stich, verschiebt sich alles um 1 oder 2.
export const cardsFor = (lvl, size, shift = 0) => size - 1 - lvl - shift;

// Welche Stufen darf jemand mit so vielen Karten jetzt ansagen? own, opp: Stufen der eigenen und der anderen Partei.
// late: Die eigene Partei hat nur noch geantwortet und darf deshalb nichts mehr absagen.
export function levelsFor({ cards, size, shift = 0, own, opp, late = false }) {
  if (late || own >= 4) return [];
  // Übersprungene Stufen zählen mit, deshalb entscheidet die Frist der nächsten offenen.
  if (cards >= cardsFor(own + 1, size, shift)) return Array.from({ length: 4 - own }, (_, i) => own + 1 + i);
  // Erwidern darf man mit einer Karte weniger, aber nur mit Re oder Kontra.
  return own < 0 && opp >= 0 && cards >= cardsFor(opp, size, shift) - 1 ? [0] : [];
}

// Hat die Partei gewonnen? Wer selbst absagt, muss sein Ziel erreichen; sonst reicht es, die Absage der anderen zu brechen.
function reaches(p, augen, tricks, ann, all) {
  const own = ann[p]; const opp = ann[other(p)];
  if (own === 4) return tricks[p] === all;
  if (own > 0) return augen[p] >= 121 + 30 * own;
  if (opp === 4) return tricks[p] > 0;
  if (opp > 0) return augen[p] >= 120 - 30 * opp;
  const alone = ann.ko === 0 && ann.re < 0; // Nur Kontra angesagt: Dann braucht Kontra 121.
  return augen[p] >= ((p === 'ko') === alone ? 121 : 120);
}

// augen, tricks: je Partei, ann: Stufen. special: [{ p, k, seat, to }] Sonderpunkte (nur ohne Solo). old: Kontra spielt gegen die
// beiden Kreuz-Damen. Liefert den Sieger (null: Keine Partei hat ihr Ziel erreicht), alle Posten und den Wert aus Sicht von Re.
export function judge({ augen, tricks, ann, solo = false, old = true, special = [] }) {
  const all = tricks.re + tricks.ko;
  const win = ['re', 'ko'].find((p) => reaches(p, augen, tricks, ann, all)) || null;
  const items = []; const add = (p, k, n = 1) => items.push({ p, k, n });
  if (win) add(win, 'gewonnen');
  for (const p of ['re', 'ko']) {
    const o = other(p);
    // Gibt es einen Sieger, erhöht alles seinen Wert. Sonst zählt es für den, der es geschafft hat.
    for (const l of [1, 2, 3]) if (augen[o] < 120 - 30 * l) add(win || p, 'unter' + (120 - 30 * l));
    if (!tricks[o]) add(win || p, 'schwarz');
  }
  if (win) for (const p of ['re', 'ko']) {
    if (ann[p] >= 0) add(win, 'an-' + p, 2);
    for (let l = 1; l <= ann[p]; l++) add(win, `ab-${p}-${l}`);
  }
  for (const p of ['re', 'ko']) for (let l = 1; l <= ann[other(p)]; l++) if (augen[p] >= 150 - 30 * l) add(p, 'gegen-' + l);
  if (!solo) {
    if (win === 'ko' && old) add('ko', 'alte');
    for (const { p, k, ...who } of special) items.push({ p, k, n: 1, ...who });
  }
  return { win, items, value: items.reduce((x, i) => x + (i.p === 're' ? i.n : -i.n), 0) };
}
// Punkte je Platz: Im Solo zählt es für den Alleinspieler dreifach, die Summe ist immer null.
export const share = (value, isRe, solo) => (isRe ? value * (solo ? 3 : 1) : -value);

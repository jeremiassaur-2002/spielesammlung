// Texte am Tisch. Namen kommen von anderen Handys: erst beim Einsetzen in HTML maskieren (esc).

export const esc = (x) => String(x).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const FACE = ['', 'Füchse', 'Zweier', 'Dreier', 'Vierer', 'Fünfer', 'Sechser'];
const WORD = ['null', 'einen', 'zwei', 'drei', 'vier', 'fünf', 'sechs'];
export const faceName = (v, n = 2) => (v === 1 && n === 1 ? 'Fuchs' : FACE[v]);
export const bidText = (n, v) => `${n} ${faceName(v, n)}`;
export const diceWord = (n) => `${WORD[n] || n} Würfel`;
export const listNames = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} und ${a[a.length - 1]}` : a[0] || '');
const nm = (v, i) => v.p[i].name;

// Zwei Zeilen: klein und groß
export const claim = (v, b) => [`${b.seat === v.me ? 'Du behauptest' : nm(v, b.seat) + ' behauptet'}: Unter allen Bechern ${b.n === 1 ? 'ist' : 'sind'}`, `mindestens ${bidText(b.n, b.v)}`];

function lossText(v, i, n) {
  const last = v.p[i].n === 0;
  const what = last ? (n === 1 ? 'den letzten Würfel' : `die letzten ${diceWord(n)}`) : diceWord(n);
  return i === v.me ? `Du verlierst ${what}${last ? ' und bist raus' : ''}.` : `${nm(v, i)} verliert ${what}${last ? ' und ist raus' : ''}.`;
}
export function verdict(v) {
  const r = v.res; const me = r.bidder === v.me;
  const head = r.count < r.n ? `${me ? 'Du hast' : nm(v, r.bidder) + ' hat'} geflunkert!` : r.count === r.n ? 'Genau getroffen!' : `${me ? 'Du hast' : nm(v, r.bidder) + ' hat'} die Wahrheit gesagt.`;
  const who = r.loss.map((n, i) => (n ? i : -1)).filter((i) => i >= 0);
  if (who.length === 1) return [head, lossText(v, who[0], r.loss[who[0]])];
  const out = who.filter((i) => v.p[i].n === 0);
  const gone = out.length ? ` ${out.length === 1 ? (out[0] === v.me ? 'Du bist raus.' : nm(v, out[0]) + ' ist raus.') : 'Raus: ' + listNames(out.map((i) => (i === v.me ? 'du' : nm(v, i)))) + '.'}` : '';
  return [head, `Alle außer ${me ? 'dir' : nm(v, r.bidder)} verlieren einen Würfel.${gone}`];
}

export function turnText(v) {
  if (v.phase === 'wurf') {
    const w = v.p.map((p, i) => i).filter((i) => v.p[i].n && !v.rolled[i] && i !== v.me);
    return w.length ? `${listNames(w.map((i) => nm(v, i)))} ${w.length > 1 ? 'würfeln' : 'würfelt'} noch.` : '';
  }
  if (v.phase === 'nachwurf') return `${nm(v, v.turn)} würfelt neu …`;
  return v.turn === null ? '' : `${nm(v, v.turn)} überlegt …`;
}

export function tipText(v, t) {
  const pc = Math.round(t.p * 100);
  const b = v.bids[v.bids.length - 1];
  return t.a.t === 'biete' ? `Tipp: ${bidText(t.a.n, t.a.v)} bieten. Das stimmt zu etwa ${pc} Prozent.` : `Tipp: Glaub es nicht. ${bidText(b.n, b.v)} ${b.n === 1 ? 'stimmt' : 'stimmen'} nur zu etwa ${pc} Prozent.`;
}

export function rulesHTML(c) {
  return `<h3>So geht es</h3>
<p>Alle würfeln verdeckt, ${c.dice} Würfel zu Beginn. Jeder sieht nur die eigenen.</p>
<p><b>Bieten:</b> Wer dran ist, behauptet, wie viele Würfel einer Zahl unter allen Bechern zusammen liegen. Der Nächste muss höher bieten: mehr Würfel oder gleich viele mit höherer Zahl. Flunkern ist erlaubt.</p>
<p><b>Füchse:</b> Ein Fuchs zählt bei jeder Zahl mit. Du kannst auch auf Füchse selbst bieten. Sie zählen dann doppelt: 3 Füchse sind mehr als 5 Sechser und weniger als 6 Zweier.</p>
${c.show ? '<p><b>Zeigen:</b> Beim Bieten darfst du eigene Würfel offen hinlegen. Der Rest wird neu geworfen, mindestens einer.</p>' : ''}
<p><b>Zweifeln:</b> ${c.doubt === 'jeder' ? 'Jeder darf ein Gebot anzweifeln, auch wenn er nicht dran ist. Es zählt, wer zuerst tippt.' : 'Statt zu bieten, darfst du das letzte Gebot anzweifeln.'} Dann wird aufgedeckt.</p>
<p><b>Verlieren:</b> Wer falsch liegt, verliert ${c.loss === 'eins' ? 'einen Würfel' : 'so viele Würfel, wie das Gebot daneben lag'}. Stimmt das Gebot ganz genau, verlieren alle außer dem Bieter einen Würfel. Wer recht hatte, beginnt die nächste Runde.</p>
<p>Wer als Letzter noch Würfel hat, gewinnt.</p>`;
}

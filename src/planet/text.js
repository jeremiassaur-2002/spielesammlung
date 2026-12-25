// Planetensiedler: alle Texte. Namen kommen von anderen Handys und werden hier nie als HTML ausgegeben; wer einen Text
// in HTML einsetzt, maskiert ihn mit esc.
import { COST, CARDS, GOALS, GOAL_POINTS, BANK, SHIP, sum } from './rules.js';
import { chipSVG } from './art.js';

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const RES_NAMES = ['Eis', 'Algen', 'Sand', 'Erz', 'Kristall'];
export const many = (n, one, more) => `${n} ${n === 1 ? one : more}`;
export const packText = (p) => p.map((n, i) => (n ? `${n} ${RES_NAMES[i]}` : '')).filter(Boolean).join(', ') || 'nichts';
// Rohstoffe als Reihe kleiner Plaketten
export const packHTML = (p) => `<span class="pk" role="img" aria-label="${packText(p)}">${p.map((n, i) => (n ? `<span><b>${n}</b>${chipSVG(i)}</span>` : '')).join('') || '–'}</span>`;

export const CARD_TEXT = {
  wind: ['Windmaschine', 'Schieb den Sturm auf ein anderes Feld. Das Feld, das er verlässt, liefert dir sofort.'],
  nacht: ['Nachtschicht', 'Such ein Feld aus, an dem du gebaut hast. Es liefert dir sofort.'],
  kapsel: ['Landekapsel', 'Bau eine Kuppel an irgendeiner freien Stelle, auch ohne Tunnel dorthin. Sie kostet wie immer.'],
  funk: ['Frachtfunk', `Bis zum Ende deines Zugs tauschst du ${SHIP} gegen 1, egal wo der Frachter gerade ist.`],
  hilfe: ['Nachbarschaftshilfe', 'Alle, die mehr Punkte haben als du, geben dir einen zufälligen Rohstoff.'],
  kiste: ['Vorratskiste', 'Nimm dir zwei verschiedene Rohstoffe, von denen du gerade keinen hast.'],
  bohrer: ['Schnellbohrer', 'Grab einen Tunnel, ohne dafür zu bezahlen.'],
  fossil: ['Fossil', 'Zählt einen Punkt. Bis zum Ende weißt nur du davon.'],
};
export const GOAL_TEXT = {
  netz: ['Röhrennetz', `${GOALS.netz.need} Tunnel, die alle zusammenhängen`],
  alle: ['Weltreise', 'An allen fünf Landschaften gebaut'],
  stadt: ['Großbaustelle', `${GOALS.stadt.need} Stationen`],
  orte: ['Siedlerfieber', `${GOALS.orte.need} Kuppeln und Stationen zusammen`],
  funde: ['Schatzgräber', `${GOALS.funde.need} Mal gegraben`],
  fracht: ['Stammkunde', `In ${GOALS.fracht.need} deiner Züge beim Frachter getauscht`],
  pech: ['Pechvogel', `${GOALS.pech.need} Mal nach einer 7 beklaut worden`],
};

// ---------- Was gerade passiert ist ----------
export const nameAt = (v, i) => (v.players[i] ? v.players[i].name : '?');
export function eventText(e, v) {
  const me = (i) => i === v.me;
  const has = (i) => (me(i) ? 'Du hast' : nameAt(v, i) + ' hat');
  const is = (i) => (me(i) ? 'Du bist' : nameAt(v, i) + ' ist');
  switch (e.e) {
    case 'start': return me(e.seat) ? 'Du fängst an.' : `${nameAt(v, e.seat)} fängt an.`;
    case 'start2': return `${has(e.seat)} eine Kuppel aufgestellt.`;
    case 'turn': return `${is(e.seat)} dran.`;
    case 'roll': return `${has(e.seat)} ${e.dice[0] + e.dice[1]} gewürfelt.`;
    case 'yield': {
      const mine = v.me !== null && e.got[v.me] ? e.got[v.me] : null;
      if (mine && sum(mine)) return `Du bekommst ${packText(mine)}.`;
      if (e.why === 'roll') return e.got.some(sum) ? 'Diesmal bekommst du nichts.' : 'Diesmal bekommt niemand etwas.';
      const i = e.got.findIndex(sum);
      return i < 0 ? '' : `${nameAt(v, i)} bekommt ${packText(e.got[i])}.`;
    }
    case 'drop': return `${has(e.seat)} ${many(e.n, 'Rohstoff', 'Rohstoffe')} abgegeben, das Lager war zu voll.`;
    case 'storm': return `${has(e.seat)} den Sturm verschoben.`;
    case 'steal': {
      const what = e.r === undefined ? 'einen Rohstoff' : `1 ${RES_NAMES[e.r]}`;
      if (e.help) return me(e.from) ? `Du hast ${nameAt(v, e.seat)} mit ${what} geholfen.` : me(e.seat) ? `${nameAt(v, e.from)} hilft dir mit ${what}.` : `${nameAt(v, e.from)} hilft ${nameAt(v, e.seat)} aus.`;
      return me(e.seat) ? `Du hast bei ${nameAt(v, e.from)} ${what} geklaut.` : me(e.from) ? `${nameAt(v, e.seat)} hat dir ${what} geklaut.` : `${nameAt(v, e.seat)} hat bei ${nameAt(v, e.from)} etwas geklaut.`;
    }
    case 'road': return `${has(e.seat)} einen Tunnel gegraben.`;
    case 'dome': return `${has(e.seat)} eine Kuppel gebaut.`;
    case 'station': return `${has(e.seat)} eine Kuppel zur Station ausgebaut.`;
    case 'dig': return e.card ? `Gefunden: ${CARD_TEXT[e.card][0]}.` : `${has(e.seat)} nach einer Fundkarte gegraben.`;
    case 'card': return me(e.seat) ? `Du spielst „${CARD_TEXT[e.card][0]}“.` : `${nameAt(v, e.seat)} spielt „${CARD_TEXT[e.card][0]}“.`;
    case 'bank': return `${has(e.seat)} ${e.rate * e.times} ${RES_NAMES[e.give]} gegen ${e.times} ${RES_NAMES[e.want]} getauscht.`;
    case 'offer': return me(e.seat) ? `Du bietest ${packText(e.give)} gegen ${packText(e.want)}.` : `${nameAt(v, e.seat)} bietet ${packText(e.give)} gegen ${packText(e.want)}.`;
    case 'counter': return me(e.seat) ? 'Dein Gegenangebot ist raus.' : `${nameAt(v, e.seat)} macht ein Gegenangebot.`;
    case 'deal': return me(e.seat) ? `Getauscht mit ${nameAt(v, e.who)}: ${packText(e.give)} gegen ${packText(e.get)}.` : me(e.who) ? `Getauscht mit ${nameAt(v, e.seat)}: ${packText(e.get)} gegen ${packText(e.give)}.` : `${nameAt(v, e.seat)} und ${nameAt(v, e.who)} haben getauscht.`;
    case 'nodeal': return 'Aus dem Tausch wird nichts.';
    case 'goal': return `${has(e.seat)} „${GOAL_TEXT[e.id][0]}“ geschafft: ${GOAL_POINTS} Punkte.`;
    case 'win': return me(e.seat) ? 'Du hast gewonnen!' : `${nameAt(v, e.seat)} hat gewonnen.`;
    default: return '';
  }
}

// ---------- Regeln ----------
const row = (name, cost, text) => `<div class="rl"><b>${name}</b>${cost}<span>${text}</span></div>`;
export function rulesHTML(cfg) {
  return `<h3>So geht’s</h3>
<p>Ihr besiedelt zusammen einen Planeten. Wer in seinem Zug zuerst <b>${cfg.target} Punkte</b> hat, gewinnt.</p>
<h4>Dein Zug</h4>
<p>Erst würfeln, dann tauschen und bauen, so viel du willst. Jedes Feld mit der gewürfelten Zahl liefert allen, die an einer seiner Ecken gebaut haben: eine Kuppel bringt einen Rohstoff, eine Station zwei. 6 und 8 kommen am häufigsten.</p>
<h4>Bauen</h4>
${row('Tunnel', packHTML(COST.road), 'Schließt an deine Tunnel, Kuppeln oder Stationen an.')}
${row('Kuppel, 1 Punkt', packHTML(COST.dome), 'An einem deiner Tunnel. Zwischen zwei Kuppeln bleibt immer eine Kreuzung frei.')}
${row('Station, 2 Punkte', packHTML(COST.station), 'Ersetzt eine deiner Kuppeln.')}
${row('Grabung', '<span class="pk">3 verschiedene</span>', 'Bringt eine geheime Fundkarte. Eine darfst du je Zug ausspielen, auch vor dem Würfeln.')}
<h4>Tauschen</h4>
<p>Mit den anderen, wie ihr wollt. Mit dem Vorrat ${BANK} gleiche gegen 1. Der Frachter fliegt nach jedem Wurf weiter, um so viele Randfelder wie der kleinere Würfel zeigt. Hast du dort gebaut, wo er gerade hält, tauschst du ${SHIP} gegen 1.</p>
<h4>Bei einer 7 kommt der Sturm</h4>
<p>Wer mehr Rohstoffe hat, als ins Lager passen, gibt den Rest ab. Ins Lager passen 4, dazu einer je Kuppel und zwei je Station. Danach schiebst du den Sturm auf ein beliebiges Feld und klaust einem, der dort gebaut hat, einen Rohstoff. Solange der Sturm da ist, liefert das Feld nichts. In der ersten Runde kommt keine 7.</p>
<h4>Meilensteine</h4>
<p>Drei Ziele je Partie, jedes ${GOAL_POINTS} Punkte wert. Wer eines zuerst schafft, behält die Punkte.</p>
<h4>Fundkarten</h4>
${Object.keys(CARDS).map((k) => `<p><b>${CARD_TEXT[k][0]}.</b> ${CARD_TEXT[k][1]}</p>`).join('')}
<h4>Karte ansehen</h4>
<p>Mit zwei Fingern vergrößern, mit einem verschieben. Tippe auf ein Feld, um zu sehen, was es liefert.</p>`;
}

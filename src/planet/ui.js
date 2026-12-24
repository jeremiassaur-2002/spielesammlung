// Planetensiedler: der Tisch. Zeichnet nur, was in der eigenen Sicht steht (view.js), und meldet Wünsche an die Spielleitung.
import { graph, pips } from './planet.js';
import {
  COST, CARDS, GOALS, GOAL_POINTS, BANK, SHIP, sum, covers, points, allPoints, fossils, buildings, store, startSpots, domeSpots, stationSpots, roadSpots, stormSpots, ownCells, victims, rate, atShip, progress,
} from './rules.js';
import * as art from './art.js';
import { esc, many, RES_NAMES, CARD_TEXT, GOAL_TEXT, packText, packHTML, eventText, rulesHTML, nameAt } from './text.js';
import { nameOf } from '../names.js';
import { sfx, soundOn, setSound } from '../ui/sound.js';
import { askRoll, throwDice, dieSVG } from '../ui/dice.js';

const { INK, K, ICON } = art;
const calm = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const none = () => [0, 0, 0, 0, 0];
const drawDie = (n) => dieSVG(n, { ink: INK });
const CLOSE = '<button type="button" class="pb soft" data-ui="close">Schließen</button>';
const MAX_ZOOM = 3.2;

// Worauf man auf der Karte tippen kann, je nachdem, was man gerade vorhat
const MODES = {
  start: { ask: 'Tippe auf eine leuchtende Kreuzung für deine Kuppel.', ok: 'Hier landen' },
  road: { type: 'edge', ask: 'Wohin soll der Tunnel?', ok: 'Tunnel graben' },
  dome: { type: 'node', ask: 'Wohin soll die Kuppel?', ok: 'Kuppel bauen', level: 1 },
  station: { type: 'node', ask: 'Welche Kuppel wird zur Station?', ok: 'Station bauen', level: 2 },
  storm: { type: 'cell', ask: 'Tippe auf das Feld, auf das der Sturm soll.', ok: 'Sturm hierhin' },
  wind: { type: 'cell', card: true, ask: 'Tippe auf das Feld, auf das der Sturm soll.', ok: 'Sturm hierhin' },
  nacht: { type: 'cell', card: true, ask: 'Welches deiner Felder soll liefern?', ok: 'Dieses Feld' },
  kapsel: { type: 'node', card: true, ask: 'Wo soll die Kapsel landen?', ok: 'Kuppel bauen', level: 1 },
  bohrer: { type: 'edge', card: true, ask: 'Wohin soll der Tunnel?', ok: 'Tunnel graben' },
};

export class Table {
  constructor(root, ctx) {
    Object.assign(this, { root, ctx, p: null, v: null, m: null, seen: 0, log: [], queue: [], running: false, html: {}, timers: new Set(), lost: false, mode: null, trade: null, sheet: null, ask: null, over: false, cam: { x: 0, y: 0, z: 1 }, ship: 0, hinted: false });
    root.innerHTML = `<div class="pt">
      <header class="top"><button type="button" class="sq" data-ui="menu" aria-label="Menü">${ICON.menu}</button><div class="ptt"><h1></h1><p></p></div><button type="button" class="sq" data-ui="rules" aria-label="Regeln">${ICON.rules}</button></header>
      <p class="warn" role="status" hidden></p>
      <div class="who"></div>
      <div class="map">
        <svg viewBox="-195 -200 390 400" role="application" aria-label="Der Planet"><g class="sky"></g><g class="cam"><g class="land"></g><g class="roads" fill="none" stroke-linecap="round"></g><g class="storm"></g><g class="homes"></g><g class="marks"></g></g><g class="orbit"><circle r="${art.ORBIT}" fill="none" stroke="#fff" stroke-opacity=".22" stroke-width="1.5" stroke-dasharray="2 7" stroke-linecap="round"/><g class="ship"><g transform="translate(${art.ORBIT} 0)">${art.SHIP}</g></g></g></svg>
        <button type="button" class="cor tl" data-ui="goals" aria-label="Meilensteine"></button><button type="button" class="cor bl" data-ui="cards" aria-label="Fundkarten"></button><button type="button" class="cor br" data-ui="zoom" aria-label="Vergrößern">${ICON.zoom}</button>
        <p class="tip" role="status" hidden></p>
      </div>
      <div class="low"><div class="say"><div class="dbox"></div><div class="txt" aria-live="polite"><p class="did"></p><p class="todo"></p></div></div><div class="dock" hidden></div></div>
      <div class="tiles"></div>
      <div class="acts"></div><div class="roll" hidden></div>
      <div class="fx" aria-hidden="true"></div>
      <div class="end" hidden></div>
      <div class="lay" hidden></div>
    </div>`;
    this.el = root.firstElementChild;
    for (const k of ['warn', 'who', 'map', 'sky', 'cam', 'land', 'roads', 'homes', 'storm', 'marks', 'ship', 'tl', 'bl', 'br', 'tip', 'dbox', 'did', 'todo', 'dock', 'tiles', 'acts', 'roll', 'fx', 'end', 'lay']) this[k + 'El'] = this.el.querySelector('.' + k);
    this.svg = this.mapEl.querySelector('svg');
    this.skyEl.innerHTML = art.SKY;
    this.el.querySelector('h1').textContent = nameOf('planet');
    this.el.addEventListener('click', (e) => this.click(e));
    this.onKey = (e) => {
      if (e.key === 'Escape') { if (!this.layEl.hidden) this.close(); else if (this.mode && this.canQuit()) this.quit(); }
      if ((e.key === 'Enter' || e.key === ' ') && e.target.closest && e.target.closest('[data-spot]')) { e.preventDefault(); this.pick(Number(e.target.closest('[data-spot]').dataset.spot), e.target.closest('[data-spot]').dataset.type); }
    };
    document.addEventListener('keydown', this.onKey);
    this.gestures();
    this.clock = setInterval(() => this.tick(), 500);
  }
  connect(p) { this.p = p; if (this.v) this.render(); }
  destroy() {
    this.dead = true;
    if (this.ask) this.ask.stop();
    clearInterval(this.clock);
    for (const t of this.timers) clearTimeout(t);
    document.removeEventListener('keydown', this.onKey);
    this.root.innerHTML = '';
  }
  later(ms, fn) { const t = setTimeout(() => { this.timers.delete(t); if (!this.dead) fn(); }, ms); this.timers.add(t); return t; }
  wait(ms) { return new Promise((ok) => { this.later(ms, ok); }); }
  set(k, html) { if (this.html[k] === html) return false; this.html[k] = html; this[k + 'El'].innerHTML = html; return true; }
  act(a) { this.hideTip(); if (this.p) this.p.act(a); if (this.v) this.render(); }

  // ---------- Neue Sicht ----------
  status({ err, lost }) {
    if (err) { this.ctx.toast(err); if (this.ask) { this.ask.stop(); this.ask = null; } }
    if (lost !== undefined) this.lost = lost;
    if (this.v) this.render();
  }
  // Sichten kommen in eine Reihe, damit man Würfel und Ertrag nacheinander sieht. Hängt der Tisch nach, geht es ohne Bewegung weiter.
  show(v, m) {
    this.queue.push({ v, m, at: performance.now() });
    if (!this.running) this.pump();
  }
  async pump() {
    this.running = true;
    try {
      while (this.queue.length && !this.dead) {
        const x = this.queue.shift();
        const quick = !this.v || this.queue.length > 2 || calm() || document.hidden;
        const evs = x.v.ev.filter((e) => e.i > this.seen);
        const roll = evs.find((e) => e.e === 'roll');
        if (roll && !quick) await this.showRoll(roll);
        if (this.dead) return;
        this.commit(x, evs, !!roll && !quick);
        if (!quick && evs.length) { this.effects(evs); await this.wait(evs.some((e) => e.e === 'yield' || e.e === 'steal') ? 650 : 120); }
      }
    } finally { this.running = false; }
  }
  commit({ v, m, at }, evs, rolled) {
    const old = this.v;
    // Der Planet bleibt dasselbe Objekt, solange er gleich ist: Nachbarschaften und Zeichnung entstehen nur einmal.
    const shape = JSON.stringify(v.b);
    if (old && shape === this.shape) v.b = old.b; else { this.shape = shape; this.fresh = true; this.cam = { x: 0, y: 0, z: 1 }; }
    this.v = v; this.m = m;
    this.end = m.left === null || m.left === undefined ? null : at + m.left;
    if (evs.length) this.seen = evs[evs.length - 1].i;
    if (old && v.ev.length && v.ev[v.ev.length - 1].i < this.seen) this.seen = v.ev[v.ev.length - 1].i;
    for (const e of evs) { if (e.e === 'start') this.log = []; const t = eventText(e, v); if (t) this.log.push([e.seat === undefined ? (e.got && v.me !== null && sum(e.got[v.me]) ? v.me : -1) : e.seat, t]); }
    if (this.log.length > 90) this.log.splice(0, this.log.length - 90);
    if (!v.dice) { this.dboxEl.innerHTML = ''; this.dice = null; } else if (!rolled && this.dice !== v.dice.join()) this.putDice(v.dice);
    if (this.sheet && this.sheet.live) { const { live } = this.sheet; if (live() === false) this.close(); }
    this.autoMode(old);
    this.render();
    const mine = (x) => x && x.me !== null && (x.phase === 'drop' ? !!x.drop[x.me] : x.phase !== 'over' && x.turn === x.me);
    if (mine(v) && !(mine(old) && old.phase === v.phase && v.phase !== 'drop') && (v.phase !== 'main' && v.phase !== 'storm')) { if (old) sfx.turn(); if (old && navigator.vibrate) { try { navigator.vibrate(25); } catch { /* egal */ } } }
    if (v.phase === 'drop' && v.me !== null && v.drop[v.me] && !(this.sheet && this.sheet.id === 'drop')) this.dropSheet();
    if (v.phase === 'over') { if (!this.over) { this.over = true; this.close(); this.later(old ? 1500 : 0, () => { if (this.v.phase === 'over') this.renderEnd(); }); } else if (!this.endEl.hidden) this.renderEnd(); } else { this.over = false; this.endEl.hidden = true; }
  }
  // Was man gerade auf der Karte sucht. Aufbau und Sturm beginnen von selbst, alles andere wählt man.
  autoMode() {
    const v = this.v; const my = v.me !== null && v.turn === v.me;
    const k = my && v.phase === 'setup' ? 'start' : my && v.phase === 'storm' ? 'storm' : null;
    if (k) { if (!this.mode || this.mode.k !== k || (k === 'start' && this.mode.placed !== v.placed)) this.mode = { k, placed: v.placed }; } else if (this.mode && (!my || ['start', 'storm'].includes(this.mode.k) || !(v.phase === 'main' || (v.phase === 'roll' && MODES[this.mode.k].card)))) this.mode = null;
    if (!this.mode) return;
    const { list } = this.spots();
    if (this.mode.pick !== undefined && this.mode.k !== 'start' && !list.includes(this.mode.pick)) delete this.mode.pick;
  }
  putDice(d) { this.dice = d.join(); this.dboxEl.innerHTML = `<div class="dice">${d.map((n) => `<span class="die-box">${drawDie(n)}</span>`).join('')}</div>`; }
  async showRoll(e) {
    const { v } = this;
    this.dice = e.dice.join();
    this.didEl.textContent = e.seat === v.me ? 'Du würfelst …' : `${nameAt(v, e.seat)} würfelt …`;
    this.todoEl.textContent = '';
    this.dboxEl.innerHTML = '<div></div>';
    sfx.deal(5);
    await throwDice(this.dboxEl.firstElementChild, e.dice, { ms: 800, draw: drawDie });
    await this.wait(150);
  }

  // ---------- Zeichnen ----------
  get my() { const v = this.v; return v.me !== null && v.turn === v.me; }
  get busy() { return !!(this.p && this.p.busy); }
  render() {
    const { v } = this;
    this.el.classList.toggle('mine', this.my && v.phase !== 'over');
    this.el.querySelector('.ptt p').textContent = `Wer zuerst ${v.cfg.target} Punkte hat`;
    this.renderWarn(); this.renderWho(); this.renderMap(); this.renderCorners(); this.renderSay(); this.renderDock(); this.renderTiles(); this.renderActs();
  }
  renderWarn() {
    const { v, m } = this;
    let h = '';
    if (this.lost) h = 'Der Spielleiter ist gerade nicht erreichbar. Das Spiel wartet so lange.';
    else if (v.me !== null && m.away[v.me]) h = 'Ein Computer spielt gerade für dich. <button type="button" data-ui="back">Selbst weiterspielen</button>';
    else if (v.me === null) h = 'Du schaust zu.';
    this.set('warn', h); this.warnEl.hidden = !h;
  }
  // Mitspieler in Sitzordnung, man selbst zuerst
  renderWho() {
    const { v, m } = this; const from = v.me === null ? 0 : v.me;
    this.whoEl.className = `who n${v.n}`;
    this.set('who', v.players.map((_, k) => (from + k) % v.n).map((i) => {
      const p = v.players[i]; const pts = i === v.me ? allPoints(v, i) : points(v, i); const on = v.phase === 'drop' ? !!v.drop[i] : v.phase !== 'over' && v.turn === i;
      const full = v.count[i] > store(v, i);
      return `<button type="button" class="pl${i === v.me ? ' me' : ''}${on ? ' on' : ''}${m.away[i] ? ' off' : ''}" data-seat="${i}" aria-label="${esc(p.name)}, ${art.SEAT_NAMES[i]}, ${many(pts, 'Punkt', 'Punkte')}, ${many(v.count[i], 'Rohstoff', 'Rohstoffe')}, ${many(v.hands[i], 'Fundkarte', 'Fundkarten')}${on ? ', ist dran' : ''}"><span class="nm"><i style="background:${art.SEATS[i]}"></i><b>${i === v.me ? 'Du' : esc(p.name)}</b></span><span class="nr"><strong>${pts}</strong><span class="${full ? 'full' : ''}">${ICON.box}${v.count[i]}</span><span>${ICON.card}${v.hands[i]}</span></span></button>`;
    }).join(''));
  }
  renderMap() {
    const { v } = this;
    if (this.fresh) { this.fresh = false; this.set('land', art.land(v.b)); this.ship = art.shipAngle(v.b, v.ship); this.shipEl.style.transition = 'none'; this.shipAt = v.ship; this.placeCam(); }
    const q = art.sizeOf(v.b);
    this.set('roads', v.road.map((o, e) => (o < 0 ? '' : `<g data-e="${e}">${art.road(v.b, e, o, q)}</g>`)).join(''));
    this.set('homes', v.own.map((o, k) => (o < 0 ? '' : `<g transform="translate(${art.px(v.b.nodes[k]).join(' ')}) scale(${q})"><g data-n="${k}">${art.home(v.lvl[k], o)}</g></g>`)).join(''));
    this.set('storm', art.swirl(v.b, v.storm));
    if (this.shipAt !== v.ship) { // immer im Uhrzeigersinn weiter
      const to = art.shipAngle(v.b, v.ship); this.ship += ((to - this.ship) % 360 + 360) % 360; this.shipAt = v.ship; this.shipEl.style.transition = '';
    }
    this.shipEl.style.transform = `rotate(${this.ship}deg)`;
    this.shipEl.classList.toggle('near', v.me !== null && v.phase !== 'setup' && atShip(v, v.me));
    this.renderMarks();
  }
  spots() {
    const { v, mode } = this;
    if (!mode) return { type: null, list: [] };
    const me = v.me;
    switch (mode.k) {
      case 'start': return { type: 'node', list: startSpots(v), edges: mode.pick === undefined ? [] : graph(v.b).nodeEdges[mode.pick].filter((e) => v.road[e] < 0) };
      case 'road': case 'bohrer': return { type: 'edge', list: roadSpots(v, me) };
      case 'dome': return { type: 'node', list: domeSpots(v, me) };
      case 'kapsel': return { type: 'node', list: startSpots(v) };
      case 'station': return { type: 'node', list: stationSpots(v, me) };
      case 'nacht': return { type: 'cell', list: ownCells(v, me) };
      default: return { type: 'cell', list: stormSpots(v) };
    }
  }
  renderMarks() {
    const { v, mode } = this;
    if (!mode) { this.set('marks', ''); return; }
    const { type, list, edges = [] } = this.spots(); const q = art.sizeOf(v.b); const col = art.SEATS[v.me];
    const spot = (t, k, inner, name, cls = '') => `<g class="spot ${cls}" data-spot="${k}" data-type="${t}" role="button" tabindex="0" aria-label="${name}">${inner}</g>`;
    const near = (k) => graph(v.b).nodeCells[k].map((c) => v.b.cells[c]).filter((c) => c.res >= 0).map((c) => `${RES_NAMES[c.res]} ${c.num}`).join(', ');
    const edgeName = (e) => 'Tunnel zwischen ' + v.b.edges[e].map((k) => near(k) || 'Sturmpol').join(' und ');
    const seg = (e, on) => { const s = art.segment(v.b, e, q); return spot('edge', e, on ? art.road(v.b, e, v.me, q) : `<path d="${s.d}" stroke="${INK}" stroke-width="${10 * q}"/><path class="glow" d="${s.d}" stroke="#fff" stroke-width="${6 * q}" stroke-dasharray="1 8"/>`, edgeName(e), on ? 'on' : ''); };
    let h = '';
    if (type === 'cell') h = list.map((c) => (c === mode.pick || mode.k === 'nacht' ? spot('cell', c, `<path d="${art.cellPath(v.b, c)}" class="${c === mode.pick ? 'sel' : 'may'}"/>${c === mode.pick && mode.k !== 'nacht' ? art.swirl(v.b, c, 'ghost') : ''}`, cellName(v, c), c === mode.pick ? 'on' : '') : spot('cell', c, `<path d="${art.cellPath(v.b, c)}" class="free"/>`, cellName(v, c)))).join('');
    if (type === 'edge') h = `<g fill="none" stroke-linecap="round">${list.map((e) => seg(e, e === mode.pick)).join('')}</g>`;
    if (type === 'node') {
      h = `<g fill="none" stroke-linecap="round">${edges.map((e) => seg(e, e === mode.edge)).join('')}</g>`;
      h += list.map((k) => {
        const [x, y] = art.px(v.b.nodes[k]); const on = k === mode.pick;
        const hide = mode.k === 'start' && mode.pick !== undefined && !on;
        const inner = on ? `<g transform="translate(${x} ${y}) scale(${q * 1.12})">${art.home(MODES[mode.k].level || 1, v.me)}</g>` : `<circle class="glow" cx="${x}" cy="${y}" r="${(mode.k === 'station' ? 15 : 7.5) * q}" ${mode.k === 'station' ? 'fill="none" stroke="#fff" stroke-width="3"' : `fill="${col === '#ffffff' ? '#fff' : col}" stroke="${INK}" stroke-width="2.5"`}/>`;
        return spot('node', k, inner, 'Kreuzung ' + near(k), (on ? 'on' : '') + (hide ? ' dimmed' : ''));
      }).join('');
    }
    this.set('marks', h);
  }
  renderCorners() {
    const { v } = this;
    this.set('tl', `${ICON.flag}<b>Ziele</b><span class="gs">${v.goals.map((g) => `<i style="${g.by === null ? '' : `background:${art.SEATS[g.by]}`}"></i>`).join('')}</span>`);
    const n = v.me === null ? 0 : v.cards[v.me].length;
    this.blEl.hidden = !n;
    this.set('bl', `${ICON.cards}<b>${n}</b>`);
    this.blEl.setAttribute('aria-label', many(n, 'Fundkarte', 'Fundkarten') + ' ansehen');
    this.blEl.classList.toggle('hot', this.my && !v.played && v.phase === 'roll' && v.me !== null && v.cards[v.me].some((c) => !this.cardBlock(c)));
  }
  renderSay() {
    const { v, mode } = this; const wait = nameAt(v, v.turn);
    const last = [...v.ev].reverse().find((e) => !['answer', 'nodeal', 'start'].includes(e.e) && eventText(e, v));
    let did = last ? eventText(last, v) : ''; let todo = '';
    if (last && last.e === 'yield' && last.why === 'roll' && v.dice) did = `${eventText({ e: 'roll', seat: v.turn, dice: v.dice }, v)}`;
    if (last && last.e === 'yield' && last.why === 'roll') todo = eventText(last, v);
    if (last && last.e === 'turn') did = this.my ? 'Du bist dran.' : `${wait} ist dran.`;
    if (v.phase === 'setup') { did = this.my ? (v.placed < v.n ? 'Stell deine erste Kuppel auf.' : 'Jetzt deine zweite Kuppel.') : `${wait} sucht einen Bauplatz.`; todo = this.my && v.placed >= v.n ? 'Von den Feldern daneben bekommst du gleich Rohstoffe.' : ''; }
    if (mode) { todo = mode.k === 'start' && mode.pick !== undefined ? (mode.edge === undefined ? 'Und in welche Richtung geht der erste Tunnel?' : 'Passt es so?') : MODES[mode.k].ask; if (!['start', 'storm'].includes(mode.k)) { did = MODES[mode.k].card ? CARD_TEXT[mode.k][0] : { road: 'Neuer Tunnel', dome: 'Neue Kuppel', station: 'Neue Station' }[mode.k]; } }
    else if (v.phase === 'drop') { const l = Object.keys(v.drop).map(Number); todo = v.me !== null && v.drop[v.me] ? '' : `${l.map((i) => nameAt(v, i)).join(' und ')} ${l.length === 1 ? 'muss' : 'müssen'} erst abgeben.`; } else if (v.phase === 'storm') todo = `${wait} schiebt den Sturm weiter.`;
    if (v.phase === 'over') todo = '';
    if (this.busy && this.my) todo = 'Einen Moment …';
    this.didEl.textContent = did; this.todoEl.textContent = todo;
  }
  renderTiles() {
    const { v } = this;
    this.tilesEl.hidden = v.me === null;
    if (v.me === null) return;
    const r = v.res[v.me]; const cap = store(v, v.me); const n = sum(r);
    this.set('tiles', r.map((x, i) => `<div class="ptl" data-r="${i}" style="background:${art.LAND[i]}"><span>${art.resSVG(i)}<strong>${x}</strong></span>${RES_NAMES[i]}</div>`).join('') + `<p class="cap${n > cap ? ' full' : ''}">Lager ${n} von ${cap}</p>`);
  }

  // ---------- Knöpfe unten ----------
  renderActs() {
    const { v, mode } = this;
    const rollNow = this.my && v.phase === 'roll' && !mode && !this.busy;
    this.rollEl.hidden = !rollNow; this.actsEl.hidden = rollNow || v.me === null;
    if (rollNow) {
      if (!this.ask) this.ask = askRoll(this.rollEl, { mode: v.cfg.roll, label: 'Würfeln', hint: 'Schüttle dein Handy', onRoll: () => { this.ask = { stop() {} }; this.act({ t: 'roll' }); } });
      return;
    }
    if (this.ask && !(this.my && v.phase === 'roll' && this.busy)) { this.ask.stop(); this.ask = null; }
    const b = (ui, text, cls = '', off = false) => `<button type="button" class="pb ${cls}" data-ui="${ui}"${off ? ' disabled' : ''}>${text}</button>`;
    let h = '';
    if (v.phase === 'over') h = b('result', 'Ergebnis', 'hot');
    else if (mode) {
      const ready = mode.pick !== undefined && (mode.k !== 'start' || mode.edge !== undefined) && (mode.k !== 'storm' || this.from() !== null);
      h = (this.canQuit() ? b('quit', 'Abbrechen') : '') + b('ok', MODES[mode.k].ok, 'hot wide', !ready || this.busy);
    } else if (v.phase === 'drop' && v.drop[v.me]) h = b('drop', `${v.drop[v.me]} abgeben`, 'hot');
    else if (this.my && v.phase === 'main') h = b('build', 'Bauen', 'hot', this.busy) + b('trade', 'Tauschen', atShip(v, v.me) || v.funk ? 'ship' : '', this.busy) + b('end', 'Fertig', '', this.busy);
    else h = b('build', 'Baukosten') + b('log', 'Verlauf');
    this.set('acts', h);
  }
  canQuit() { return !!this.mode && !['start', 'storm'].includes(this.mode.k); }
  quit() { this.mode = null; this.render(); }
  // Bei wem wird geklaut? null: noch wählen, undefined: niemand da
  from() {
    const l = victims(this.v, this.mode.pick, this.v.me);
    if (!l.length) return undefined;
    if (l.length === 1) return l[0];
    return l.includes(this.mode.from) ? this.mode.from : null;
  }
  confirm() {
    const { mode } = this; const { k, pick } = mode;
    const what = { node: pick, edge: pick, cell: pick }; const key = k === 'start' ? 'node' : MODES[k].type;
    const a = k === 'start' ? { t: 'start', node: pick, edge: mode.edge } : MODES[k].card ? { t: 'card', card: k, [key]: what[key] } : { t: k, [key]: what[key] };
    if (k === 'storm') { const f = this.from(); if (f !== undefined) a.from = f; }
    this.mode = null;
    this.act(a);
  }

  // ---------- Kasten über den Rohstoffen: Angebote und Sturmopfer ----------
  renderDock() {
    const { v, mode } = this; let h = '';
    if (mode && mode.k === 'storm' && mode.pick !== undefined && victims(v, mode.pick, v.me).length > 1) {
      h = `<p><b>Bei wem willst du klauen?</b></p><div class="opts">${victims(v, mode.pick, v.me).map((i) => `<button type="button" class="${mode.from === i ? 'on' : ''}" aria-pressed="${mode.from === i}" data-from="${i}"><i class="pdot" style="background:${art.SEATS[i]}"></i>${esc(nameAt(v, i))} <small>${v.count[i]} im Lager</small></button>`).join('')}</div>`;
    } else if (v.offer && !mode) h = v.turn === v.me ? this.myOffer() : this.theirOffer();
    this.set('dock', h); this.dockEl.hidden = !h;
  }
  myOffer() {
    const { v } = this; const o = v.offer;
    const rows = v.players.map((p, i) => i).filter((i) => i !== v.me).map((i) => {
      const a = o.answers[i]; const nm = `<i class="pdot" style="background:${art.SEATS[i]}"></i><b>${esc(nameAt(v, i))}</b>`;
      if (a === undefined) return `<li>${nm}<span>überlegt …</span></li>`;
      if (a === 0) return `<li class="no">${nm}<span>möchte nicht</span></li>`;
      if (a === 1) return `<li>${nm}<span>ist dabei</span><button type="button" class="mini" data-deal="${i}">Tauschen</button></li>`;
      return `<li>${nm}<span>gibt ${packHTML(a.give)} für ${packHTML(a.want)}</span><button type="button" class="mini" data-deal="${i}"${covers(v.res[v.me], a.want) ? '' : ' disabled'}>Tauschen</button></li>`;
    }).join('');
    return `<div class="of"><p>Du gibst ${packHTML(o.give)} für ${packHTML(o.want)}</p><button type="button" class="mini soft" data-ui="cancel">Zurückziehen</button></div><ul>${rows}</ul>`;
  }
  theirOffer() {
    const { v } = this; const o = v.offer; const a = v.me === null ? 0 : o.answers[v.me]; const who = esc(nameAt(v, v.turn));
    const head = `<p><b>${who}</b> gibt ${packHTML(o.give)} für ${packHTML(o.want)}</p>`;
    if (v.me === null) return head;
    if (a !== undefined) return `${head}<p class="small">${a === 0 ? 'Du hast abgelehnt.' : a === 1 ? `Du hast zugesagt. ${who} entscheidet.` : `Dein Gegenangebot liegt bei ${who}.`}</p>`;
    const can = covers(v.res[v.me], o.want);
    return `${head}<div class="opts"><button type="button" class="yes" data-ui="yes"${can ? '' : ' disabled'}>${can ? 'Annehmen' : 'Hast du nicht'}</button><button type="button" data-ui="no">Ablehnen</button><button type="button" data-ui="counter">Gegenangebot</button></div>`;
  }

  // ---------- Karte: tippen, schieben, vergrößern ----------
  placeCam() {
    const c = this.cam; c.z = Math.max(1, Math.min(MAX_ZOOM, c.z));
    const max = (c.z - 1) * 185; c.x = Math.max(-max, Math.min(max, c.x)); c.y = Math.max(-max, Math.min(max, c.y));
    if (c.z < 1.02) { c.x = 0; c.y = 0; }
    this.camEl.setAttribute('transform', `translate(${c.x.toFixed(1)} ${c.y.toFixed(1)}) scale(${c.z.toFixed(3)})`);
    const big = c.z > 1.05;
    this.el.classList.toggle('zoomed', big);
    if (this.big !== big) { this.big = big; this.brEl.innerHTML = big ? ICON.whole : ICON.zoom; this.brEl.setAttribute('aria-label', big ? 'Ganzen Planeten zeigen' : 'Vergrößern'); }
  }
  // Bildschirmpunkt in Koordinaten der Zeichnung (view) oder des Planeten (cam)
  point(x, y, g = this.svg) { const m = g.getScreenCTM(); return m ? new DOMPoint(x, y).matrixTransform(m.inverse()) : { x: 0, y: 0 }; }
  zoomAt(x, y, z) {
    const p = this.point(x, y); const c = this.cam; const k = Math.max(1, Math.min(MAX_ZOOM, z)) / c.z;
    c.x = p.x - (p.x - c.x) * k; c.y = p.y - (p.y - c.y) * k; c.z *= k;
    this.placeCam();
  }
  gestures() {
    const pts = new Map(); let start = null; let moved = false; let pinch = null;
    const el = this.svg;
    const mid = () => { const [a, b] = [...pts.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) }; };
    el.addEventListener('pointerdown', (e) => {
      if (pts.size >= 2) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { el.setPointerCapture(e.pointerId); } catch { /* egal */ }
      if (pts.size === 1) { start = { x: e.clientX, y: e.clientY }; moved = false; } else { pinch = mid(); moved = true; }
    });
    el.addEventListener('pointermove', (e) => {
      const p = pts.get(e.pointerId);
      if (!p) return;
      const o = { ...p }; p.x = e.clientX; p.y = e.clientY;
      if (pts.size === 2 && pinch) {
        const n = mid(); const a = this.point(pinch.x, pinch.y); const b = this.point(n.x, n.y);
        this.cam.x += b.x - a.x; this.cam.y += b.y - a.y;
        this.zoomAt(n.x, n.y, this.cam.z * (n.d / Math.max(20, pinch.d)));
        pinch = n;
        return;
      }
      if (!moved && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 9) return;
      moved = true;
      if (this.cam.z > 1) { const a = this.point(o.x, o.y); const b = this.point(p.x, p.y); this.cam.x += b.x - a.x; this.cam.y += b.y - a.y; this.placeCam(); }
    });
    const up = (e) => {
      if (!pts.delete(e.pointerId)) return;
      pinch = null;
      if (e.type === 'pointerup' && !moved && !pts.size) this.tap(e.clientX, e.clientY);
      if (pts.size === 1) moved = true;
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', (e) => { e.preventDefault(); this.zoomAt(e.clientX, e.clientY, this.cam.z * Math.exp(-e.deltaY * 0.0016)); }, { passive: false });
  }
  // Der nächste mögliche Platz zählt, man muss ihn nicht genau treffen.
  tap(cx, cy) {
    if (!this.v) return;
    const { v, mode } = this; const p = this.point(cx, cy, this.camEl);
    const cell = this.cellAt(p);
    if (mode && !this.busy) {
      const { type, list, edges = [] } = this.spots();
      if (type === 'cell') { if (cell !== null && list.includes(cell)) this.pick(cell, 'cell'); else if (cell !== null) this.tip(mode.k === 'nacht' ? 'Dort hast du nichts gebaut.' : 'Da ist der Sturm schon.'); return; }
      const far = 30 / Math.min(this.cam.z, 1.6); let best = null;
      const look = (t, l, at, plus = 0) => { for (const k of l) { const [x, y] = at(k); const d = Math.hypot(x - p.x, y - p.y) + plus; if (d < far && (!best || d < best.d)) best = { t, k, d }; } };
      const nodeAt = (k) => art.px(v.b.nodes[k]); const edgeAt = (e) => art.segment(v.b, e).mid;
      if (type === 'node') look('node', list, nodeAt, mode.k === 'start' && mode.pick !== undefined ? 6 : 0);
      look('edge', type === 'edge' ? list : edges, edgeAt);
      if (best) this.pick(best.k, best.t); else this.tip(type === 'node' ? 'Tippe auf einen der leuchtenden Punkte.' : 'Tippe auf eine der gepunkteten Linien.');
      return;
    }
    if (cell === null) { this.hideTip(); return; }
    this.tip(cellInfo(v, cell), 4200);
  }
  cellAt(p) {
    const { b } = this.v;
    if (Math.hypot(p.x, p.y) > art.R + 8) return null;
    let best = null; // Felder sind konvex: Ecken im Kreis prüfen, am Rand zählt das nächste
    b.cells.forEach((c, i) => {
      const q = c.n.map((k) => art.px(b.nodes[k])); let worst = Infinity;
      q.forEach((a, j) => { const n = q[(j + 1) % q.length]; const len = Math.hypot(n[0] - a[0], n[1] - a[1]) || 1; worst = Math.min(worst, ((n[0] - a[0]) * (p.y - a[1]) - (n[1] - a[1]) * (p.x - a[0])) / len); });
      if (!best || worst > best.d) best = { i, d: worst };
    });
    return best ? best.i : null;
  }
  pick(k, type) {
    const { mode } = this;
    if (!mode || this.busy) return;
    if (type === 'edge' && mode.k === 'start') mode.edge = k;
    else { if (mode.pick !== k) { delete mode.from; if (mode.k === 'start') delete mode.edge; } mode.pick = k; }
    sfx.chip(); this.hideTip(); this.render();
    const again = this.marksEl.querySelector(`[data-spot="${k}"][data-type="${type}"]`);
    if (again && document.activeElement === document.body && this.keys) again.focus({ preventScroll: true });
  }
  tip(text, ms = 2600) { this.tipEl.textContent = text; this.tipEl.hidden = false; clearTimeout(this.tipT); this.tipT = this.later(ms, () => this.hideTip()); }
  hideTip() { this.tipEl.hidden = true; }

  // ---------- Bewegung ----------
  at(x, y) { const m = this.camEl.getScreenCTM(); const o = this.el.getBoundingClientRect(); const p = new DOMPoint(x, y).matrixTransform(m); return { x: p.x - o.left, y: p.y - o.top }; }
  spotOf(el) { const o = this.el.getBoundingClientRect(); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2 - o.left, y: r.top + r.height / 2 - o.top }; }
  home(i, r) { return (i === this.v.me && this.tilesEl.querySelector(`[data-r="${r}"]`)) || this.whoEl.querySelector(`[data-seat="${i}"]`); }
  fly(html, a, b, delay = 0) {
    if (this.fxEl.childElementCount > 24) return;
    const s = document.createElement('span'); s.innerHTML = html; this.fxEl.appendChild(s);
    const t = (p, k) => `translate(${p.x - 14}px,${p.y - 14}px) scale(${k})`;
    const an = s.animate([{ transform: t(a, 0.4), opacity: 0 }, { transform: t({ x: a.x, y: a.y - 10 }, 1.15), opacity: 1, offset: 0.25 }, { transform: t(b, 0.8), opacity: 1, offset: 0.92 }, { transform: t(b, 0.5), opacity: 0 }], { duration: 760, delay, easing: 'cubic-bezier(.4,0,.3,1)', fill: 'both' });
    an.onfinish = () => s.remove(); an.oncancel = () => s.remove();
  }
  effects(evs) {
    const { v } = this;
    const pop = (sel) => { const e = this.camEl.querySelector(sel); if (e) e.animate([{ transform: 'scale(.2)' }, { transform: 'scale(1.35)', offset: 0.6 }, { transform: 'scale(1)' }], { duration: 420, easing: 'ease-out' }); };
    for (const e of evs) {
      if (e.e === 'yield') {
        let k = 0;
        for (const c of e.cells) {
          const f = this.landEl.querySelector(`[data-c="${c}"]`); if (f) f.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(1.35)' }, { filter: 'brightness(1)' }], { duration: 800 });
          const { res, x, y } = v.b.cells[c];
          for (const n of v.b.cells[c].n) if (v.own[n] >= 0 && e.got[v.own[n]][res]) { const to = this.home(v.own[n], res); if (to) this.fly(art.chipSVG(res), this.at(x * K, y * K), this.spotOf(to), 60 * k++); }
        }
        if (v.me !== null && sum(e.got[v.me])) sfx.chip();
      }
      if (e.e === 'steal') { const a = this.home(e.from, e.r); const b = this.home(e.seat, e.r); if (a && b) this.fly(e.r === undefined ? `<svg class="rc" viewBox="-14 -14 28 28"><circle r="13" fill="#fff" stroke="${INK}" stroke-width="2"/><text y="6" text-anchor="middle" font-size="17" font-weight="800" fill="${INK}">?</text></svg>` : art.chipSVG(e.r), this.spotOf(a), this.spotOf(b), 200); }
      if (e.e === 'deal') [[e.give, e.seat, e.who], [e.get, e.who, e.seat]].forEach(([p, i, j]) => p.forEach((n, r) => { for (let k = 0; k < Math.min(n, 3); k++) { const a = this.home(i, r); const b = this.home(j, r); if (a && b) this.fly(art.chipSVG(r), this.spotOf(a), this.spotOf(b), k * 70); } }));
      if (e.e === 'dome' || e.e === 'station' || e.e === 'start2') { pop(`[data-n="${e.node}"]`); sfx.card(); }
      if (e.e === 'road' || e.e === 'start2') { const g = this.roadsEl.querySelector(`[data-e="${e.edge}"]`); if (g) g.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300 }); if (e.e === 'road') sfx.card(); }
      if (e.e === 'storm') { sfx.bomb(); const g = this.stormEl.firstElementChild; if (g) g.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450 }); }
      if (e.e === 'dig' && e.card) { sfx.magic(); this.found(e.card); }
      if (e.e === 'card' || e.e === 'goal') this.banner(e);
      if (e.e === 'win') sfx.win();
    }
  }
  // Karte ausgespielt oder Meilenstein geschafft: kurz groß zeigen
  banner(e) {
    const goal = e.e === 'goal'; const t = goal ? GOAL_TEXT[e.id] : CARD_TEXT[e.card];
    if (!goal && e.seat === this.v.me) return;
    const d = document.createElement('div'); d.className = 'ban'; d.style.setProperty('--c', art.SEATS[e.seat]);
    d.innerHTML = `${goal ? ICON.flag : art.cardSVG(e.card)}<div><b>${t[0]}</b><span>${esc(e.seat === this.v.me ? 'Du' : nameAt(this.v, e.seat))}${goal ? `, ${GOAL_POINTS} Punkte` : ''}</span></div>`;
    this.mapEl.appendChild(d); if (goal) sfx.win(); else sfx.card();
    this.later(2300, () => d.remove());
  }
  found(k) { this.open('found', `<div class="found">${art.cardSVG(k)}<h3>${CARD_TEXT[k][0]}</h3><p>${CARD_TEXT[k][1]}</p></div>${k !== 'fossil' ? `<p class="small">${this.v.played ? 'In diesem Zug hast du schon eine Karte gespielt, die nächste geht ab deinem nächsten Zug.' : 'Du darfst sie gleich ausspielen, aber nur eine Karte je Zug.'}</p>` : ''}<button type="button" class="pb hot" data-ui="close">Gut</button>`); }
  tick() {
    if (!this.v) return;
    const s = this.end === null || this.end === undefined ? null : Math.max(0, Math.ceil((this.end - performance.now()) / 1000));
    let t = this.whoEl.querySelector('.time');
    const on = this.whoEl.querySelector('.pl.on');
    if (s === null || !on) { if (t) t.remove(); return; }
    if (!t || t.parentNode !== on) { if (t) t.remove(); t = document.createElement('em'); t.className = 'time'; on.appendChild(t); }
    t.textContent = s; t.classList.toggle('low-t', s <= 10);
  }

  // ---------- Blätter von unten ----------
  open(id, html, { live = null, locked = false } = {}) {
    this.sheet = { id, live, locked };
    this.layEl.innerHTML = `<div class="psh" role="dialog" aria-modal="true">${html}</div>`;
    this.layEl.hidden = false;
    const b = this.layEl.querySelector('button:not(:disabled)'); if (b) b.focus({ preventScroll: true });
  }
  // Inhalt tauschen, ohne dass das Blatt neu hochfährt
  redraw(html) { const s = this.layEl.firstElementChild; const y = s.scrollTop; const f = document.activeElement && document.activeElement.dataset ? { ...document.activeElement.dataset } : {}; s.innerHTML = html; s.scrollTop = y; const k = Object.keys(f)[0]; if (k) { const b = [...s.querySelectorAll('button')].find((x) => Object.keys(f).every((q) => x.dataset[q] === f[q])); if (b) b.focus({ preventScroll: true }); } }
  close() { this.sheet = null; this.trade = null; this.layEl.hidden = true; this.layEl.innerHTML = ''; }

  menu() {
    const host = this.p && this.p.isHost; const m = (ui, text) => `<button type="button" data-ui="${ui}">${text}</button>`;
    this.open('menu', `<h3>Menü</h3><div class="mn">${m('rules', 'Regeln')}${m('log', 'Verlauf')}${m('sound', 'Ton: ' + (soundOn() ? 'an' : 'aus'))}${host ? m('stop', 'Partie beenden') : ''}${m('leave', 'Raum verlassen')}</div>${CLOSE}`);
  }
  logSheet() {
    this.open('log', `<h3>Verlauf</h3><ol class="log">${this.log.slice(-60).reverse().map(([i, t]) => `<li><i class="pdot" style="${i < 0 ? 'visibility:hidden' : `background:${art.SEATS[i]}`}"></i>${esc(t)}</li>`).join('')}</ol>${this.histogram()}${CLOSE}`);
  }
  histogram() {
    const r = this.v.rolls; const max = Math.max(...r, 1); const all = r.reduce((a, b) => a + b, 0);
    if (all < 5) return '';
    return `<h4>So fielen die Würfel</h4><div class="hist" role="img" aria-label="${r.map((n, i) => (i > 1 ? `${i}: ${n}` : '')).filter(Boolean).join(', ')}">${r.map((n, i) => (i < 2 ? '' : `<div class="${i === 7 ? 'st' : ''}"><small>${n || ''}</small><i style="height:${Math.round(n / max * 56) + 2}px"></i><b>${i}</b></div>`)).join('')}</div>`;
  }
  goalSheet() {
    const draw = () => {
      const { v } = this;
      return `<h3>Meilensteine</h3><p>Wer ein Ziel zuerst schafft, behält ${GOAL_POINTS} Punkte dafür.</p>${v.goals.map((g) => {
        const [name, text] = GOAL_TEXT[g.id]; const { need } = GOALS[g.id];
        const rows = v.phase === 'setup' ? '' : v.players.map((p, i) => ({ i, n: Math.min(need, progress(v, i, g.id)) })).sort((a, b) => b.n - a.n).map(({ i, n }) => `<div class="pr"><span><i class="pdot" style="background:${art.SEATS[i]}"></i>${i === v.me ? 'Du' : esc(nameAt(v, i))}</span><i class="bar"><i style="width:${n / need * 100}%"></i></i><b>${n}/${need}</b></div>`).join('');
        return `<section class="goal"><div class="gh">${ICON.flag}<div><b>${name}</b><span>${text}</span></div></div>${g.by === null ? rows : `<p class="won"><i class="pdot" style="background:${art.SEATS[g.by]}"></i>${g.by === v.me ? 'Hast du' : esc(nameAt(v, g.by)) + ' hat das'} geschafft.</p>`}</section>`;
      }).join('')}${CLOSE}`;
    };
    this.open('goals', draw(), { live: () => this.redraw(draw()) });
  }
  seatSheet(i) {
    const draw = () => {
      const { v, m } = this; const p = v.players[i]; const { domes, stations } = buildings(v, i); const won = v.goals.filter((g) => g.by === i);
      const host = this.p && this.p.isHost && !p.bot && i !== v.me; const tunnels = v.road.filter((o) => o === i).length;
      return `<h3><i class="pdot" style="background:${art.SEATS[i]}"></i>${i === v.me ? 'Du' : esc(p.name)}</h3><table class="ptb"><tr><td>${art.homeSVG(1, i)}</td><td>${many(domes, 'Kuppel', 'Kuppeln')}</td><td>${domes}</td></tr><tr><td>${art.homeSVG(2, i)}</td><td>${many(stations, 'Station', 'Stationen')}</td><td>${2 * stations}</td></tr>${won.map((g) => `<tr><td>${ICON.flag}</td><td>${GOAL_TEXT[g.id][0]}</td><td>${GOAL_POINTS}</td></tr>`).join('')}${i === v.me && fossils(v, i) ? `<tr><td>${art.cardSVG('fossil')}</td><td>${many(fossils(v, i), 'Fossil', 'Fossilien')}, nur für dich sichtbar</td><td>${fossils(v, i)}</td></tr>` : ''}<tr class="all"><td></td><td>Punkte</td><td>${i === v.me ? allPoints(v, i) : points(v, i)}</td></tr></table>
<p>${many(tunnels, 'Tunnel', 'Tunnel')} gegraben. Im Lager liegen ${many(v.count[i], 'Rohstoff', 'Rohstoffe')}, ${store(v, i)} passen bei einer 7 hinein.${v.hands[i] ? ` ${many(v.hands[i], 'Fundkarte', 'Fundkarten')} auf der Hand.` : ''}</p>${m.away[i] ? `<p>Ein Computer spielt gerade für ${esc(p.name)}.</p>` : ''}${host ? `<button type="button" class="pb" data-ui="proxy" data-who="${i}" data-on="${m.away[i] === 'computer' ? 0 : 1}">${m.away[i] === 'computer' ? esc(p.name) + ' wieder selbst spielen lassen' : 'Computer für ' + esc(p.name) + ' spielen lassen'}</button>` : ''}${CLOSE}`;
    };
    this.open('seat', draw(), { live: () => this.redraw(draw()) });
  }

  // ---------- Bauen ----------
  buildSheet() {
    const draw = () => {
      const { v } = this; const me = v.me; const now = this.my && v.phase === 'main'; const hand = me === null ? none() : v.res[me]; const seat = me === null ? 0 : me;
      const lack = (c) => c.map((x, i) => Math.max(0, x - hand[i]));
      const row = (ui, icon, name, text, cost, spots) => {
        const l = lack(cost); const why = me === null ? '' : sum(l) ? `Dir fehlt ${packHTML(l)}` : !spots ? 'Dafür ist gerade kein Platz.' : '';
        return `<button type="button" class="bd" data-build="${ui}"${now && !why ? '' : ' disabled'}>${icon}<span><b>${name}</b><small>${text}</small>${why ? `<small class="why">${why}</small>` : ''}</span>${packHTML(cost)}</button>`;
      };
      const kinds = hand.filter(Boolean).length;
      return `<h3>${now ? 'Was willst du bauen?' : 'Baukosten'}</h3>${row('road', art.tunnelSVG(seat), 'Tunnel', 'Weiter zum nächsten Bauplatz', COST.road, me !== null && roadSpots(v, me).length)}${row('dome', art.homeSVG(1, seat), 'Kuppel', '1 Punkt, 1 Rohstoff je Treffer', COST.dome, me !== null && domeSpots(v, me).length)}${row('station', art.homeSVG(2, seat), 'Station', '2 Punkte, 2 Rohstoffe je Treffer', COST.station, me !== null && stationSpots(v, me).length)}<button type="button" class="bd" data-build="dig"${now && kinds >= 3 && v.pile ? '' : ' disabled'}>${art.digSVG}<span><b>Grabung</b><small>Eine geheime Fundkarte</small>${me !== null && kinds < 3 ? '<small class="why">Du hast noch keine drei verschiedenen.</small>' : ''}</span><span class="pk any">3 ver­schiedene</span></button>${CLOSE}`;
    };
    this.open('build', draw(), { live: () => this.redraw(draw()) });
  }
  build(k) {
    if (k === 'dig') { this.digSheet(); return; }
    this.close(); this.mode = { k }; this.render();
    const { list } = this.spots(); if (list.length === 1) this.pick(list[0], MODES[k].type);
  }
  // Rohstoffe auswählen: gemeinsames Stück für Grabung, Abgeben und Vorratskiste
  picker(id, { title, text, need, max, ok, done, locked = false, valid = () => true }) {
    const sel = none();
    // Nur eine Möglichkeit: gleich vorwählen
    const open = [0, 1, 2, 3, 4].filter((i) => max(i) > 0); if (open.reduce((a, i) => a + max(i), 0) === need()) open.forEach((i) => { sel[i] = max(i); });
    const draw = () => `<h3>${title}</h3><p>${text}</p><div class="pickr">${sel.map((n, i) => `<div class="pc${n ? ' on' : ''}" style="background:${art.LAND[i]}"><button type="button" data-more="${i}" aria-label="${RES_NAMES[i]} dazu"${n < max(i) && sum(sel) < need() ? '' : ' disabled'}>${art.resSVG(i)}<strong>${n}</strong><small>von ${max(i)}</small></button><button type="button" class="less" data-less="${i}" aria-label="${RES_NAMES[i]} weniger"${n ? '' : ' disabled'}>−</button></div>`).join('')}</div><button type="button" class="pb hot" data-done="1"${sum(sel) === need() ? '' : ' disabled'}>${sum(sel) === need() ? ok : `Noch ${need() - sum(sel)} auswählen`}</button>${locked ? '' : CLOSE}`;
    this.open(id, draw(), { locked, live: () => { if (!valid()) return false; sel.forEach((n, i) => { sel[i] = Math.min(n, max(i)); }); this.redraw(draw()); return true; } });
    this.sheet.click = (d) => {
      if (d.more !== undefined) sel[d.more]++; else if (d.less !== undefined) sel[d.less]--; else if (d.done) { this.close(); done(sel.slice()); return; } else return;
      sfx.chip(); this.redraw(draw());
    };
  }
  dropSheet() {
    const v = () => this.v; const me = this.v.me;
    this.picker('drop', { title: 'Der Sturm kommt', text: `In dein Lager passen nur ${store(this.v, me)}. Such ${many(this.v.drop[me], 'Rohstoff', 'Rohstoffe')} aus, die du abgibst.`, need: () => v().drop[me] || 0, max: (i) => v().res[me][i], ok: 'Abgeben', valid: () => v().phase === 'drop' && !!v().drop[me], done: (res) => this.act({ t: 'drop', res }) });
  }
  digSheet() {
    const v = () => this.v; const me = this.v.me;
    this.picker('dig', { title: 'Grabung', text: 'Womit bezahlst du? Drei verschiedene Rohstoffe.', need: () => 3, max: (i) => Math.min(1, v().res[me][i]), ok: 'Graben', valid: () => this.my && v().phase === 'main', done: (res) => this.act({ t: 'dig', res }) });
  }

  // ---------- Fundkarten ----------
  // Warum eine Karte gerade nicht geht, sonst ''
  cardBlock(c) {
    const { v } = this; const me = v.me;
    if (c === 'fossil') return 'Zählt am Ende von selbst.';
    if (!this.my || (v.phase !== 'main' && v.phase !== 'roll')) return 'Erst wenn du dran bist.';
    if (v.played) return 'Höchstens eine Karte je Zug.';
    if ((c === 'kapsel' || c === 'funk') && v.phase !== 'main') return 'Erst nach dem Würfeln.';
    if (c === 'nacht' && !ownCells(v, me).length) return 'Du hast gerade kein Feld, das liefern kann.';
    if (c === 'kapsel' && !covers(v.res[me], COST.dome)) return 'Dir fehlen Rohstoffe für eine Kuppel.';
    if (c === 'kapsel' && !startSpots(v).length) return 'Es ist kein Platz mehr frei.';
    if (c === 'bohrer' && !roadSpots(v, me).length) return 'Dafür ist gerade kein Platz.';
    if (c === 'kiste' && !v.res[me].includes(0)) return 'Du hast schon von allem etwas.';
    if (c === 'hilfe' && !v.players.some((_, i) => i !== me && points(v, i) > points(v, me) && v.count[i])) return 'Gerade hat niemand mehr Punkte als du und etwas im Lager.';
    return '';
  }
  cardSheet() {
    const draw = () => {
      const { v } = this; const mine = v.cards[v.me]; const kinds = Object.keys(CARDS).filter((k) => mine.includes(k));
      return `<h3>Deine Fundkarten</h3>${kinds.map((k) => { const n = mine.filter((c) => c === k).length; const why = this.cardBlock(k); return `<div class="fc">${art.cardSVG(k)}<div><b>${CARD_TEXT[k][0]}${n > 1 ? ` (${n})` : ''}</b><span>${CARD_TEXT[k][1]}</span>${why ? `<small>${why}</small>` : ''}</div>${k === 'fossil' ? '' : `<button type="button" class="mini" data-play="${k}"${why ? ' disabled' : ''}>Spielen</button>`}</div>`; }).join('') || '<p>Du hast gerade keine.</p>'}${CLOSE}`;
    };
    this.open('cards', draw(), { live: () => this.redraw(draw()) });
  }
  play(k) {
    const v = () => this.v; const me = this.v.me;
    if (MODES[k]) { this.close(); this.mode = { k }; this.render(); return; }
    if (k === 'kiste') { this.picker('kiste', { title: CARD_TEXT.kiste[0], text: 'Was nimmst du dir?', need: () => Math.min(2, v().res[me].filter((x) => !x).length), max: (i) => (v().res[me][i] ? 0 : 1), ok: 'Nehmen', valid: () => !this.cardBlock('kiste'), done: (res) => this.act({ t: 'card', card: 'kiste', res }) }); return; }
    this.close(); this.act({ t: 'card', card: k });
  }

  // ---------- Tauschen ----------
  tradeSheet(tab, counter = false) {
    const { v } = this; const me = v.me; const r = rate(v, me);
    this.trade = { tab: tab || (v.res[me].some((n) => n >= r) && r === SHIP ? 'bank' : 'all'), give: none(), want: none(), g: null, w: null, n: 1, counter };
    const t = this.trade;
    if (counter) { t.give = v.offer.want.map((n, i) => Math.min(n, v.res[me][i])); t.want = v.offer.give.slice(); t.id = v.offer.id; }
    this.open('trade', this.tradeHTML(), { live: () => {
      if (counter ? !this.v.offer || this.v.offer.id !== t.id : !(this.my && this.v.phase === 'main')) return false;
      t.give = t.give.map((n, i) => Math.min(n, this.v.res[me][i])); this.redraw(this.tradeHTML()); return true;
    } });
    this.sheet.click = (d) => this.tradeClick(d);
  }
  tradeHTML() {
    const { v, trade: t } = this; const me = v.me; const hand = v.res[me]; const r = rate(v, me);
    const tabs = t.counter ? '' : `<div class="tabs"><button type="button" data-tab="all" class="${t.tab === 'all' ? 'on' : ''}" aria-pressed="${t.tab === 'all'}">Mit den anderen</button><button type="button" data-tab="bank" class="${t.tab === 'bank' ? 'on' : ''}" aria-pressed="${t.tab === 'bank'}">${r === SHIP ? (atShip(v, me) ? 'Beim Frachter' : 'Per Frachtfunk') : 'Mit dem Vorrat'}, ${r} zu 1</button></div>`;
    const tile = (side, i, n, more, less) => `<div class="pc${n ? ' on' : ''}" style="background:${art.LAND[i]}"><button type="button" data-more="${i}" data-side="${side}" aria-label="${RES_NAMES[i]} dazu"${more ? '' : ' disabled'}>${art.resSVG(i)}<strong>${n}</strong>${side === 'give' ? `<small>von ${hand[i]}</small>` : `<small>${RES_NAMES[i]}</small>`}</button><button type="button" class="less" data-less="${i}" data-side="${side}" aria-label="${RES_NAMES[i]} weniger"${less ? '' : ' disabled'}>−</button></div>`;
    if (t.tab === 'all') {
      const ok = sum(t.give) && sum(t.want); const left = v.offers < 12;
      return `<h3>${t.counter ? 'Gegenangebot an ' + esc(nameAt(v, v.turn)) : 'Tauschen'}</h3>${tabs}<h4>Du gibst</h4><div class="pickr">${t.give.map((n, i) => tile('give', i, n, n < hand[i] && !t.want[i], n > 0)).join('')}</div><h4>Du bekommst</h4><div class="pickr">${t.want.map((n, i) => tile('want', i, n, n < 9 && !t.give[i], n > 0)).join('')}</div><button type="button" class="pb hot" data-send="1"${ok && left ? '' : ' disabled'}>${!left && !t.counter ? 'Genug Angebote für diesen Zug' : t.counter ? 'Gegenangebot machen' : 'Allen anbieten'}</button>${CLOSE}`;
    }
    const most = t.g === null ? 0 : Math.floor(hand[t.g] / r); t.n = Math.max(1, Math.min(t.n, most || 1));
    const one = (side, i, on, off, sub) => `<div class="pc${on ? ' on' : ''}" style="background:${art.LAND[i]}"><button type="button" data-one="${i}" data-side="${side}" aria-pressed="${on}" aria-label="${RES_NAMES[i]}"${off ? ' disabled' : ''}>${art.resSVG(i)}<strong>${sub}</strong><small>${RES_NAMES[i]}</small></button></div>`;
    return `<h3>Tauschen</h3>${tabs}<h4>Du gibst ${r * t.n} gleiche</h4><div class="pickr">${hand.map((n, i) => one('g', i, t.g === i, n < r, n)).join('')}</div><h4>Du bekommst ${t.n}</h4><div class="pickr">${hand.map((n, i) => one('w', i, t.w === i, t.g === i, t.w === i ? t.n : '')).join('')}</div>${most > 1 ? `<div class="times"><button type="button" data-n="-1"${t.n > 1 ? '' : ' disabled'} aria-label="Weniger">−</button><span>${t.n} Mal tauschen</span><button type="button" data-n="1"${t.n < most ? '' : ' disabled'} aria-label="Mehr">+</button></div>` : ''}${hand.some((n) => n >= r) ? '' : `<p class="small">Dafür brauchst du ${r} gleiche Rohstoffe.${r === BANK ? ' Hast du dort gebaut, wo der Frachter gerade hält, reichen zwei.' : ''}</p>`}<button type="button" class="pb hot" data-send="1"${t.g !== null && t.w !== null && t.g !== t.w && hand[t.g] >= r ? '' : ' disabled'}>${t.g !== null && t.w !== null ? `${r * t.n} ${RES_NAMES[t.g]} gegen ${t.n} ${RES_NAMES[t.w]}` : 'Tauschen'}</button>${CLOSE}`;
  }
  tradeClick(d) {
    const { trade: t, v } = this;
    if (!t) return;
    if (d.tab) t.tab = d.tab;
    else if (d.more !== undefined) t[d.side][d.more]++;
    else if (d.less !== undefined) t[d.side][d.less]--;
    else if (d.one !== undefined) { t[d.side] = Number(d.one); if (t.g === t.w) t[d.side === 'g' ? 'w' : 'g'] = null; } else if (d.n) t.n += Number(d.n);
    else if (d.send) {
      if (t.counter) { this.close(); this.act({ t: 'answer', id: t.id, give: t.give, want: t.want }); return; }
      if (t.tab === 'all') { this.close(); this.act({ t: 'offer', give: t.give, want: t.want }); return; }
      const { g, w, n } = t; t.g = null; t.w = null; t.n = 1;
      if (!v.res[v.me].some((x, i) => x - (i === g ? rate(v, v.me) * n : 0) >= rate(v, v.me))) this.close();
      this.act({ t: 'bank', give: g, want: w, times: n });
      return;
    } else return;
    sfx.chip(); this.redraw(this.tradeHTML());
  }

  // ---------- Ende ----------
  renderEnd() {
    const { v } = this; const host = this.p && this.p.isHost;
    const list = v.players.map((_, i) => ({ i, ...buildings(v, i), g: v.goals.filter((x) => x.by === i).length * GOAL_POINTS, f: fossils(v, i), n: allPoints(v, i) })).sort((a, b) => (b.i === v.winner) - (a.i === v.winner) || b.n - a.n);
    const h = `<div class="ec"><div class="cup">${art.homeSVG(2, v.winner)}</div><h2>${v.winner === v.me ? 'Du hast gewonnen!' : esc(nameAt(v, v.winner)) + ' hat gewonnen!'}</h2>
<table class="ptb res"><tr><th></th><th>${art.homeSVG(1, 1)}<span class="vh">Kuppeln</span></th><th>${art.homeSVG(2, 1)}<span class="vh">Stationen</span></th><th>${ICON.flag}<span class="vh">Meilensteine</span></th><th>${art.cardSVG('fossil')}<span class="vh">Fossilien</span></th><th>Punkte</th></tr>${list.map((x) => `<tr class="${x.i === v.me ? 'me' : ''}"><td><i class="pdot" style="background:${art.SEATS[x.i]}"></i>${x.i === v.me ? 'Du' : esc(nameAt(v, x.i))}</td><td>${x.domes || ''}</td><td>${2 * x.stations || ''}</td><td>${x.g || ''}</td><td>${x.f || ''}</td><td><strong>${x.n}</strong></td></tr>`).join('')}</table>${this.histogram()}
${host ? '<button type="button" class="pb hot" data-ui="again">Noch eine Partie</button><button type="button" class="pb" data-ui="lobby">Zurück in den Warteraum</button>' : '<p class="small">Der Spielleiter entscheidet, wie es weitergeht.</p>'}<button type="button" class="pb soft" data-ui="look">Planet ansehen</button></div>`;
    this.set('end', h); this.endEl.hidden = false;
  }

  // ---------- Eingaben ----------
  click(e) {
    if (e.target === this.layEl && this.sheet && !this.sheet.locked) { this.close(); return; }
    const t = e.target.closest('button');
    if (!t || !this.v || t.disabled) return;
    const d = t.dataset;
    if (d.ui === 'close') { this.close(); return; }
    if (this.sheet && this.sheet.click && this.layEl.contains(t)) { this.sheet.click(d); return; }
    if (d.seat !== undefined) { this.seatSheet(Number(d.seat)); return; }
    if (d.from !== undefined) { this.mode.from = Number(d.from); this.render(); return; }
    if (d.deal !== undefined) { this.act({ t: 'deal', id: this.v.offer.id, who: Number(d.deal) }); return; }
    if (d.build) { this.build(d.build); return; }
    if (d.play) { this.play(d.play); return; }
    const o = this.v.offer;
    switch (d.ui) {
      case 'menu': this.menu(); break;
      case 'rules': this.open('rules', rulesHTML(this.v.cfg) + CLOSE); break;
      case 'log': this.logSheet(); break;
      case 'goals': this.goalSheet(); break;
      case 'cards': this.cardSheet(); break;
      case 'zoom': if (this.cam.z > 1.05) this.cam = { x: 0, y: 0, z: 1 }; else this.cam.z = 1.8; this.placeCam(); break;
      case 'sound': setSound(!soundOn()); try { localStorage.setItem('zst.sound', JSON.stringify(soundOn())); } catch { /* egal */ } if (soundOn()) sfx.chip(); this.menu(); break;
      case 'back': if (this.p.back) this.p.back(); break;
      case 'build': this.buildSheet(); break;
      case 'trade': this.tradeSheet(); break;
      case 'drop': this.dropSheet(); break;
      case 'end': this.act({ t: 'end' }); break;
      case 'ok': this.confirm(); break;
      case 'quit': this.quit(); break;
      case 'cancel': if (o) this.act({ t: 'cancel', id: o.id }); break;
      case 'yes': case 'no': if (o) this.act({ t: 'answer', id: o.id, yes: d.ui === 'yes' }); break;
      case 'counter': if (o) this.tradeSheet('all', true); break;
      case 'result': this.renderEnd(); break;
      case 'look': this.endEl.hidden = true; break;
      case 'again': this.act({ t: 'again' }); break;
      case 'stop': this.open('stop', '<h3>Partie beenden?</h3><p>Alle kommen zurück in den Warteraum. Die laufende Partie ist dann weg, der Raum und sein Code bleiben.</p><button type="button" class="pb hot" data-ui="lobby">Beenden</button><button type="button" class="pb soft" data-ui="close">Weiterspielen</button>'); break;
      case 'lobby': this.close(); this.ctx.toLobby(); break;
      case 'leave': this.close(); this.ctx.leave(); break;
      case 'proxy': this.p.setProxy(Number(d.who), d.on === '1'); this.close(); break;
      default: break;
    }
  }
}

function cellName(v, c) { const x = v.b.cells[c]; return x.res < 0 ? 'Sturmpol' : `${RES_NAMES[x.res]} ${x.num}`; }
function cellInfo(v, c) {
  const x = v.b.cells[c]; const storm = v.storm === c;
  const ship = v.b.rim[v.ship] === c ? ' Hier hält gerade der Frachter.' : '';
  if (x.res < 0) return `Der Sturmpol liefert nie etwas.${storm ? ' Hier wartet der Sturm auf die erste 7.' : ''}${ship}`;
  return storm ? `${RES_NAMES[x.res]} bei ${x.num}. Solange der Sturm hier ist, kommt nichts.${ship}` : `${RES_NAMES[x.res]} bei einer ${x.num}, das sind ${pips(x.num)} von 36 Würfen.${ship}`;
}

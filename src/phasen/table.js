// Zeichnet den Spieltisch: Mitspieler, Stapel, Ablage und die Auslagen. Weiß nichts über Regeln, nur was wohin gehört.
import { headSVG } from '../ui/tisch.js';
import { cardParts, backSVG, meldSVG, badge, badgeSVG, plate, terrazzo, STONE, BRASS } from './art.js';
import { cardName } from './cards.js';
import { plan, arrange, shapePath } from './platz.js';
import { esc, meldText } from './text.js';

const px = (x) => Math.round(x * 10) / 10 + 'px';
export const face = (c, label = '') => `<svg class="z-card" viewBox="-38 -54 76 108.5" ${label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"'}>${cardParts(c)}</svg>`;
export const headOnly = (name, i) => headSVG(name, i).replace('viewBox="-52 -48 104 76"', 'viewBox="-27 -27 54 54"').replace('tb-head', 'z-head');

export class HouseTable {
  // on: { seat(i), pile('deck' | 'pile'), meld(seat, i) }
  constructor(el, on) {
    this.el = el; this.on = on;
    el.innerHTML = '<svg class="z-felt" aria-hidden="true"></svg><div class="z-piles"></div><div class="z-melds"></div><div class="z-sitz"></div>';
    [this.felt, this.piles, this.box, this.seats] = el.children;
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.seat) on.seat(Number(b.dataset.seat));
      else if (b.dataset.pile) on.pile(b.dataset.pile);
      else if (b.dataset.meld) on.meld(...b.dataset.meld.split(',').map(Number));
    });
  }
  // x: { v, away, under: Karte unter der obersten Ablage, deck, pile: leuchtet, ok: Set('platz,gruppe') }
  update(x) { this.x = x; this.draw(); }
  order() { const { v } = this.x; return v.me === null ? v.players.map((_, i) => i) : Array.from({ length: v.n - 1 }, (_, i) => (v.me + 1 + i) % v.n); }
  spot(i) { const k = this.x ? this.order().indexOf(i) : -1; return k >= 0 && this.p ? this.p.pts[k] : { x: this.el.clientWidth / 2, y: this.el.clientHeight }; }
  meldEl(seat, i) { return this.box.querySelector(`[data-meld="${seat},${i}"]`); }
  draw() {
    const W = this.el.clientWidth; const H = this.el.clientHeight;
    if (!this.x || !W || !H) return;
    const { v } = this.x;
    const order = this.order();
    this.p = plan(order.length, v.n, W, H);
    const key = [W, H, this.p.big, order.length].join();
    if (this.key !== key) {
      this.key = key;
      const { g } = this.p;
      this.felt.setAttribute('viewBox', `0 0 ${W} ${H}`);
      this.felt.innerHTML = `<defs><clipPath id="z-stein"><path d="${shapePath(g, 11)}"/></clipPath></defs><path d="${shapePath({ ...g, cy: g.cy + 8 })}" fill="rgba(20,5,10,.35)"/><path d="${shapePath(g)}" fill="#6f2030" stroke="#3f0f1a" stroke-width="2"/><path d="${shapePath(g, 9)}" fill="${STONE}"/><g clip-path="url(#z-stein)">${terrazzo(W, H)}</g><path d="${shapePath(g, 10)}" fill="none" stroke="${BRASS}" stroke-width="3.5"/>`;
    }
    this.drawSeats(order);
    this.drawPiles(W);
    this.drawMelds(order);
  }
  set(el, html) { if (el.was !== html) { el.was = html; el.innerHTML = html; } }
  drawSeats(order) {
    const { v, away } = this.x; const { big, w, h, pts } = this.p;
    this.set(this.seats, order.map((i, k) => {
      const p = v.players[i]; const gone = away[i];
      const on = v.phase === 'play' && v.turn === i;
      const state = p.skip ? 'setzt aus' : gone === 'offline' ? 'offline' : '';
      const line = state || `Stock ${p.floor}`;
      const label = `${p.name}, ${p.count} Karten, Stock ${p.floor}${p.skip ? ', setzt aus' : ''}${on ? ', ist dran' : ''}`;
      const inner = big ? `${headSVG(p.name, i, { hat: badge(p.count) })}<span class="z-sign"><b>${esc(p.name)}</b><small>${line}</small></span>`
        : `<span class="z-sign"><b>${esc(p.name)}</b><small>${badgeSVG(p.count)}${state ? `<em>${state}</em>` : plate(p.floor, 20)}</small></span>`;
      return `<button type="button" class="z-seat${big ? '' : ' flat'}${on ? ' on' : ''}${gone === 'offline' ? ' dim' : ''}" data-seat="${i}" aria-label="${esc(label)}" style="left:${px(pts[k].x - w / 2)};top:${px(pts[k].y - h / 2)};width:${px(w)};height:${px(h)}">${inner}</button>`;
    }).join(''));
  }
  drawPiles(W) {
    const { v, deck, pile, under } = this.x; const { y, w, side } = this.p.pile;
    const gap = w * 0.26;
    const box = (l) => `left:${px(l)};top:${px(y)};width:${px(w)};height:${px(w * 1.43)}`;
    const left = W / 2 - gap / 2 - w; const right = W / 2 + gap / 2;
    const n = Math.min(3, v.deck);
    this.set(this.piles, `<button type="button" class="z-pile${deck ? ' go' : ''}" data-pile="deck" style="${box(left)}" aria-label="Stapel, ${v.deck} Karten"${deck ? '' : ' tabindex="-1"'}>${Array.from({ length: n }, (_, i) => `<i style="transform:translate(${(n - 1 - i) * -1.6}px,${(n - 1 - i) * -2}px)">${backSVG()}</i>`).join('')}</button>
<button type="button" class="z-pile${pile ? ' go' : ''}" data-pile="pile" style="${box(right)}" aria-label="Ablage${v.top === null ? ', leer' : ', oben liegt ' + cardName(v.top)}"${pile ? '' : ' tabindex="-1"'}>${v.top === null ? '<i class="z-hole"></i>' : `${under === null ? '' : `<i>${face(under)}</i>`}<i>${face(v.top)}</i>`}</button>
<small class="z-tag${side ? ' l' : ''}" style="${side ? `right:${px(W - left + 8)};top:${px(y + w * 0.715)}` : `left:${px(left + w / 2)};top:${px(y + w * 1.43 + 3)}`}">Stapel</small><small class="z-tag${side ? ' r' : ''}" style="${side ? `left:${px(right + w + 8)};top:${px(y + w * 0.715)}` : `left:${px(right + w / 2)};top:${px(y + w * 1.43 + 3)}`}">Ablage</small>`);
  }
  // Die Gruppen bleiben als Elemente bestehen, damit sie beim Dazukommen neuer Auslagen an ihren Platz gleiten.
  drawMelds(order) {
    const { v, ok } = this.x;
    const seats = (v.me === null ? order : [...order, v.me]).filter((i) => v.laid[i]);
    const L = arrange(seats.map((seat) => ({ seat, melds: v.laid[seat].melds.map((m) => ({ k: m.k, n: m.cards.length })) })), this.p.area, this.p.g);
    this.k = L.k;
    const old = new Map([...this.box.children].map((e) => [e.dataset.id, e]));
    const get = (id, make) => { let e = old.get(id); old.delete(id); if (!e) { e = make(); e.dataset.id = id; this.box.appendChild(e); } return e; };
    for (const a of L.at) {
      const p = v.players[a.seat]; const mine = a.seat === v.me;
      const who = get('w' + a.seat, () => { const e = document.createElement('span'); e.className = 'z-who'; return e; });
      who.classList.toggle('dot', L.side);
      this.set(who, L.side ? headOnly(p.name, a.seat) : esc(mine ? 'Du' : p.name));
      Object.assign(who.style, { left: px(a.x), top: px(a.y + (L.side ? 22 * L.k - 11 : 0)) });
      a.melds.forEach((b, i) => {
        const m = v.laid[a.seat].melds[i]; const id = `${a.seat},${i}`;
        const e = get('m' + id, () => { const x = document.createElement('button'); x.type = 'button'; x.className = 'z-meld'; x.dataset.meld = id; return x; });
        this.set(e, meldSVG(m, b.step));
        e.setAttribute('aria-label', `${mine ? 'Du' : p.name}: ${meldText(m)}`);
        e.classList.toggle('ok', ok.has(id));
        Object.assign(e.style, { left: px(b.x), top: px(b.y), width: px(b.w), height: px(b.h) });
      });
    }
    for (const e of old.values()) e.remove();
  }
}

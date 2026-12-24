// Startbildschirm mit zwei Seiten: alles auf einen Blick, nach links gewischt in Gruppen.
import { HOME_ORDER, GAMES, GROUPS, playersText } from '../games.js';
import { ART } from './homeart.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const tileColor = (id) => (ART[id] || ['#33291f', '#fff']);

// Verteilt n Kacheln so auf Reihen, dass sie bei B × H möglichst groß bleiben. Die oberen Reihen haben weniger, also breitere.
export function rowsFor(n, W, H) {
  let best = null;
  for (let r = 1; r <= n; r++) {
    const c = Math.ceil(n / r);
    const w = W / c; const h = H / r;
    // So groß wird das Bild; unter 104 px Breite müssten lange Namen sehr klein werden.
    const score = Math.min(w - 8, (h - (h < 100 ? 24 : 40)) * 1.2) - (w < 78 ? 1000 : w < 104 ? 30 : 0);
    if (!best || score > best.score) best = { score, r, c };
  }
  const base = Math.floor(n / best.r); const more = n - base * best.r;
  return Array.from({ length: best.r }, (_, i) => base + (i >= best.r - more ? 1 : 0));
}

// Schriftgröße, bei der das längste Wort noch in eine Kachel passt.
export function fitFont(name, w, max = 18) {
  const long = Math.max(...name.split(/[\s-]+/).map((x) => x.length), 1);
  return Math.max(10, Math.min(max, Math.floor(((w - 10) / (long * 0.51)) * 2) / 2));
}

function tile(id, w, h, solo, big = false) {
  const g = GAMES[id];
  const [bg, fg, box, art] = ART[id];
  const note = !g.ready ? 'Kommt bald' : solo && !g.bots ? 'Mit Testspielern' : playersText(g);
  return `<button type="button" class="tile${g.ready ? '' : ' soon'}" data-game="${id}"${h < 100 ? ` aria-label="${esc(g.name)}, ${note}"` : ''} style="background:${bg};color:${fg};--fs:${fitFont(g.name, w, big ? 21 : h < 70 ? 14.5 : h < 100 ? 16 : 18)}px">
    <svg viewBox="${box}" aria-hidden="true">${art}</svg><b>${esc(g.name)}</b>${h < 100 ? '' : `<small>${w < 104 ? note.replace(' bis ', '–').replace(' Spieler', '') + (g.ready ? ' Spieler' : '') : note}</small>`}</button>`;
}

export function homeHTML({ solo = false, W = 390, H = 812 } = {}) {
  let i = 0;
  const rowList = rowsFor(HOME_ORDER.length, W, H);
  const rows = rowList.map((k) => {
    const ids = HOME_ORDER.slice(i, i + k); i += k;
    return `<div class="hrow">${ids.map((id) => tile(id, W / k, H / rowList.length, solo)).join('')}</div>`;
  }).join('');
  const cols = Math.max(2, Math.floor(W / 230));
  const groups = GROUPS.map((gr) => {
    const ids = HOME_ORDER.filter((id) => GAMES[id].group === gr.id);
    return `<h2>${gr.name}</h2><div class="hgroup" style="grid-template-columns:repeat(${cols},minmax(0,1fr))">${ids.map((id) => tile(id, W / cols, 158, solo, true)).join('')}</div>`;
  }).join('');
  return `<div class="hpages"><div class="hpage hall" aria-label="Alle Spiele">${rows}</div><div class="hpage hgroups" aria-label="Spiele in Gruppen">${groups}</div></div>
    <button type="button" class="hfoot"><i class="on"></i><i></i><span>Nach links wischen: Gruppen</span></button>`;
}

// Baut den Startbildschirm in el und hält ihn passend zur Fenstergröße.
export function mountHome(el, { solo, onPick }) {
  let key = '';
  const draw = () => {
    const W = el.clientWidth || innerWidth; const H = (el.clientHeight || innerHeight) - 34;
    if (key === W + 'x' + H) return;
    key = W + 'x' + H;
    const old = el.querySelector('.hpages');
    const page = old && old.scrollLeft > old.clientWidth / 2 ? 1 : 0;
    el.innerHTML = homeHTML({ solo, W, H });
    const pages = el.querySelector('.hpages');
    const foot = el.querySelector('.hfoot');
    let shown = 0;
    const at = () => (pages.scrollLeft > pages.clientWidth / 2 ? 1 : 0);
    const mark = () => {
      if (at() === shown) return;
      shown = at();
      foot.querySelectorAll('i').forEach((d, i) => d.classList.toggle('on', i === shown));
      foot.querySelector('span').textContent = shown ? 'Nach rechts wischen: alle Spiele' : 'Nach links wischen: Gruppen';
    };
    pages.addEventListener('scroll', mark, { passive: true });
    foot.addEventListener('click', () => pages.scrollTo({ left: at() ? 0 : pages.clientWidth, behavior: 'smooth' }));
    if (page) { pages.scrollLeft = pages.clientWidth; mark(); }
  };
  el.addEventListener('click', (e) => { const b = e.target.closest('[data-game]'); if (b) onPick(b.dataset.game); });
  addEventListener('resize', () => { if (el.classList.contains('active')) draw(); });
  draw();
  return { draw };
}

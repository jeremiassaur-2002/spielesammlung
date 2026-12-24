// Würfeln für alle Würfelspiele: Schütteln, Knopf oder beides. Das Handy löst nur aus, das Ergebnis würfelt immer der
// Spielleiter (rnd in partie.js). Wer besonders schüttelt, hat also keinen Vorteil.
export const ROLL_MODES = ['beides', 'schuetteln', 'knopf'];
export const ROLL_NAMES = { beides: 'Beides', schuetteln: 'Schütteln', knopf: 'Knopf' };
export const normalizeRoll = (x) => (ROLL_MODES.includes(x) ? x : 'beides');

// ---------- Einstellung ----------
const PHONE = '<g fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><rect x="-10" y="-18" width="20" height="36" rx="4" transform="rotate(14)"/><path d="M-19-12q-5 10 0 21M-26-15q-8 14 0 28M19-10q5 11 0 21M26-14q8 14 0 28"/></g>';
const KNOB = '<g fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><rect x="-24" y="-6" width="48" height="22" rx="7"/><path d="M0-24v9M-14-21l4 7M14-21l-4 7"/></g><circle cy="5" r="3.5" fill="currentColor"/>';
const ICON = { schuetteln: PHONE, knopf: KNOB, beides: `<g transform="translate(-20 0) scale(.62)">${PHONE}</g><g transform="translate(19 1) scale(.66)">${KNOB}</g>` };
export const rollFormHTML = (cur) => `<section class="cfg roll-form"><h4>Wie wird gewürfelt?</h4><div class="seg three">${['schuetteln', 'knopf', 'beides'].map((m) => `<button type="button" data-roll="${m}" class="${normalizeRoll(cur) === m ? 'on' : ''}" aria-pressed="${normalizeRoll(cur) === m}"><svg viewBox="-44 -28 88 56" aria-hidden="true">${ICON[m]}</svg>${ROLL_NAMES[m]}</button>`).join('')}</div><p class="hint">Gilt für alle im Raum. Wer sein Gerät nicht schütteln kann, bekommt immer den Knopf.</p></section>`;
// Hängt die Einstellung an ein Formular: rollForm(el, cfg.roll, (m) => …)
export function rollForm(el, cur, onPick) {
  const box = document.createElement('div');
  const draw = (v) => { box.innerHTML = rollFormHTML(v); };
  box.addEventListener('click', (e) => { const b = e.target.closest('[data-roll]'); if (b) { draw(b.dataset.roll); onPick(b.dataset.roll); } });
  draw(cur);
  el.appendChild(box);
}

// ---------- Schütteln ----------
// Erkennt kräftiges Hin und Her: drei Richtungswechsel über der Schwelle innerhalb einer Sekunde.
export class ShakeMeter {
  constructor({ limit = 11, turns = 3, within = 1000 } = {}) { Object.assign(this, { limit, turns, within }); this.reset(); }
  reset() { this.base = null; this.hits = []; this.last = null; }
  // a: { x, y, z } mit Schwerkraft, t in ms. Liefert true, sobald geschüttelt wurde.
  feed(a, t) {
    if (!a || ![a.x, a.y, a.z].every(Number.isFinite)) return false;
    if (!this.base) { this.base = [a.x, a.y, a.z]; return false; }
    const d = [a.x, a.y, a.z].map((v, i) => { const x = v - this.base[i]; this.base[i] += x * 0.12; return x; });
    if (Math.hypot(...d) < this.limit) return false;
    if (this.last && d[0] * this.last[0] + d[1] * this.last[1] + d[2] * this.last[2] > 0) return false;
    this.last = d;
    this.hits = this.hits.filter((x) => t - x < this.within).concat(t);
    if (this.hits.length < this.turns) return false;
    this.reset();
    return true;
  }
}
let sensor = null; // null: unbekannt, true: liefert Werte, 'frage': schweigt bis zur Erlaubnis, false: gibt es hier nicht oder ist verboten
const env = () => (typeof window === 'undefined' ? {} : window);
// Bewegung gibt es nur über https und nur auf Geräten mit Touch; am Computer melden manche Browser leere Werte.
const maybeSensor = () => { const w = env(); return sensor !== false && !!w.DeviceMotionEvent && w.isSecureContext !== false && ((w.navigator && w.navigator.maxTouchPoints) || 0) > 0; };
const canAsk = () => typeof env().DeviceMotionEvent.requestPermission === 'function';
// Auf dem iPhone kommen erst nach einem Tippen mit Erlaubnis Werte. Manche Android-Browser kennen die Frage auch, liefern
// aber ohne sie. Deshalb wird erst zugehört und nur gefragt, wenn nichts kommt.
export const needsPermission = () => maybeSensor() && sensor === 'frage';
export async function askPermission() {
  if (!needsPermission()) return maybeSensor();
  try { sensor = (await window.DeviceMotionEvent.requestPermission()) === 'granted' ? true : false; } catch { sensor = false; }
  return sensor;
}
// Meldet Schütteln, bis die zurückgegebene Funktion aufgerufen wird. onNone: Das Gerät liefert keine Werte oder braucht
// erst eine Erlaubnis (needsPermission). onLive: Der erste Wert ist da.
export function onShake(fn, onNone = () => {}, onLive = () => {}) {
  if (!maybeSensor()) { onNone(); return () => {}; }
  const m = new ShakeMeter(); let seen = false;
  const f = (e) => {
    const a = e.accelerationIncludingGravity;
    if (!a || a.x === null) return;
    if (!seen) { seen = true; sensor = true; onLive(); }
    if (m.feed(a, performance.now())) fn();
  };
  window.addEventListener('devicemotion', f);
  const t = setTimeout(() => { if (!seen) { sensor = sensor === null && canAsk() ? 'frage' : false; onNone(); } }, 1000);
  return () => { clearTimeout(t); window.removeEventListener('devicemotion', f); };
}

// ---------- Aufforderung zum Würfeln ----------
// Zeigt in el, was zu tun ist, und ruft onRoll genau einmal. Rückgabe: { stop() }.
// mode: Einstellung des Raums, label: Beschriftung des Knopfes, hint: Zeile beim Schütteln.
export function askRoll(el, { mode = 'beides', label = 'Würfeln', hint = 'Schüttle dein Handy', onRoll }) {
  mode = normalizeRoll(mode);
  let off = () => {}; let done = false; let none = mode === 'knopf' || !maybeSensor();
  el.classList.add('roll-ask');
  const roll = () => { if (done) return; stop(); try { if (navigator.vibrate) navigator.vibrate(30); } catch { /* egal */ } onRoll(); };
  const draw = () => {
    if (done) return;
    const ask = !none && needsPermission();
    const button = none || mode === 'beides';
    el.innerHTML = `${!none && !ask ? `<p class="roll-hint"><svg viewBox="-34 -24 68 48" aria-hidden="true">${PHONE}</svg><span></span></p>` : ''}${button ? '<button type="button" class="roll-btn" data-roll-now></button>' : ''}${ask ? `<button type="button" class="${button ? 'roll-link' : 'roll-btn'}" data-roll-ask>Schütteln erlauben</button>` : ''}`;
    const h = el.querySelector('.roll-hint span'); if (h) h.textContent = hint;
    const b = el.querySelector('[data-roll-now]'); if (b) { b.textContent = label; b.addEventListener('click', roll); }
    const p = el.querySelector('[data-roll-ask]');
    if (p) p.addEventListener('click', async () => { if (!(await askPermission())) none = true; listen(); draw(); });
  };
  const listen = () => { off(); off = none || needsPermission() ? () => {} : onShake(roll, () => { none = !needsPermission(); draw(); }, () => { if (none || el.querySelector('[data-roll-ask]')) { none = false; draw(); } }); };
  function stop() { done = true; off(); el.innerHTML = ''; el.classList.remove('roll-ask'); }
  draw(); listen();
  return { stop };
}

// ---------- Würfel zeichnen ----------
const DOTS = { 1: [[0, 0]], 2: [[-1, 1], [1, -1]], 3: [[-1, 1], [0, 0], [1, -1]], 4: [[-1, -1], [1, 1], [-1, 1], [1, -1]], 5: [[-1, -1], [1, 1], [-1, 1], [1, -1], [0, 0]], 6: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]] };
// face: eigenes SVG-Stück statt der Augen, z. B. ein Fuchs auf der Eins.
export function dieSVG(n, { bg = '#fff', ink = '#1c110d', face = null } = {}) {
  return `<svg class="die" viewBox="-26 -26 52 52" role="img" aria-label="${n ? 'Würfel ' + n : 'Würfel verdeckt'}"><rect x="-23" y="-23" width="46" height="46" rx="10" fill="${bg}" stroke="${ink}" stroke-width="2"/>${face || (DOTS[n] || []).map(([x, y]) => `<circle cx="${x * 12}" cy="${y * 12}" r="4.6" fill="${ink}"/>`).join('')}</svg>`;
}
// Lässt die Würfel in el rollen und auf dem vorgegebenen Ergebnis liegen bleiben. Rückgabe: Promise.
export function throwDice(el, values, { ms = 900, draw = (n) => dieSVG(n) } = {}) {
  el.classList.add('dice');
  el.innerHTML = values.map((v) => `<span class="die-box">${draw(v)}</span>`).join('');
  if (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches) return Promise.resolve();
  const boxes = [...el.children]; const id = {}; el._dice = id;
  boxes.forEach((b, i) => b.animate([{ transform: `translate(${(i % 2 ? 1 : -1) * 70}px,-120px) rotate(${(i % 2 ? 1 : -1) * 540}deg)`, opacity: 0 }, { opacity: 1, offset: 0.2 }, { transform: 'translate(0,8px) rotate(20deg)', offset: 0.75 }, { transform: 'none' }], { duration: ms + i * 60, easing: 'cubic-bezier(.2,.8,.3,1)' }));
  return new Promise((resolve) => {
    const t0 = performance.now();
    const tick = () => {
      if (el._dice !== id || !el.isConnected) { resolve(); return; }
      if (performance.now() - t0 > ms * 0.7) { boxes.forEach((b, i) => { b.innerHTML = draw(values[i]); }); setTimeout(resolve, ms * 0.3 + values.length * 60); return; }
      boxes.forEach((b) => { b.innerHTML = draw(1 + Math.floor(Math.random() * 6)); });
      setTimeout(tick, 80);
    };
    tick();
  });
}

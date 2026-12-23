// Ultra und Allwissend rechnen, ohne den Tisch anzuhalten: im Web Worker, sonst in kleinen Stücken im Vordergrund.
// Frist: nach budgetMs zählt das bis dahin Gerechnete (die Generatoren fragen ctx.timeUp()).
import { isExtreme } from '../game.js';
import { levelOf } from '../levels.js';
import { allwissendGen, ALLES } from './allwissend.js';
import { xAllwissendGen, X_ALLES } from './xallwissend.js';
import { ultraGen, ULTRA } from './ultra.js';
import { xUltraGen, X_ULTRA } from './xultra.js';

// Höchste Denkzeit eines Ultra-Zugs im Spiel (die Spieler wollten bis zu 3 Sekunden).
export const THINK_MS = 2800;
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export function ultraGenFor(s, seat, ctx) {
  if (levelOf(s, seat) === 'allwissend') return isExtreme(s) ? xAllwissendGen(s, seat, X_ALLES, ctx) : allwissendGen(s, seat, ALLES, ctx);
  return isExtreme(s) ? xUltraGen(s, seat, X_ULTRA, ctx) : ultraGen(s, seat, ULTRA, ctx);
}

// Lässt einen Generator laufen: höchstens sliceMs am Stück, dann darf die Oberfläche wieder ran.
export function runSliced(gen, { sliceMs = 12, now: clock = now, defer = (f) => setTimeout(f, 0) } = {}) {
  return new Promise((resolve, reject) => {
    const step = () => {
      const end = clock() + sliceMs;
      try {
        let r;
        do {
          r = gen.next();
          if (r.done) { resolve(r.value); return; }
        } while (clock() < end);
      } catch (e) { reject(e); return; }
      defer(step);
    };
    step();
  });
}

function thinkHere(s, seat, budgetMs) {
  const end = now() + budgetMs;
  return runSliced(ultraGenFor(s, seat, { timeUp: () => now() > end }));
}

// Ein Worker für alle Ultra-Züge; fällt er aus (kein Worker, gesperrt, Fehler, keine Antwort), rechnet der
// Vordergrund weiter.
let worker = null;
let broken = false;
let nextId = 1;
const waiting = new Map();

function failAll() {
  broken = true;
  if (worker) { try { worker.terminate(); } catch { /* schon weg */ } }
  worker = null;
  for (const w of waiting.values()) { clearTimeout(w.dog); w.fallback(); }
  waiting.clear();
}

function getWorker() {
  if (broken || typeof Worker === 'undefined') return null;
  if (worker) return worker;
  try {
    // Gleiche Versionsmarke wie dieses Modul, damit nach einem Update kein alter Worker geladen wird.
    const v = new URL(import.meta.url).search;
    worker = new Worker(new URL('./worker.js' + v, import.meta.url), { type: 'module' });
    worker.onmessage = (e) => {
      const w = waiting.get(e.data && e.data.id);
      if (!w) return;
      waiting.delete(e.data.id);
      clearTimeout(w.dog);
      if (e.data.err) w.fallback(); else w.resolve(e.data.a);
    };
    worker.onerror = () => failAll();
    worker.onmessageerror = () => failAll();
  } catch {
    broken = true;
    worker = null;
  }
  return worker;
}

export function think(s, seat, { budgetMs = THINK_MS } = {}) {
  const w = getWorker();
  if (!w) return thinkHere(s, seat, budgetMs);
  return new Promise((resolve, reject) => {
    const id = nextId++;
    const fallback = () => thinkHere(s, seat, Math.min(budgetMs, 1500)).then(resolve, reject);
    // Wachhund: antwortet der Worker nicht rechtzeitig, gilt er als kaputt. Der Worker rechnet einen Zug nach dem
    // anderen (z. B. verdeckte Ansagen mehrerer Ultra-Computer), daher zählen die wartenden Züge mit.
    const per = Number.isFinite(budgetMs) ? budgetMs : 30000;
    const dog = setTimeout(() => { if (waiting.has(id)) failAll(); }, per * (waiting.size + 1) + 4000);
    waiting.set(id, { resolve, fallback, dog });
    try { w.postMessage({ id, s, seat, budgetMs }); } catch { failAll(); }
  });
}

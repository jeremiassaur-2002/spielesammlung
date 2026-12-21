// Web Worker für Ultra: rechnet einen Zug im Hintergrund, die Oberfläche bleibt bedienbar.
import { ultraGenFor } from './think.js';

self.onmessage = (e) => {
  const { id, s, seat, budgetMs } = e.data || {};
  const end = performance.now() + budgetMs;
  try {
    const g = ultraGenFor(s, seat, { timeUp: () => performance.now() > end });
    let r = g.next();
    while (!r.done) r = g.next();
    self.postMessage({ id, a: r.value });
  } catch (err) {
    self.postMessage({ id, err: String((err && err.message) || err) });
  }
};

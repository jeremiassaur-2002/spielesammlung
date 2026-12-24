// Sitzordnung und Versionsabgleich im Warteraum (rein, ohne Netz).

const byJoin = (a, b) => a.joinTs - b.joinTs || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

// Erst die Einträge in der Reihenfolge von `order`, dann alle übrigen nach Beitrittszeit.
export function orderEntries(entries, order) {
  const byId = new Map(entries.map((e) => [e.id, e]));
  const out = [];
  const used = new Set();
  for (const id of order || []) {
    if (byId.has(id) && !used.has(id)) { out.push(byId.get(id)); used.add(id); }
  }
  return out.concat(entries.filter((e) => !used.has(e.id)).sort(byJoin));
}

export function moved(ids, id, dir) {
  const out = ids.slice();
  const i = out.indexOf(id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= out.length) return out;
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

export function shuffled(ids, rnd = Math.random) {
  const out = ids.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// Namen anwesender Menschen, deren App-Version von der eigenen abweicht.
export function versionMismatch(entries, mine) {
  return entries.filter((e) => !e.bot && e.online && e.v && e.v !== mine).map((e) => e.name);
}

// Tauscht zwei Plätze, alle anderen bleiben sitzen.
export function swapped(ids, a, b) {
  const i = ids.indexOf(a); const j = ids.indexOf(b);
  const out = ids.slice();
  if (i >= 0 && j >= 0) [out[i], out[j]] = [out[j], out[i]];
  return out;
}

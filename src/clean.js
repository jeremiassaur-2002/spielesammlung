// Prüfen, was von anderen Geräten kommt. Alles daraus landet irgendwann in der Oberfläche.
const ID = /^[\w-]{1,48}$/;
export const goodId = (x) => typeof x === 'string' && ID.test(x);
export const cleanName = (x) => String(typeof x === 'string' ? x : '?').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, 16) || '?';

export function cleanRoster(list) {
  if (!Array.isArray(list) || !list.length || list.length > 40) return null;
  const out = [];
  for (const p of list) {
    if (!p || !goodId(p.id) || out.some((x) => x.id === p.id)) return null;
    out.push({ id: p.id, name: cleanName(p.name), bot: !!p.bot, ...(p.bot ? { lvl: goodId(p.lvl) ? p.lvl : 'mittel' } : { pub: typeof p.pub === 'string' ? p.pub : null }) });
  }
  return out;
}

// Spielstand vom Spielleiter: Zeichen, aus denen HTML werden könnte, fliegen aus allen Texten.
export function defang(x, depth = 0) {
  if (typeof x === 'string') return x.replace(/[<>&"'`]/g, '');
  if (x === null || typeof x === 'number' || typeof x === 'boolean') return x;
  if (typeof x !== 'object' || depth > 12) return null;
  if (Array.isArray(x)) return x.map((v) => defang(v, depth + 1));
  const out = {};
  for (const [k, v] of Object.entries(x)) if (k !== '__proto__') out[k.replace(/[<>&"'`]/g, '')] = defang(v, depth + 1);
  return out;
}

// Liest die Namensdatei (namen.js). Ist sie leer, unvollständig oder durch einen Tippfehler kaputt, läuft die App
// trotzdem: Dann steht statt des Namens die Kennung da.
const NAMEN = await import('./namen.js').then((m) => m.NAMEN || {}, (e) => { console.error('namen.js ist kaputt', e); return {}; });

export function pickName(list, id) {
  const x = Object.prototype.hasOwnProperty.call(list, id) && typeof list[id] === 'string' ? list[id].trim().slice(0, 40) : '';
  return x || id.charAt(0).toUpperCase() + id.slice(1);
}
// nameOf('durak') ist der Name eines Spiels, nameOf('app') der Name der App.
export const nameOf = (id) => pickName(NAMEN, id);

// Tür zum Raum im WLAN: Der Schlüssel eines Raums entsteht absichtlich langsam aus dem Code (net.js). Handys, die ihre Seite
// vom Handy des Spielleiters laden, haben kein crypto.subtle und bräuchten dafür viele Sekunden. Der Spielleiter hinterlegt
// ihn deshalb bei seinem Vermittler, verschlossen mit einer schnelleren Ableitung aus demselben Code. Dort hört nur mit, wer
// im WLAN ist. Der Vermittler nimmt die Tür nur vom Spielleiter an (LanHub.java).
import { roomKeys, keysFrom, seal, unseal, toB64, fromB64 } from './net.js';

const ROUNDS = 60000;
const topicOf = (k) => k.topic + '/key';

export async function door(code, bits) {
  const k = await roomKeys(code, ROUNDS);
  return [topicOf(k), await seal(k.key, { k: 'tuer', bits: toB64(bits) })];
}

// Anklopfen: keys wird erst erfüllt, wenn der Spielleiter mit diesem Raum da ist. onState meldet 'da' (Vermittler erreicht)
// und 'fehlt' (erreicht, aber diesen Raum gibt es dort nicht).
export function knock(code, makePool, { missMs = 4000, onState = () => {} } = {}) {
  let pool = null; let timer = null; let off = false;
  const close = () => { off = true; clearTimeout(timer); if (pool) pool.close(); };
  const keys = (async () => {
    const k = await roomKeys(code, ROUNDS);
    return new Promise((resolve, reject) => {
      if (off) return;
      pool = makePool({
        onMessage: async (topic, text) => {
          const m = await unseal(k.key, text);
          if (off || !m || m.k !== 'tuer' || typeof m.bits !== 'string') return;
          const bits = fromB64(m.bits);
          if (bits.length !== 64) return;
          close();
          keysFrom(bits).then(resolve, reject);
        },
        onStatus: () => {
          clearTimeout(timer);
          if (off || !pool || !pool.connectedCount()) return;
          onState('da');
          timer = setTimeout(() => onState('fehlt'), missMs);
        },
      });
      pool.subscribe(topicOf(k));
      pool.connect();
    });
  })();
  return { keys, close };
}

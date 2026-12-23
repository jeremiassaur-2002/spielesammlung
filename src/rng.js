// Deterministischer Zufall (nur Ganzzahl-Operationen, auf allen JS-Engines identisch).
export function hash32(...nums) {
  let h = 0x811c9dc5;
  for (const n of nums) {
    let x = n >>> 0;
    for (let i = 0; i < 4; i++) {
      h ^= x & 0xff;
      h = Math.imul(h, 0x01000193) >>> 0;
      x >>>= 8;
    }
  }
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

export function hashString(str) {
  const codes = [];
  for (let i = 0; i < str.length; i++) codes.push(str.charCodeAt(i));
  return hash32(...codes);
}

// mulberry32, liefert uint32
export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  };
}

export function randInt(rng, n) {
  const lim = 0x100000000 - (0x100000000 % n);
  let x;
  do { x = rng(); } while (x >= lim);
  return x % n;
}

export function shuffle(arr, rng) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(rng, i + 1);
    const t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}

const rotl = (x, n) => (x << n) | (x >>> (32 - n));

// ChaCha20 als Zufallsquelle, liefert uint32. key: 8 Wörter (256 Bit), nonce: bis zu 3 Wörter.
// Anders als bei mulberry32 lässt sich aus den eigenen Karten nicht auf die übrigen schließen.
export function chachaRng(key, ...nonce) {
  const base = [0x61707865, 0x3320646e, 0x79622d32, 0x6b206574, ...key.map((x) => x | 0), 0, nonce[0] | 0, nonce[1] | 0, nonce[2] | 0];
  let buf = []; let ctr = 0;
  const block = () => {
    base[12] = ctr++;
    const x = base.slice();
    const q = (a, b, c, d) => {
      x[a] = (x[a] + x[b]) | 0; x[d] = rotl(x[d] ^ x[a], 16);
      x[c] = (x[c] + x[d]) | 0; x[b] = rotl(x[b] ^ x[c], 12);
      x[a] = (x[a] + x[b]) | 0; x[d] = rotl(x[d] ^ x[a], 8);
      x[c] = (x[c] + x[d]) | 0; x[b] = rotl(x[b] ^ x[c], 7);
    };
    for (let i = 0; i < 10; i++) {
      q(0, 4, 8, 12); q(1, 5, 9, 13); q(2, 6, 10, 14); q(3, 7, 11, 15);
      q(0, 5, 10, 15); q(1, 6, 11, 12); q(2, 7, 8, 13); q(3, 4, 9, 14);
    }
    buf = x.map((v, i) => (v + base[i]) >>> 0);
  };
  return function next() {
    if (!buf.length) block();
    return buf.shift();
  };
}

// Startwert einer Partie: eine Zahl (ältere Partien im Archiv, Tests) oder 8 Zufallswörter.
// seed = kleine Zahl für Geber und Computer-Zufall; key = geheimer Schlüssel fürs Mischen.
export function splitSeed(seed) {
  if (Array.isArray(seed)) return { seed: chachaRng(seed, 0xb07)(), key: seed.map((x) => x >>> 0) };
  return { seed: seed >>> 0 };
}

export function dealRng(s, salt) {
  return s.key ? chachaRng(s.key, s.round, salt) : makeRng(hash32(s.seed, s.round, salt));
}

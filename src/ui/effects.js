// Effekte des Tischs „Magisch bei Kerzenlicht“: Funken bei Zauberer und Drache, Leuchten der Sonderkarten.

export function sparkKind(cardId) {
  if (/^Z\d$/.test(cardId)) return 'gold';
  if (cardId === 'DRA') return 'fire';
  return null;
}

const PALETTE = { gold: ['#fff3c4', '#ffd76a', '#f3b13c'], fire: ['#ffe08a', '#ff9a3c', '#ff5a2a'] };

// Funken fliegen ringsum auseinander, leicht nach oben versetzt (Wärme steigt).
export function sparkParticles(kind, n = 16, rnd = Math.random) {
  const pal = PALETTE[kind];
  if (!pal) return [];
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 + rnd() * 0.5;
    const dist = 40 + rnd() * 44;
    return {
      dx: Math.round(Math.cos(a) * dist),
      dy: Math.round(Math.sin(a) * dist - 10),
      delay: Math.round(rnd() * 120),
      size: 4 + Math.round(rnd() * 4),
      color: pal[i % pal.length],
    };
  });
}

export const isSpecialCard = (id) => !/^[brgyp]\d+$/.test(id);

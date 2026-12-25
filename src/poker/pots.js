// Töpfe. put[i]: was Platz i in dieser Hand insgesamt gesetzt hat, folded[i]: hat gepasst (oder spielt nicht mit).

// Was niemand mitgegangen ist, geht zurück: { seat, amount } oder null.
export function uncalled(put, folded) {
  const top = Math.max(...put); const who = put.indexOf(top);
  if (put.filter((x) => x === top).length !== 1 || folded[who]) return null;
  const amount = top - Math.max(0, ...put.filter((_, i) => i !== who));
  return amount > 0 ? { seat: who, amount } : null;
}

// Haupttopf zuerst, dann die Nebentöpfe: [{ amount, seats }]. seats: Plätze, die ihn gewinnen können.
export function makePots(put, folded) {
  const alive = put.map((_, i) => i).filter((i) => !folded[i]);
  const out = []; let done = 0;
  for (const level of [...new Set(alive.map((i) => put[i]))].sort((a, b) => a - b)) {
    if (level <= done) continue;
    const amount = put.reduce((sum, x) => sum + Math.min(x, level) - Math.min(x, done), 0);
    out.push({ amount, seats: alive.filter((i) => put[i] >= level) });
    done = level;
  }
  // Hat jemand, der gepasst hat, mehr gesetzt als alle Übrigen, gehört auch das in den letzten Topf.
  const rest = put.reduce((sum, x) => sum + Math.max(0, x - done), 0);
  if (rest && out.length) out[out.length - 1].amount += rest; else if (rest) out.push({ amount: rest, seats: alive });
  return out;
}

// Teilt einen Betrag auf die Gewinner auf. Bleibt etwas übrig, bekommen es Chip für Chip die Ersten in winners
// (dort stehen die Plätze ab links vom Geber).
export function split(amount, winners, unit) {
  const each = Math.floor(amount / unit / winners.length) * unit;
  let rest = amount - each * winners.length;
  return winners.map(() => { const x = Math.min(unit, rest); rest -= x; return each + x; });
}

// scores[i]: Wert des Blatts, order: Plätze ab links vom Geber. Liefert [{ amount, seats, win, each }].
export function payout(pots, scores, order, unit) {
  return pots.map((p) => {
    const best = Math.max(...p.seats.map((i) => scores[i]));
    const win = order.filter((i) => p.seats.includes(i) && scores[i] === best);
    return { ...p, win, each: split(p.amount, win, unit) };
  });
}

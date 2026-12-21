// Rangliste einer Partie (rein): Plätze, Werte je Spieler und Auszeichnungen.
// Wizard: mehr Punkte sind besser. Extreme: weniger Strafpunkte sind besser. Gleicher Stand, gleicher Platz.

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MEDAL = ['🥇', '🥈', '🥉'];

function wizardRow(seat, history) {
  let hits = 0; let streak = 0; let run = 0; let tricks = 0; let best = null; let bold = null;
  for (const h of history) {
    const b = h.bids[seat]; const t = h.tricks[seat]; const d = h.delta[seat];
    tricks += t;
    if (b === t) {
      hits++; run++; streak = Math.max(streak, run);
      if (b >= 1 && (!bold || b > bold.bid)) bold = { bid: b, round: h.round };
    } else run = 0;
    if (!best || d > best.delta) best = { delta: d, round: h.round };
  }
  return { hits, rounds: history.length, streak, tricks, best, bold };
}

function extremeRow(seat, history) {
  let clean = 0; let tricks = 0; let magician = 0; let mage = null;
  for (const h of history) {
    const p = h.points[seat];
    if (p === 0) clean++;
    tricks += h.won[seat];
    if (h.magician === seat) {
      magician++;
      if (!mage || p < mage.points) mage = { points: p, round: h.round };
    }
  }
  return { rounds: history.length, clean, tricks, magician, mage };
}

// Beste Spieler nach value (größer besser, außer low); null-Werte und Werte unter min zählen nicht.
function leaders(rows, value, { min = 1, low = false } = {}) {
  const vals = rows.map((r) => value(r)).filter((v) => v !== null && v !== undefined && (low || v >= min));
  if (!vals.length) return null;
  const top = low ? Math.min(...vals) : Math.max(...vals);
  return { top, rows: rows.filter((r) => value(r) === top) };
}

export function ranking({ kind, names, history, totals }) {
  const x = kind === 'extreme';
  const base = names.map((name, seat) => ({ seat, name, total: totals[seat], ...(x ? extremeRow(seat, history) : wizardRow(seat, history)) }));
  const better = (a, b) => (x ? a.total < b.total : a.total > b.total);
  for (const r of base) r.place = 1 + base.filter((o) => better(o, r)).length;
  const rows = base.slice().sort((a, b) => a.place - b.place || a.seat - b.seat);
  const awards = [];
  const add = (icon, title, L, text) => { if (L) awards.push({ icon, title, seats: L.rows.map((r) => r.seat).sort((a, b) => a - b), text: text(L) }); };
  const where = (L, f) => (L.rows.length === 1 ? f(L.rows[0]) : '');
  if (!x) {
    add('🎯', 'Treffsicher', leaders(base, (r) => r.hits), (L) => `${L.top} von ${history.length} Ansagen getroffen`);
    add('🔥', 'Längste Serie', leaders(base, (r) => r.streak, { min: 2 }), (L) => `${L.top} Runden in Folge getroffen`);
    add('💎', 'Beste Runde', leaders(base, (r) => (r.best ? r.best.delta : null)), (L) => `+${L.top}${where(L, (r) => ' in Runde ' + r.best.round)}`);
    add('🃏', 'Stichsammler', leaders(base, (r) => r.tricks), (L) => `${L.top} Stich${L.top === 1 ? '' : 'e'}`);
    add('🦁', 'Mutigste Ansage', leaders(base, (r) => (r.bold ? r.bold.bid : null), { min: 2 }), (L) => `${L.top} Stiche angesagt und gemacht${where(L, (r) => ` (Runde ${r.bold.round})`)}`);
  } else {
    add('🧼', 'Saubere Weste', leaders(base, (r) => r.clean), (L) => `${L.top} Runde${L.top === 1 ? '' : 'n'} ohne Strafpunkte`);
    add('🃏', 'Stichsammler', leaders(base, (r) => r.tricks), (L) => `${L.top} Stich${L.top === 1 ? '' : 'e'}`);
    add('🧙', 'Bester Magier', leaders(base, (r) => (r.mage ? r.mage.points : null), { low: true }), (L) => `als Magier ${L.top} Strafpunkt${L.top === 1 ? '' : 'e'}${where(L, (r) => ` (Runde ${r.mage.round})`)}`);
  }
  return { kind: x ? 'extreme' : 'wizard', rows, awards };
}

const join = (list) => (list.length <= 1 ? list.join('') : list.slice(0, -1).join(', ') + ' und ' + list[list.length - 1]);

export function rankingHTML(r, me) {
  const x = r.kind === 'extreme';
  const nm = (row) => esc(row.name) + (row.seat === me ? ' (du)' : '');
  const head = x ? '<th>Platz</th><th>Spieler</th><th>Strafp.</th><th>ohne Strafe</th><th>Stiche</th>'
    : '<th>Platz</th><th>Spieler</th><th>Punkte</th><th>Treffer</th><th>Beste Runde</th>';
  const body = r.rows.map((row) => {
    const place = `${MEDAL[row.place - 1] || ''} ${row.place}.`.trim();
    const cells = x
      ? `<td>${row.total}</td><td>${row.clean}/${row.rounds}</td><td>${row.tricks}</td>`
      : `<td>${row.total}</td><td>${row.hits}/${row.rounds}</td><td>${row.best ? (row.best.delta > 0 ? '+' : '') + row.best.delta : '–'}</td>`;
    return `<tr class="${row.place === 1 ? 'top' : ''} ${row.seat === me ? 'me' : ''}"><td class="pl">${place}</td><td>${nm(row)}</td>${cells}</tr>`;
  }).join('');
  let h = `<h4 class="sub">Rangliste</h4><div class="scroll"><table class="rank"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
  if (r.awards.length) {
    const names = (seats) => join(seats.map((s) => nm(r.rows.find((row) => row.seat === s))));
    h += `<h4 class="sub">Auszeichnungen</h4><ul class="awards">${r.awards.map((a) => `<li><span class="ai" aria-hidden="true">${a.icon}</span><span><b>${esc(a.title)}:</b> ${names(a.seats)} <small>${esc(a.text)}</small></span></li>`).join('')}</ul>`;
  }
  return h;
}

// Statistik aus dem Spielarchiv dieses Geräts (rein). Menschen werden nach Gerät gezählt,
// Computer nach Stufe zusammengefasst. Wizard: Punkte (mehr ist besser), Extreme: Strafpunkte (weniger ist besser).
import { BOT_LEVELS, publicLevelName, normalizeLevel } from './levels.js';
import { nameOf } from './names.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function keyOf(p) { return p.bot ? 'c:' + normalizeLevel(p.lvl) : 'h:' + p.id; }

function blank(p, key, me) {
  return {
    key, me, bot: !!p.bot, lvl: p.bot ? normalizeLevel(p.lvl) : null,
    name: p.bot ? `Computer (${publicLevelName(normalizeLevel(p.lvl))})` : p.name,
    games: 0, wins: 0, rounds: 0, total: 0, best: null, ts: -1,
    // Wizard
    hits: 0, high: 0, low: 0, sumRound: 0,
    // Extreme
    magician: 0,
  };
}

function finish(rows) {
  const out = [...rows.values()].map((r) => ({
    ...r,
    avgGame: r.games ? r.total / r.games : 0,
    avgRound: r.rounds ? r.sumRound / r.rounds : 0,
    hitRate: r.rounds ? r.hits / r.rounds : 0,
  }));
  // Du zuerst, dann Menschen nach Partien, dann Computer nach Stufe.
  const rank = (r) => (r.me ? 0 : r.bot ? 2 : 1);
  return out.sort((a, b) => rank(a) - rank(b) || (a.bot && b.bot ? BOT_LEVELS.indexOf(a.lvl) - BOT_LEVELS.indexOf(b.lvl) : b.games - a.games || a.name.localeCompare(b.name)));
}

export function computeStats(archive, myId) {
  const kinds = { wizard: { games: 0, rows: new Map() }, extreme: { games: 0, rows: new Map() } };
  for (const e of Array.isArray(archive) ? archive : []) {
    if (!e || !Array.isArray(e.roster) || !Array.isArray(e.history) || !Array.isArray(e.totals)) continue;
    const xg = e.cfg && e.cfg.game === 'extreme';
    const K = kinds[xg ? 'extreme' : 'wizard'];
    K.games++;
    const meId = e.mySeat !== null && e.mySeat !== undefined && e.roster[e.mySeat] ? e.roster[e.mySeat].id : myId;
    e.roster.forEach((p, i) => {
      const key = keyOf(p);
      const me = !p.bot && (p.id === myId || p.id === meId);
      let r = K.rows.get(key);
      if (!r) { r = blank(p, key, me); K.rows.set(key, r); }
      if (!p.bot && (e.ts || 0) >= r.ts) { r.name = p.name; r.ts = e.ts || 0; }
      r.games++;
      if ((e.winners || []).includes(i)) r.wins++;
      const t = e.totals[i];
      r.total += t;
      r.best = r.best === null ? t : xg ? Math.min(r.best, t) : Math.max(r.best, t);
      for (const h of e.history) {
        r.rounds++;
        if (xg) {
          r.sumRound += h.points ? h.points[i] : 0;
          if (h.magician === i) r.magician++;
        } else {
          r.sumRound += h.delta ? h.delta[i] : 0;
          const b = h.bids[i]; const k = h.tricks[i];
          if (b === k) r.hits++; else if (b > k) r.high++; else r.low++;
        }
      }
    });
  }
  return {
    wizard: { games: kinds.wizard.games, rows: finish(kinds.wizard.rows) },
    extreme: { games: kinds.extreme.games, rows: finish(kinds.extreme.rows) },
  };
}

const pct = (x) => Math.round(x * 100) + ' %';
const one = (x) => (Math.round(x * 10) / 10).toLocaleString('de-DE');
const who = (r) => (r.me ? 'Du' : esc(r.name));

export function statsHTML(S) {
  let h = '<h3>Statistik</h3>';
  if (!S.wizard.games && !S.extreme.games) {
    return h + '<p>Noch keine Partien. Nach jeder beendeten Partie zählt die Statistik mit.</p>';
  }
  h += '<p class="hint">Aus dem Spielarchiv auf diesem Gerät (bis zu 100 Partien).</p>';
  if (S.wizard.games) {
    h += `<h4 class="sub">${esc(nameOf('wizard'))} · ${S.wizard.games} Partie${S.wizard.games === 1 ? '' : 'n'}</h4><div class="scroll"><table class="stats"><thead><tr><th>Spieler</th><th>Partien</th><th>Siege</th><th>Treffer</th><th>Ø Pkt.</th></tr></thead><tbody>`
      + S.wizard.rows.map((r) => `<tr class="${r.me ? 'me' : ''}"><td>${who(r)}<small>Ansage zu hoch ${pct(r.rounds ? r.high / r.rounds : 0)}, zu tief ${pct(r.rounds ? r.low / r.rounds : 0)} · Ø ${one(r.avgRound)} je Runde · beste ${r.best}</small></td><td>${r.games}</td><td>${r.wins}</td><td>${pct(r.hitRate)}</td><td>${one(r.avgGame)}</td></tr>`).join('')
      + '</tbody></table></div>';
  }
  if (S.extreme.games) {
    h += `<h4 class="sub">${esc(nameOf('wizard'))} Extreme · ${S.extreme.games} Partie${S.extreme.games === 1 ? '' : 'n'}</h4><div class="scroll"><table class="stats"><thead><tr><th>Spieler</th><th>Partien</th><th>Siege</th><th>Ø Strafp.</th><th>Magier</th></tr></thead><tbody>`
      + S.extreme.rows.map((r) => `<tr class="${r.me ? 'me' : ''}"><td>${who(r)}<small>Ø ${one(r.avgRound)} je Runde · beste ${r.best}</small></td><td>${r.games}</td><td>${r.wins}</td><td>${one(r.avgGame)}</td><td>${pct(r.rounds ? r.magician / r.rounds : 0)}</td></tr>`).join('')
      + '</tbody></table></div><p class="hint">Extreme: weniger Strafpunkte sind besser. „Magier“: Anteil der Runden mit dem Schwarzen Magier.</p>';
  }
  return h;
}

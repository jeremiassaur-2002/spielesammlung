// Spiel-Einstellungen des Spielleiters (rein, ohne Netz). Engine und Oberfläche nutzen dieselbe Normalisierung.
import { EDITION_SPECIALS } from './cards.js';

export const EDITIONS = {
  klassik: { name: 'Klassik', short: 'Klassik' },
  j20: { name: '20 Jahre', short: '20 Jahre' },
  j25: { name: '25 Jahre', short: '25 Jahre' },
  j30: { name: '30 Jahre', short: '30 Jahre' },
};
export const BID_RULES = ['pm1', 'free', 'hidden', 'secret'];
export const VARIANTS = ['normal', 'hellsehen', 'einfarbig', 'maximus'];
export const TIMER_STEPS = [0, 15, 30, 45, 60, 90, 120];

export const DEFAULT_CFG = Object.freeze({
  game: 'wizard', edition: 'j30', bid: 'pm1', pm1From: 1, variant: 'normal', wolke: 'trick',
  timer: Object.freeze({ sec: 0, mode: 'auto', pen: 10 }),
});

const int = (x, lo, hi, d) => {
  const v = Number(x);
  if (!Number.isFinite(v)) return d;
  return Math.max(lo, Math.min(hi, Math.floor(v)));
};

export function hasSpecial(cfg, id) { return (EDITION_SPECIALS[cfg.edition] || []).includes(id); }

export function numRoundsFor(cfg, n) {
  if (cfg.variant === 'maximus') return 5;
  if (cfg.variant === 'einfarbig') return 12;
  return Math.floor(60 / n);
}

export function normalizeCfg(raw, n) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const edition = Object.prototype.hasOwnProperty.call(EDITIONS, r.edition) ? r.edition : DEFAULT_CFG.edition;
  const bid = BID_RULES.includes(r.bid) ? r.bid : r.pm1 === false ? 'free' : 'pm1';
  const variant = edition === 'klassik' && VARIANTS.includes(r.variant) ? r.variant : 'normal';
  const withWolke = (EDITION_SPECIALS[edition] || []).includes('WOL');
  const wolke = !withWolke ? 'end' : r.wolke === 'trick' || r.wolke === 'end' ? r.wolke : edition === 'j30' ? 'trick' : 'end';
  const t = r.timer && typeof r.timer === 'object' ? r.timer : {};
  const timer = {
    sec: TIMER_STEPS.includes(t.sec) ? t.sec : 0,
    mode: t.mode === 'penalty' ? 'penalty' : 'auto',
    pen: Math.max(5, Math.min(50, Math.round(int(t.pen, 0, 1000, 10) / 5) * 5)),
  };
  const cfg = { game: 'wizard', edition, bid, pm1From: int(r.pm1From, 1, 20, 1), variant, wolke, timer };
  if (n) cfg.pm1From = Math.min(cfg.pm1From, numRoundsFor(cfg, n));
  return cfg;
}

// Gründe, warum mit dieser Einstellung und Personenzahl nicht gestartet werden kann.
export function cfgProblems(cfg, n) {
  const out = [];
  if (n < 3 || n > 6) out.push('Es braucht 3 bis 6 Spieler.');
  if (cfg.variant === 'einfarbig' && (n < 3 || n > 4)) out.push('Einfarbig geht nur mit 3 oder 4 Personen.');
  return out;
}

export function cfgChips(cfg) {
  const k = (EDITION_SPECIALS[cfg.edition] || []).length;
  const out = [cfg.edition === 'klassik' ? 'Klassik ohne Sonderkarten' : `${EDITIONS[cfg.edition].name}: ${k} Sonderkarten`];
  if (cfg.variant === 'hellsehen') out.push('Hellsehen');
  if (cfg.variant === 'einfarbig') out.push('Einfarbig');
  if (cfg.variant === 'maximus') out.push('Wizard Maximus');
  if (cfg.bid === 'pm1') out.push(`±1-Regel ab Runde ${cfg.pm1From}`);
  if (cfg.bid === 'free') out.push('Ansagen ohne ±1-Regel');
  if (cfg.bid === 'hidden') out.push('Verdeckte Ansage');
  if (cfg.bid === 'secret') out.push('Geheime Ansage');
  if ((EDITION_SPECIALS[cfg.edition] || []).includes('WOL')) out.push(cfg.wolke === 'trick' ? 'Wolke sofort' : 'Wolke am Rundenende');
  if (cfg.timer.sec) out.push(cfg.timer.mode === 'auto' ? `${cfg.timer.sec} s Zugzeit, dann Computer` : `${cfg.timer.sec} s Zugzeit, −${cfg.timer.pen} je Überschreitung`);
  out.push(cfg.variant === 'einfarbig' ? '3–4 Spieler' : '3–6 Spieler');
  return out;
}

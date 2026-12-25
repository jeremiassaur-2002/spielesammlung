// Werwolf: Regeln und Sicht je Platz. Der volle Stand (alle Rollen) liegt nur auf dem Handy des Spielleiters.
// Alles Geheime einer Sicht steckt im Feld x: ein Text, der für jeden Platz gleich lang ist. So verrät nicht einmal die
// Länge der verschlüsselten Nachricht, wer eine besondere Rolle hat. Aus demselben Grund schickt nachts jeder Lebende
// gleich viele und gleich lange Züge.
import { RuleError } from '../partie.js';
import { normalize, deal } from './config.js';

export const SECRET_LEN = 720;
const SOON = { rolle: 900, nacht: 2600, hexe: 2600, tag: 4000, stich: 4000, schuss: 900 }; // Luft, nachdem der Letzte fertig ist
const LIMIT = { rolle: 90, stich: 45, schuss: 40 };
const WAIT = { rolle: 25, nacht: 15, hexe: 12, tag: 60, stich: 20, schuss: 20 }; // So lange wartet das Dorf auf Abwesende

// ---------- Züge ----------
// Nacht: „Ziel zweitesZiel heilen fertig“, immer gleich lang.
const NIGHT = /^(\d\d|--) (\d\d|--) ([01]) ([01])$/;
const two = (z) => (z === null || z === undefined || z < 0 ? '--' : String(z).padStart(2, '0'));
export const nightMove = (z, y = -1, h = false, d = false) => ({ t: 'nacht', w: `${two(z)} ${two(y)} ${h ? 1 : 0} ${d ? 1 : 0}` });
const num = (t) => (t === '--' ? -1 : Number(t));

// Geheimer Teil einer Sicht. Darin stehen nur Zahlen und Kennungen. Einfache Anführungszeichen, weil JSON doppelte mit
// einem Schrägstrich verlängern würde und die Länge dann doch wieder etwas verriete.
const pack = (x) => JSON.stringify(x).replaceAll('"', "'").padEnd(SECRET_LEN);
export const secretOf = (v) => { try { const x = JSON.parse(v.x.replaceAll("'", '"')); return x && typeof x === 'object' ? x : {}; } catch { return {}; } };

// Wen darf ich gerade antippen? Gilt für die Anzeige und für die Prüfung beim Spielleiter.
export function targetsOf(v, x = secretOf(v)) {
  const me = v.me;
  if (me === null || (v.phase === 'schuss' ? v.jaeger !== me : !v.p[me].alive)) return [];
  const list = v.p.map((_, i) => i).filter((i) => v.p[i].alive);
  if (v.phase === 'nacht') {
    if (x.r === 'wolf') return list.filter((i) => !x.m.includes(i) && i !== me);
    if (x.r === 'heiler') return list.filter((i) => i !== x.last);
    if (x.r === 'amor' && v.n === 1) return list;
    return list.filter((i) => i !== me);
  }
  if (v.phase === 'hexe' || v.phase === 'tag' || v.phase === 'schuss') return list.filter((i) => i !== me);
  if (v.phase === 'stich') return v.tied.filter((i) => i !== me && v.p[i].alive);
  return [];
}

const living = (s) => s.role.map((_, i) => i).filter((i) => s.alive[i]);
const wolves = (s) => living(s).filter((i) => s.role[i] === 'wolf');
const seatWith = (s, r) => living(s).find((i) => s.role[i] === r) ?? -1;

// Zählt Stimmen je Platz.
function tally(list, n) {
  const c = Array(n).fill(0);
  for (const z of list) if (z !== null && z >= 0) c[z]++;
  const max = Math.max(0, ...c);
  return { c, max, top: max ? c.map((_, i) => i).filter((i) => c[i] === max) : [] };
}

// Zwei Verliebte, von denen genau einer Werwolf ist, spielen gegen alle.
const mixed = (s) => !!s.couple && s.couple.every((i) => s.alive[i]) && s.couple.filter((i) => s.role[i] === 'wolf').length === 1;
export function winnerOf(s) {
  const all = living(s); const w = wolves(s).length;
  if (!all.length) return 'niemand';
  if (mixed(s)) return all.length === 2 ? 'liebe' : null;
  if (!w) return 'dorf';
  return w >= all.length - w ? 'wolf' : null;
}

// hostId: Gerät des Spielleiters. now: Uhr, in Tests von Hand gestellt.
export function rulesFor(hostId, now = () => Date.now()) {
  // ---------- Ablauf ----------
  const enter = (s, phase, sec) => {
    const N = s.role.length;
    Object.assign(s, { phase, at: now(), limit: sec ? now() + sec * 1000 : null, soon: false, done: Array(N).fill(false), pick: Array(N).fill(-1), pick2: Array(N).fill(-1), heal: false, votes: Array(N).fill(null) });
    s.until = s.limit;
  };
  const night = (s) => {
    s.n++;
    s.tied = null;
    s.night = { opfer: -1, schild: -1, heil: false, gift: -1, blick: -1 };
    enter(s, 'nacht', s.cfg.nacht);
  };
  const report = (s, kind, after, news, rnd) => {
    enter(s, 'bericht', 6 + news.length * 2.5);
    Object.assign(s, { kind, after, news, spruch: rnd.int(1000) });
  };
  const die = (s, z, how, news) => {
    if (z < 0 || !s.alive[z]) return;
    s.alive[z] = false;
    s.out[z] = { n: s.n, how };
    if (s.cfg.zeigen) s.shown[z] = true;
    if (s.role[z] === 'jaeger') s.jaeger = z;
    news.push({ z, how });
    if (s.couple && s.couple.includes(z)) die(s, s.couple.find((i) => i !== z), 'kummer', news);
  };
  const look = (s, seat) => {
    const z = s.pick[seat];
    if (z < 0) return;
    s.night.blick = z;
    s.seen.push([z, s.cfg.blick === 'rolle' ? s.role[z] : s.role[z] === 'wolf' ? 1 : 0]);
  };
  // Die Hexe hat eine eigene Stunde. Es gibt sie auch, wenn niemand wissen darf, dass die Hexe tot ist.
  const witchHour = (s) => { const i = s.role.indexOf('hexe'); return i >= 0 && (s.alive[i] || !s.shown[i]); };

  const endNight = (s, rnd) => {
    const t = tally(wolves(s).map((i) => s.pick[i]), s.role.length);
    s.night.opfer = t.top.length > 1 ? rnd.pick(t.top) : t.top.length ? t.top[0] : -1;
    const heiler = seatWith(s, 'heiler');
    s.night.schild = heiler < 0 ? -1 : s.pick[heiler];
    s.last = s.night.schild;
    const seherin = seatWith(s, 'seherin');
    if (seherin >= 0 && !s.done[seherin]) look(s, seherin); // Zeit um, aber schon etwas angetippt
    const amor = s.n === 1 ? seatWith(s, 'amor') : -1;
    if (amor >= 0 && s.pick[amor] >= 0 && s.pick2[amor] >= 0) s.couple = [s.pick[amor], s.pick2[amor]];
    for (const i of living(s)) if (suspects(s, i) && s.pick[i] >= 0 && s.role[s.pick[i]] === 'wolf') s.spur[i]++;
    if (witchHour(s)) enter(s, 'hexe', Math.max(25, Math.round(s.cfg.nacht * 0.7)));
    else dawn(s, rnd);
  };
  // Wer nachts nichts zu tun hat, tippt einen Verdacht an.
  const suspects = (s, i) => ['dorf', 'jaeger', 'hexe'].includes(s.role[i]) || (s.role[i] === 'amor' && s.n > 1);

  const dawn = (s, rnd) => {
    const { night: x } = s; const hexe = s.phase === 'hexe' ? seatWith(s, 'hexe') : -1;
    if (hexe >= 0) {
      if (s.heal && s.trank.heil && x.opfer >= 0) { x.heil = true; s.trank.heil = false; }
      if (s.pick2[hexe] >= 0 && s.trank.gift) { x.gift = s.pick2[hexe]; s.trank.gift = false; }
    }
    const news = [];
    if (x.opfer !== x.schild && !x.heil) die(s, x.opfer, 'nacht', news);
    die(s, x.gift, 'nacht', news);
    s.log.push({ t: 'nacht', n: s.n, ...x, tot: news.map((y) => y.z), paar: s.n === 1 ? s.couple : null });
    // Gemischt, damit die Reihenfolge nicht verrät, wen die Wölfe geholt haben und wen die Hexe.
    const shuffled = rnd.shuffle(news);
    report(s, 'morgen', 'tag', shuffled, rnd);
  };

  const count = (s, rnd) => {
    const v = living(s).map((i) => s.votes[i]);
    const t = tally(v, s.role.length); const ab = v.filter((z) => z === null || z < 0).length;
    for (const i of living(s)) if (s.role[i] !== 'wolf' && s.votes[i] >= 0 && s.votes[i] !== null && s.role[s.votes[i]] === 'wolf') s.spur[i]++;
    const stich = s.phase === 'stich';
    s.res = { stich, c: t.c, ab, votes: s.cfg.wahl === 'offen' ? s.votes.slice() : null, z: -1 };
    const clear = t.max > 0 && ab <= t.max;
    if (clear && t.top.length > 1 && !stich) { s.log.push({ t: 'tag', n: s.n, c: t.c, z: -1, gleich: true }); enter(s, 'stich', LIMIT.stich); s.tied = t.top; return; }
    const news = [];
    if (clear && t.top.length === 1) { s.res.z = t.top[0]; die(s, t.top[0], 'dorf', news); }
    s.log.push({ t: 'tag', n: s.n, c: t.c, z: s.res.z, tot: news.map((y) => y.z) });
    s.tied = null;
    report(s, 'urteil', 'nacht', news, rnd);
  };

  const shoot = (s, rnd) => {
    const z = s.pick[s.jaeger]; const from = s.jaeger;
    s.jaeger = -1;
    const news = [];
    die(s, z, 'schuss', news);
    s.log.push({ t: 'schuss', n: s.n, von: from, z, tot: news.map((y) => y.z) });
    s.schuetze = from;
    report(s, 'schuss', s.after, news, rnd);
  };

  const goOn = (s) => {
    if (s.jaeger >= 0) { s.shown[s.jaeger] = true; enter(s, 'schuss', LIMIT.schuss); return; }
    const w = winnerOf(s);
    if (w) { enter(s, 'ende', 0); s.win = w; return; }
    if (s.after === 'tag') enter(s, 'tag', s.cfg.tag); else night(s);
  };

  const step = (s, rnd) => {
    switch (s.phase) {
      case 'rolle': night(s); break;
      case 'nacht': endNight(s, rnd); break;
      case 'hexe': dawn(s, rnd); break;
      case 'bericht': goOn(s); break;
      case 'tag': case 'stich': count(s, rnd); break;
      case 'schuss': shoot(s, rnd); break;
      default: throw new RuleError('Das geht gerade nicht');
    }
  };

  // Auf wen wartet das Dorf?
  const waiting = (s) => {
    if (s.phase === 'schuss') return s.done[s.jaeger] ? [] : [s.jaeger];
    if (s.phase === 'tag' || s.phase === 'stich') return living(s).filter((i) => s.votes[i] === null);
    return ['rolle', 'nacht', 'hexe'].includes(s.phase) ? living(s).filter((i) => !s.done[i]) : [];
  };
  const quarrel = (s) => s.phase === 'nacht' && new Set(wolves(s).map((i) => s.pick[i]).filter((z) => z >= 0)).size > 1;
  // Sind alle fertig, geht es nach einer kurzen Pause weiter. In der Zeit kann man sich bei der Abstimmung noch umentscheiden.
  const settle = (s) => {
    const ready = !waiting(s).length && !quarrel(s);
    const vote = s.phase === 'tag' || s.phase === 'stich';
    if (ready && !s.soon) s.voll = now();
    // Wer immer wieder umwählt, kann den Tag nicht endlos aufhalten.
    if (ready && (!s.soon || vote)) s.until = Math.min(s.limit ?? Infinity, now() + SOON[s.phase], s.voll + 12000);
    if (!ready) s.until = s.limit;
    s.soon = ready;
  };

  const create = ({ players, cfg, rnd }, game = 1) => {
    const c = normalize(cfg); const N = players.length;
    const host = players.findIndex((p) => p.id === hostId);
    const teller = c.leiter === 'erzaehlt' ? host : -1;
    const roles = rnd.shuffle(deal(c, teller < 0 ? N : N - 1));
    const role = players.map((_, i) => (i === teller ? 'leiter' : roles.pop()));
    const s = {
      cfg: c, names: players.map((p) => p.name), host, teller, role, alive: role.map((r) => r !== 'leiter'), shown: Array(N).fill(false), out: Array(N).fill(null),
      couple: null, n: 0, kind: null, after: null, news: [], spruch: rnd.int(1000), jaeger: -1, schuetze: -1, last: -1, trank: { heil: true, gift: true }, seen: [], tied: null, res: null, win: null, log: [], spur: Array(N).fill(0), night: null, game,
    };
    enter(s, 'rolle', LIMIT.rolle);
    return s;
  };

  // ---------- Züge ----------
  const nightAct = (s, seat, a) => {
    const m = typeof a.w === 'string' ? NIGHT.exec(a.w) : null;
    if (!m) throw new RuleError('Ungültiger Zug');
    const z = num(m[1]); const y = num(m[2]); const h = m[3] === '1'; const d = m[4] === '1';
    const r = s.role[seat]; const wolf = r === 'wolf' && s.phase === 'nacht';
    if (s.done[seat] && !wolf) throw new RuleError('Du bist für heute Nacht schon fertig.');
    const ok = targetsOf(view(s, seat));
    if (z >= 0 && !ok.includes(z)) throw new RuleError(r === 'heiler' && z === s.last ? 'Dieses Haus hast du letzte Nacht schon bewacht.' : 'Dieses Haus geht gerade nicht.');
    const amor = r === 'amor' && s.phase === 'nacht' && s.n === 1; const hexe = r === 'hexe' && s.phase === 'hexe';
    if (y >= 0 && !((amor || hexe) && ok.includes(y) && (hexe || y !== z))) throw new RuleError('Das geht gerade nicht.');
    if (h && !(hexe && s.trank.heil && s.night.opfer >= 0)) throw new RuleError('Das geht gerade nicht.');
    if (hexe && y >= 0 && !s.trank.gift) throw new RuleError('Das Gift ist schon verbraucht.');
    if (h && y === s.night.opfer) throw new RuleError('Retten und vergiften zugleich geht nicht.');
    if (amor && d && z >= 0 && y < 0) throw new RuleError('Tippe zwei Häuser an.');
    s.pick[seat] = z; s.pick2[seat] = y;
    if (hexe) s.heal = h;
    if (d && !s.done[seat] && r === 'seherin' && s.phase === 'nacht') look(s, seat);
    s.done[seat] = d;
  };

  const act = (s, seat, a, rnd) => {
    if (seat === -1) { if (a.t !== 'zeit') throw new RuleError('Ungültiger Zug'); step(s, rnd); return; }
    const boss = seat === s.host;
    switch (a.t) {
      case 'rolle':
        if (s.phase !== 'rolle' || !s.alive[seat]) throw new RuleError('Das geht gerade nicht');
        s.done[seat] = true;
        break;
      case 'nacht':
        if (s.phase !== 'nacht' && s.phase !== 'hexe') throw new RuleError('Die Nacht ist vorbei.');
        if (!s.alive[seat]) throw new RuleError('Du schaust als Geist nur noch zu.');
        nightAct(s, seat, a);
        break;
      case 'wahl':
        if (s.phase !== 'tag' && s.phase !== 'stich') throw new RuleError('Gerade wird nicht abgestimmt.');
        if (!s.alive[seat]) throw new RuleError('Geister stimmen nicht mit ab.');
        if (a.z !== -1 && !targetsOf(view(s, seat)).includes(a.z)) throw new RuleError('Gegen dieses Haus geht es gerade nicht.');
        s.votes[seat] = a.z;
        break;
      case 'schuss':
        if (s.phase !== 'schuss' || seat !== s.jaeger || s.done[seat]) throw new RuleError('Das geht gerade nicht');
        if (a.z !== -1 && !targetsOf(view(s, seat)).includes(a.z)) throw new RuleError('Dieses Haus geht gerade nicht.');
        s.pick[seat] = a.z; s.done[seat] = true;
        break;
      case 'weiter':
        if (!boss || !['bericht', 'tag', 'stich'].includes(s.phase)) throw new RuleError('Das geht gerade nicht');
        step(s, rnd);
        return;
      case 'mehr':
        if (!boss || s.phase !== 'tag' || !s.limit) throw new RuleError('Das geht gerade nicht');
        s.limit += 60000;
        if (!s.soon) s.until = s.limit;
        return;
      case 'neu': {
        if (!boss || s.phase !== 'ende') throw new RuleError('Das geht gerade nicht');
        const x = create({ players: s.names.map((name, i) => ({ name, id: i === s.host ? hostId : null })), cfg: s.cfg, rnd }, s.game + 1);
        for (const k of Object.keys(s)) delete s[k];
        Object.assign(s, x);
        return;
      }
      default: throw new RuleError('Unbekannter Zug');
    }
    settle(s);
  };

  // ---------- Sicht ----------
  const secret = (s, me) => {
    const r = s.role[me]; const up = s.alive[me]; const x = { r };
    if (r === 'wolf') { x.m = s.role.map((_, i) => i).filter((i) => i !== me && s.role[i] === 'wolf'); if (up && s.phase === 'nacht') { x.o = x.m.filter((i) => s.alive[i]).map((i) => [i, s.pick[i], s.done[i] ? 1 : 0]); x.u = quarrel(s); } }
    if (r === 'seherin') { x.seen = s.seen; x.neu = s.night && s.night.blick >= 0 ? 1 : 0; }
    if (r === 'heiler') x.last = s.last;
    if (r === 'hexe') { x.trank = s.trank; if (up && s.phase === 'hexe') { x.opfer = s.night.opfer; x.h = s.heal; } }
    if (s.couple && s.couple.includes(me)) x.lieb = s.couple.find((i) => i !== me);
    if (r === 'amor') x.paar = s.couple;
    if (up && ['nacht', 'hexe', 'rolle'].includes(s.phase)) { x.z = s.pick[me]; x.y = s.pick2[me]; x.d = s.done[me]; }
    // Der Erzähler sieht alles, Tote nur, wenn es so eingestellt ist. Der Jäger erst nach seinem Schuss.
    if (me === s.teller || (!up && s.cfg.tote === 'alles' && s.jaeger !== me)) {
      x.alle = s.role; x.paar = s.couple;
      if (me === s.teller) {
        x.offen = waiting(s);
        if (s.phase === 'nacht') x.wahl = wolves(s).map((i) => [i, s.pick[i]]);
        if (s.phase === 'hexe') x.opfer = s.night.opfer;
      }
    }
    return x;
  };
  const view = (s, seat) => {
    const me = seat === undefined ? null : seat; const end = s.phase === 'ende'; const vote = s.phase === 'tag' || s.phase === 'stich';
    const wait = waiting(s).length || (quarrel(s) ? 1 : 0); // Streit unter Wölfen geht das Dorf nichts an
    return {
      me, host: s.host, teller: s.teller, phase: s.phase, n: s.n, game: s.game, cfg: s.cfg,
      left: s.until === null || !Number.isFinite(s.until) ? null : Math.max(0, s.until - now()), soon: s.soon,
      p: s.names.map((name, i) => ({ name, alive: s.alive[i], role: end || s.shown[i] ? s.role[i] : null, out: s.out[i] })),
      wait, all: s.phase === 'schuss' ? 1 : living(s).length,
      kind: s.kind, news: s.news, spruch: s.spruch, res: s.res, tied: s.tied,
      jaeger: s.phase === 'schuss' ? s.jaeger : -1, schuetze: s.schuetze,
      votes: vote ? (s.cfg.wahl === 'offen' ? s.votes : s.votes.map((z, i) => (i === me ? z : null))) : null,
      voted: vote ? s.votes.map((z) => z !== null) : null,
      ...(end ? { win: s.win, couple: s.couple, log: s.log, spur: s.spur, seen: s.seen } : {}),
      x: pack(me === null ? {} : secret(s, me)),
    };
  };

  return {
    create, act, view,
    turn: waiting,
    over: (s) => s.phase === 'ende',
    auto: (s) => (s.until === null || s.phase === 'ende' ? null : { ms: Math.max(0, s.until - now()), a: { t: 'zeit' } }),
    situation: (s) => [s.game, s.phase, s.n],
    // Niemand spielt für andere mit: Wer weg ist, verschläft seinen Zug und enthält sich.
    bot: (v) => pass(v),
    safe: (v) => pass(v),
    think: (s) => Math.max(700, s.at + (WAIT[s.phase] || 10) * 1000 - now()),
    valid: (v) => typeof v.x === 'string' && Array.isArray(v.p) && (v.me === null || !!v.p[v.me]) && typeof v.phase === 'string',
  };
}

export function pass(v) {
  if (v.phase === 'rolle') return { t: 'rolle' };
  if (v.phase === 'tag' || v.phase === 'stich') return { t: 'wahl', z: -1 };
  if (v.phase === 'schuss') return { t: 'schuss', z: -1 };
  return nightMove(-1, -1, false, true);
}

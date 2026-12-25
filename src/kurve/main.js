// Einstieg von Achtung die Kurve: verbindet Spielstand, Verbindung und Bildschirm mit der App.
import { Clock, TPS, normalizeCfg } from './rules.js';
import { Session } from './session.js';
import { Link } from './link.js';
import { View } from './view.js';
import { settings } from './settings.js';
import { Probe, probeRoster } from './probe.js';

const DIRECT_MS = 30, ROOM_MS = 80, IDLE_MS = 400;

let game = null;

function fonts() {
  if (document.getElementById('kv-font')) return;
  const l = document.createElement('link');
  l.id = 'kv-font'; l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?family=Sarabun:wght@400;600;700&display=swap';
  document.head.appendChild(l);
}

function mount(container, ctx) {
  unmount();
  fonts();
  const { room } = ctx;
  const solo = !!ctx.solo;
  const roster = solo ? probeRoster(ctx.roster) : ctx.roster;
  const cfg = normalizeCfg(ctx.cfg);
  const me = roster.findIndex((p) => p.id === room.deviceId);
  const n = roster.length;
  // Spielleiter ist, wer die Partie gestartet hat. Nur wenn sein Handy weg ist, übernimmt, wer jetzt den Raum leitet.
  const seatOf = (id) => roster.findIndex((p) => p.id === id);
  const starter = seatOf(ctx.host);
  const hostSeat = () => {
    if (starter >= 0 && (starter === me || room.isOnline(ctx.host))) return starter;
    const a = seatOf(room.adminId);
    return a >= 0 ? a : roster.findIndex((p) => room.isOnline(p.id));
  };
  const isHost = () => me >= 0 && hostSeat() === me;
  const clock = new Clock();
  let view = null, link = null, raf = 0, sentDirect = 0, sentRoom = 0, dirty = true;
  const session = new Session({ gameId: ctx.gameId, n, me, cfg, isHost, hostSeat, store: ctx.save ? { save: ctx.save, load: ctx.load } : null, onChange: () => { dirty = true; } });
  const onPacket = (seat, m) => session.receive(seat, m);
  link = solo ? new Probe({ n, me, gameId: ctx.gameId, cfg, onPacket }) : new Link({
    room, roster, me, gameId: ctx.gameId, hub: hostSeat, direct: cfg.direct, onPacket,
    onChange: () => { dirty = true; },
  });
  view = new View(container, {
    session, roster, isHost,
    on: {
      next: () => { if (['run', 'count'].includes(session.phase)) session.pause(); else session.next(); dirty = true; send(true); },
      home: () => ctx.toLobby(),
      leave: () => ctx.leave(),
      hostName: () => (roster[hostSeat()] || roster[0]).name,
      status: () => {
        if (solo) return 'Testfassung: simulierte Mitspieler';
        // Der Spielleiter ist mit allen verbunden, die anderen nur mit ihm.
        const others = roster.filter((_, i) => link.pair(i) && session.here(i)).length;
        if (!others || me < 0) return '';
        const d = link.count();
        if (d < others && link.trying()) return 'Direkte Verbindung wird aufgebaut …';
        return d >= others ? 'Direkt verbunden' : d ? `Direkt verbunden mit ${d} von ${others}, Rest über Vermittler` : 'Verbunden über Vermittler';
      },
    },
  });

  function send(force = false) {
    if (me < 0) return;
    const now = performance.now();
    const run = session.phase === 'run';
    if (document.hidden && run) return; // Wer die App verlässt, scheidet nach kurzer Zeit aus.
    const urgent = force || session.urgent;
    if (urgent || now - sentDirect >= (run ? DIRECT_MS : IDLE_MS)) {
      sentDirect = now;
      session.urgent = false;
      const to = roster.map((_, i) => i).filter((i) => link.pair(i));
      for (const i of to) if (link.isDirect(i)) link.send(i, session.pack([i]));
      if (urgent) sentRoom = Math.min(sentRoom, now - (run ? ROOM_MS : IDLE_MS));
    }
    if (now - sentRoom >= (run ? ROOM_MS : IDLE_MS)) {
      const rest = roster.map((_, i) => i).filter((i) => link.pair(i) && !link.isDirect(i) && room.isOnline(roster[i].id));
      if (rest.length) { sentRoom = now; link.sendRoom(session.pack(rest)); }
    }
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const k = clock.steps(now);
    session.owed = (clock.owed * TPS) / 1000;
    for (let i = 0; i < k; i++) { session.tick(); if (solo) link.tick(); }
    if (k) send();
    if (dirty) { dirty = false; view.refresh(); }
    view.draw(now);
  }

  // Läuft auch, wenn der Bildschirm nicht gezeichnet wird.
  const timer = setInterval(() => { session.host(Date.now()); send(); view.refresh(); }, 250);
  const onHide = () => {
    if (document.hidden) { if (session.ref) { session.pause(); send(true); } } else clock.reset();
  };
  document.addEventListener('visibilitychange', onHide);
  raf = requestAnimationFrame(frame);

  game = {
    session, link, view,
    close() {
      cancelAnimationFrame(raf);
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onHide);
      link.close();
      view.close();
    },
  };
}

function unmount() { if (game) { game.close(); game = null; } }

export default { mount, unmount, settings, get current() { return game; } };

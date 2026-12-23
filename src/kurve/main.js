// Einstieg von Achtung die Kurve: verbindet Spielstand, Verbindung und Bildschirm mit der App.
import { TPS, normalizeCfg } from './rules.js';
import { Session } from './session.js';
import { Link } from './link.js';
import { View } from './view.js';
import { settings } from './settings.js';
import { Probe, probeRoster } from './probe.js';

const STEP = 1000 / TPS;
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
  // Spielleiter ist, wer gerade den Raum leitet und mitspielt.
  const isHost = () => me >= 0 && !!room.isAdmin;
  let view = null, link = null, raf = 0, last = 0, acc = 0, sentDirect = 0, sentRoom = 0, dirty = true;
  const session = new Session({ gameId: ctx.gameId, n, me, cfg, isHost, hostSeat: () => roster.findIndex((p) => p.id === room.adminId), onChange: () => { dirty = true; } });
  const onPacket = (seat, m) => session.receive(seat, m);
  link = solo ? new Probe({ n, me, gameId: ctx.gameId, cfg, onPacket }) : new Link({
    room, roster, me, gameId: ctx.gameId, direct: cfg.direct, onPacket,
    onChange: () => { dirty = true; },
  });
  view = new View(container, {
    session, roster, isHost,
    on: {
      next: () => { if (['run', 'count'].includes(session.phase)) session.pause(); else session.next(); dirty = true; send(true); },
      home: () => ctx.toLobby(),
      leave: () => ctx.leave(),
      hostName: () => { const h = (room.lobby || []).find((p) => p.id === room.adminId) || roster[0]; return h && h.name; },
      status: () => {
        if (solo) return 'Testfassung: simulierte Mitspieler';
        const others = roster.filter((_, i) => i !== me && session.here(i)).length;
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
      for (let i = 0; i < n; i++) if (i !== me && link.isDirect(i)) link.send(i, session.pack([i]));
      if (urgent) sentRoom = Math.min(sentRoom, now - (run ? ROOM_MS : IDLE_MS));
    }
    if (now - sentRoom >= (run ? ROOM_MS : IDLE_MS)) {
      const rest = roster.map((_, i) => i).filter((i) => i !== me && !link.isDirect(i) && room.isOnline(roster[i].id));
      if (rest.length) { sentRoom = now; link.sendRoom(session.pack(rest)); }
    }
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(250, Math.max(0, now - (last || now)));
    last = now;
    acc += dt;
    let k = 0;
    while (acc >= STEP) { acc -= STEP; session.tick(); if (solo) link.tick(); k++; }
    if (k) send();
    if (dirty) { dirty = false; view.refresh(); }
    view.draw(now);
  }

  // Läuft auch, wenn der Bildschirm nicht gezeichnet wird.
  const timer = setInterval(() => { session.host(Date.now()); send(); view.refresh(); }, 250);
  const onHide = () => {
    if (document.hidden) { if (session.ref) { session.pause(); send(true); } } else { last = 0; wake(); }
  };
  document.addEventListener('visibilitychange', onHide);
  let lock = null;
  async function wake() { try { if (navigator.wakeLock && !document.hidden) lock = await navigator.wakeLock.request('screen'); } catch { /* nicht unterstützt */ } }
  wake();
  raf = requestAnimationFrame(frame);

  game = {
    session, link, view,
    close() {
      cancelAnimationFrame(raf);
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onHide);
      link.close();
      view.close();
      try { if (lock) lock.release(); } catch { /* egal */ }
    },
  };
}

function unmount() { if (game) { game.close(); game = null; } }

export default { mount, unmount, settings, get current() { return game; } };

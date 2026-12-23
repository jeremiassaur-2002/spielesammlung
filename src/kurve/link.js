// Verbindung zwischen den Handys: direkt (WebRTC-Datenkanal), sonst über den Raum (verschlüsselt, öffentliche Broker).
// Der Verbindungsaufbau läuft über room.sendTo, also nur für das jeweilige Gerät lesbar.
// Verbunden wird sternförmig: jeder nur mit dem Spielleiter (hub). Mitspieler untereinander sehen ihre Adressen nicht.
export const STUN = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
const RETRY_MS = 6000, ANSWERED_MS = 12000, TRIES = 5, LATER_MS = 25000, GATHER_MS = 1200;
const MAX_MSG = 60000, MAX_SDP = 20000, OFFER_GAP_MS = 2000;

export class Link {
  // roster: [{ id }], me: eigener Platz (-1 = Zuschauer), onPacket(platz, paket)
  constructor({ room, roster, me, gameId, hub, direct = true, onPacket, onChange = () => {}, RTC = globalThis.RTCPeerConnection }) {
    Object.assign(this, { room, roster, me, gameId, hub, onPacket, onChange, RTC });
    this.direct = direct && !!RTC && me >= 0;
    this.peers = roster.map(() => ({ pc: null, ch: null, sid: null, tries: 0, at: 0, open: false }));
    this.closed = false;
    this.born = Date.now();
    this.off = room.on('game', (m) => this.onRoom(m));
    if (this.direct) { this.timer = setInterval(() => this.keep(), 500); this.keep(); }
  }

  // Darf zwischen mir und Platz i eine direkte Verbindung bestehen?
  pair(i) { const h = this.hub(); return i !== this.me && (h === this.me || h === i); }
  seatOf(id) { return this.roster.findIndex((p) => p.id === id); }
  isDirect(i) { return this.peers[i].open; }
  // In den ersten Sekunden ist noch offen, ob es direkt klappt.
  trying() { return this.direct && Date.now() - this.born < 15000; }
  count() { return this.peers.filter((p) => p.open).length; }

  // Der kleinere Platz bietet an. Klappt es mehrmals nicht, läuft es über den Raum; später neuer Versuch.
  keep() {
    if (this.closed) return;
    const now = Date.now();
    this.peers.forEach((p, i) => {
      if (!this.pair(i)) { if (p.pc) this.drop(i); return; }
      if (this.me > i || p.open || !this.room.isOnline(this.roster[i].id)) return;
      // Antwort schon da: der Verbindung mehr Zeit lassen, statt mittendrin neu anzufangen.
      const answered = p.pc && p.pc.signalingState === 'stable' && p.pc.remoteDescription;
      if (now - p.at < (p.tries >= TRIES ? LATER_MS : answered ? ANSWERED_MS : RETRY_MS)) return;
      p.at = now;
      p.tries++;
      this.offer(i);
    });
  }

  signal(i, x) { this.room.sendTo(this.roster[i].id, { rtc: { g: this.gameId, ...x } }); }

  make(i, sid) {
    const p = this.peers[i];
    this.drop(i);
    const pc = new this.RTC({ iceServers: STUN });
    p.pc = pc;
    p.sid = sid;
    pc.onconnectionstatechange = () => { if (p.pc === pc && ['failed', 'closed'].includes(pc.connectionState)) this.drop(i); };
    return pc;
  }

  use(i, pc, ch) {
    const p = this.peers[i];
    p.ch = ch;
    ch.onopen = () => { if (p.pc === pc) { p.open = true; p.tries = 0; this.onChange(); } };
    ch.onclose = () => { if (p.pc === pc) this.drop(i); };
    ch.onmessage = (e) => { let m; if (typeof e.data !== 'string' || e.data.length > MAX_MSG) return; try { m = JSON.parse(e.data); } catch { return; } if (!this.closed) this.onPacket(i, m); };
  }

  drop(i) {
    const p = this.peers[i], was = p.open, pc = p.pc, ch = p.ch;
    p.pc = p.ch = p.sid = null;
    p.open = false;
    if (ch) ch.onmessage = null;
    if (pc) { try { pc.close(); } catch { /* egal */ } }
    if (was) { p.at = Date.now() - RETRY_MS + 1000; this.onChange(); }
  }

  // Angebot und Antwort gehen je als eine Nachricht mit allen Adressen raus, das übersteht verlorene Nachrichten besser.
  gathered(pc) {
    if (pc.iceGatheringState === 'complete') return Promise.resolve();
    return new Promise((done) => {
      const t = setTimeout(done, GATHER_MS);
      pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); done(); } });
    });
  }

  async offer(i) {
    try {
      const sid = Math.random().toString(36).slice(2, 10);
      const pc = this.make(i, sid);
      this.use(i, pc, pc.createDataChannel('kurve', { ordered: false, maxRetransmits: 0 }));
      await pc.setLocalDescription(await pc.createOffer());
      await this.gathered(pc);
      if (this.peers[i].pc === pc) this.signal(i, { sid, sdp: pc.localDescription });
    } catch (e) { console.warn('Kurve: direkte Verbindung', e); }
  }

  async onSignal(i, x) {
    const d = x && x.sdp;
    if (!this.direct || !d || x.g !== this.gameId || typeof x.sid !== 'string' || x.sid.length > 20) return;
    if ((d.type !== 'offer' && d.type !== 'answer') || typeof d.sdp !== 'string' || d.sdp.length > MAX_SDP) return;
    const sdp = { type: d.type, sdp: d.sdp };
    try {
      const p = this.peers[i];
      if (sdp.type === 'answer') {
        if (p.sid === x.sid && p.pc && p.pc.signalingState === 'have-local-offer') await p.pc.setRemoteDescription(sdp);
        return;
      }
      if (!this.pair(i) || i > this.me || p.sid === x.sid) return; // nur der kleinere Platz bietet an
      if (Date.now() - p.at < OFFER_GAP_MS) return; // Flut von Angeboten bremsen
      p.at = Date.now();
      const pc = this.make(i, x.sid);
      pc.ondatachannel = (e) => { if (!this.peers[i].ch) this.use(i, pc, e.channel); else e.channel.close(); };
      await pc.setRemoteDescription(sdp);
      await pc.setLocalDescription(await pc.createAnswer());
      await this.gathered(pc);
      if (this.peers[i].pc === pc) this.signal(i, { sid: x.sid, sdp: pc.localDescription });
    } catch (e) { console.warn('Kurve: direkte Verbindung', e); }
  }

  onRoom({ from, data, priv }) {
    if (this.closed || !data) return;
    const i = this.seatOf(from);
    if (i < 0 || i === this.me) return;
    if (data.rtc) { if (priv) this.onSignal(i, data.rtc); return; }
    if (data.kv && !priv) this.onPacket(i, data.kv);
  }

  send(i, m) {
    const p = this.peers[i];
    if (!p.open || p.ch.readyState !== 'open') return false;
    if (p.ch.bufferedAmount > 60000) return true; // Stau: lieber auslassen, das nächste Paket holt es nach
    try { p.ch.send(JSON.stringify(m)); return true; } catch { return false; }
  }

  sendRoom(m) { this.room.sendGame({ kv: m }); }

  close() {
    this.closed = true;
    clearInterval(this.timer);
    if (this.off) this.off();
    this.peers.forEach((_, i) => this.drop(i));
  }
}

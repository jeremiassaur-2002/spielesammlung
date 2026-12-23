// Meme-Runde in der App: verbindet Raum, Spielstand, Bilder und Oberfläche.
import { Runde, spielleiter } from './client.js';
import { Bilder, galerieDb, imgflipListe, teilSchalter, vorschlaege } from './bilder.js';
import { ansicht } from './view.js';
import { FREI } from './frei.js';
import { normalize } from './config.js';
import { setze } from './flicken.js';
import { starteProbe, PROBE_NAMEN } from './probe.js';
import { isSolo } from '../ui/mode.js';
import settings from './settings.js';

const TEILE = ['kopf', 'wand', 'boden', 'fuss', 'blatt'];
const VORSCHLAEGE = 4;
let laeuft = null;

function starte(el, ctx) {
  const { room, me, gameId } = ctx;
  const solo = !!ctx.solo || isSolo(globalThis);
  const cfg = normalize(ctx.cfg);
  let roster = ctx.roster.map((p) => ({ id: p.id, name: p.name, bot: !!p.bot }));
  if (solo) {
    cfg.bilder.imgflip = false; // die Testfassung kommt nicht ins Netz
    if (!cfg.bilder.eigene) cfg.bilder.frei = true;
    if (roster.length === 1) roster = [...roster, ...PROBE_NAMEN.map((name, i) => ({ id: 'probe-' + i, name, bot: true }))];
  }
  const bots = roster.filter((p) => p.bot).map((p) => p.id);
  const getHost = () => spielleiter(room, roster, ctx.host);
  const raum = {
    isOnline: (id) => bots.includes(id) || room.isOnline(id),
    sendGame: (o) => room.sendGame(o),
    sendTo: (id, o) => { if (!bots.includes(id)) room.sendTo(id, o); },
    on: (ev, f) => room.on(ev, f),
  };

  el.innerHTML = `<div class="haus"><div class="kopf"></div><div class="saal"><main class="wand"></main><section class="boden" aria-label="Sprüche"></section></div><p class="funk" hidden></p><div class="fuss"></div><div class="nurlesen" aria-live="polite"></div><div class="decke"></div></div>`;
  const haus = el.firstElementChild;
  const orte = { kopf: haus.querySelector('.kopf'), wand: haus.querySelector('.wand'), boden: haus.querySelector('.boden'), fuss: haus.querySelector('.fuss'), blatt: haus.querySelector('.decke') };
  const ansage = haus.querySelector('[aria-live]');
  const funk = haus.querySelector('.funk');

  const teilt = teilSchalter(String(room.code || gameId));
  const ui = { vorschlaege: null, galerie: null, karte: null, tippt: false, getippt: '', um: false, spruch: null, blatt: null, sicher: null, gross: null, laedt: false, loeschen: false, teilt: teilt.lesen() };
  const db = galerieDb('meme-galerie');
  const runde = new Runde({ room: raum, me, gameId, roster, cfg, getHost, speicher: { lesen: () => ctx.load(), schreiben: (x) => ctx.save(x) } });
  const bilder = new Bilder({
    room: raum, me, gameId, roster, db,
    waehlt: (id) => runde.stand?.phase === 'bild' && runde.stand.waehler === id,
    teilt: () => cfg.bilder.eigene && ui.teilt,
  });
  const stoppProbe = bots.length ? starteProbe({ runde, bots }) : null;

  let zu = false;
  let geplant = false;
  let flip = null;       // Imgflip-Liste, einmal je Partie
  let geholt = '';       // für welche Runde liegen Vorschläge da
  let phase = '';
  let geoeffnet = null;  // Knopf, der das Blatt geöffnet hat
  let gesagt = '';
  let abgegeben = '';    // Runde, in der beim Ablauf der Zeit schon von selbst gelegt wurde

  const sag = (t) => { if (t && !zu) ctx.toast(t); };
  const leitet = () => getHost() === me;
  const zeichne = () => { if (geplant || zu) return; geplant = true; queueMicrotask(() => { geplant = false; if (!zu) male(); }); };

  // ---------- Bilder ----------
  async function holeVorschlaege() {
    const s = runde.stand;
    const fuer = geholt;
    ui.vorschlaege = null;
    zeichne();
    const quellen = { eigen: [], frei: [], imgflip: [] };
    if (cfg.bilder.frei) quellen.frei = FREI.map((f) => ({ src: 'frei', id: f.id }));
    await Promise.all([
      cfg.bilder.eigene && Promise.all([bilder.eigene(), bilder.fremde()]).then(([a, b]) => { quellen.eigen = [...new Map([...b, ...a].map((x) => [x.id, x])).values()]; }).catch(() => {}),
      cfg.bilder.imgflip && (flip ||= imgflipListe()).then((l) => { quellen.imgflip = l; if (!l.length) flip = null; }),
    ]);
    if (zu || fuer !== geholt) return;
    ui.vorschlaege = vorschlaege(quellen, s.gespielt, VORSCHLAEGE, Math.random);
    zeichne();
  }

  function ladeBilder() {
    for (const img of haus.querySelectorAll('img[data-bild]')) {
      const b = img.dataset.bild;
      const box = img.closest('.passe');
      // Beim Neuzeichnen fällt die Klasse weg, deshalb jedes Mal nachsehen, ob das Bild schon da ist.
      const da = img._bild === b && img.hasAttribute('src') && img.complete && img.naturalWidth > 0;
      box?.classList.toggle('offen', !da);
      if (img._bild === b && (img.hasAttribute('src') || img._holt)) continue;
      img._bild = b;
      img._holt = true;
      img.referrerPolicy = 'no-referrer';
      img.onload = () => box?.classList.remove('offen');
      img.onerror = () => { box?.classList.add('offen'); img.removeAttribute('src'); }; // der nächste Durchgang versucht es noch einmal
      bilder.url(JSON.parse(b)).then((u) => { img._holt = false; if (img._bild === b) img.src = u; }, () => { img._holt = false; if (img._bild === b) img._bild = ''; });
    }
  }

  async function ladeGalerie() { ui.galerie = await bilder.eigene().catch(() => []); zeichne(); }

  async function hochladen(dateien) {
    ui.laedt = true;
    zeichne();
    sag(await bilder.ladeHoch([...dateien].slice(0, 20)));
    ui.laedt = false;
    await ladeGalerie();
  }

  // ---------- Anzeige ----------
  function male() {
    const s = runde.stand;
    const hand = runde.hand;
    const bereit = runde.handFrisch && !runde.wartet;
    if (s) {
      const jetzt = s.runde + s.phase;
      if (s.phase === 'bild' && s.waehler === me) {
        const fuer = s.runde + ':' + s.gespielt.length;
        if (geholt !== fuer) { geholt = fuer; holeVorschlaege(); }
      }
      if (s.bild?.src === 'eigen' && s.bild.von === me && s.phase === 'legen') bilder.teilen(s.bild).catch(() => {});
      if (jetzt !== phase) {
        // Schon gezeigte Bilder dürfen die anderen auch nach einem Neuladen dieses Handys noch holen.
        for (const k of s.gespielt) if (k.startsWith('eigen:')) bilder.freigeben(k.slice(6));
        if (s.phase !== 'legen') { ui.karte = null; ui.tippt = false; ui.getippt = ''; ui.um = false; }
        if (s.phase !== 'wahl') ui.spruch = null;
        if (ui.blatt === 'gross' && !ui.gross) ui.blatt = null;
        if (ui.blatt === 'galerie' && s.phase !== 'bild' && !ui.laedt) ui.loeschen = false;
        ui.sicher = null;
      }
      if (hand && ui.karte && !hand.karten.includes(ui.karte)) ui.karte = null;
    }
    const v = ansicht({ stand: s, hand, me, roster, cfg, leitet: leitet(), bereit, ui: { ...ui, getippt: ui.getippt.trim() } });
    haus.dataset.phase = v.phase;
    const warOffen = !!orte.blatt.firstElementChild;
    for (const t of TEILE) setze(orte[t], v[t]);
    const offen = !!v.blatt;
    for (const t of ['kopf', 'fuss']) orte[t].inert = offen;
    haus.querySelector('.saal').inert = offen;
    if (offen && !warOffen) orte.blatt.querySelector('[data-tu="zu"]')?.focus({ preventScroll: true });
    if (!offen && warOffen && geoeffnet) { haus.querySelector(`[data-tu="${geoeffnet}"]`)?.focus({ preventScroll: true }); geoeffnet = null; }
    const feld = haus.querySelector('#memeText');
    if (feld && !feld._da) { feld._da = true; feld.value = ui.getippt; if (ui.tippt) feld.focus(); zaehle(feld); }
    if (s) {
      const jetzt = s.runde + s.phase;
      if (jetzt !== phase) { phase = jetzt; orte.boden.scrollTop = 0; orte.wand.scrollTop = 0; haus.querySelector('.saal').scrollTop = 0; }
    }
    ladeBilder();
    tickt();
    const titel = haus.querySelector('.melde h2, .boden h3')?.textContent || '';
    const satz = s?.phase === 'lesen' && s.gezeigt.length ? s.gezeigt[s.gezeigt.length - 1].text : titel;
    if (satz !== gesagt) { gesagt = satz; ansage.textContent = satz; }
  }

  const zaehle = (feld) => { const z = haus.querySelector('[data-zeichen]'); if (z) z.textContent = feld.value.length > 80 ? `${feld.value.length} von 110` : ''; };

  function tickt() {
    const uhr = haus.querySelector('[data-uhr]');
    const s = runde.stand;
    const allein = runde.allein;
    funk.hidden = !s || s.phase === 'ende' || (runde.istLeiter ? !allein : Date.now() - (runde.lebt || runde.seit) < 7000);
    const satz = allein ? 'Keine Verbindung zu den anderen. Die Runde wartet.' : 'Keine Verbindung zum Spielleiter. Die Runde wartet.';
    if (!funk.hidden && funk.textContent !== satz) funk.textContent = satz;
    if (!uhr) return;
    const rest = runde.endet === null || s?.phase !== 'legen' ? null : Math.max(0, Math.ceil((runde.endet - Date.now()) / 1000));
    const text = rest === null ? '' : rest ? `Noch ${rest} s. ` : 'Zeit ist um. ';
    if (uhr.textContent !== text) uhr.textContent = text;
    uhr.classList.toggle('knapp', rest !== null && rest <= 10);
    // Wer schon etwas ausgesucht, aber nicht gelegt hat, verliert es beim Ablauf nicht.
    if (rest === 0 && !runde.hand?.mein && s.richter !== me && abgegeben !== s.runde && (ui.karte || ui.getippt.trim())) { abgegeben = s.runde; TU.legen(); }
  }

  // ---------- Knöpfe ----------
  const oeffne = (b, knopf) => { ui.blatt = b; ui.sicher = null; ui.loeschen = false; geoeffnet = knopf; zeichne(); };
  const schliesse = () => { ui.blatt = null; ui.gross = null; ui.sicher = null; ui.loeschen = false; zeichne(); };
  const nimm = async (b) => {
    if (!b) return;
    const r = await runde.tu({ t: 'bild', bild: b });
    if (r.ok) schliesse();
  };
  const TU = {
    zu: schliesse,
    stand: () => oeffne('stand', 'stand'),
    galerie: () => { oeffne('galerie', 'galerie'); ladeGalerie(); },
    gross: () => { ui.gross = null; oeffne('gross', 'gross'); },
    mischen: () => holeVorschlaege(),
    nimmbild: (t) => nimm(ui.vorschlaege?.[Number(t.dataset.nr)]),
    nimmeigenes: (t) => nimm(ui.galerie?.[Number(t.dataset.nr)]),
    zeigeigenes: (t) => { ui.gross = ui.galerie?.[Number(t.dataset.nr)]; if (ui.gross) oeffne('gross', 'galerie'); },
    teilen: () => { ui.teilt = !ui.teilt; teilt.setzen(ui.teilt); zeichne(); },
    loeschmodus: () => { ui.loeschen = !ui.loeschen; zeichne(); },
    loesche: async (t) => { const b = ui.galerie?.[Number(t.dataset.nr)]; if (b) { await bilder.loesche(b.id); await ladeGalerie(); } },
    karte: (t) => { ui.karte = ui.karte === t.dataset.karte ? null : t.dataset.karte; zeichne(); },
    tippen: () => { ui.tippt = true; ui.karte = null; zeichne(); },
    tippzu: () => { ui.tippt = false; ui.getippt = ''; zeichne(); },
    legen: async () => {
      const tippt = cfg.tippen === 'nur' || (ui.tippt && ui.getippt.trim());
      if (tippt ? !ui.getippt.trim() : !ui.karte) return;
      const r = await runde.tu(tippt ? { t: 'lege', text: ui.getippt } : { t: 'lege', card: ui.karte });
      if (r.ok) { ui.karte = null; ui.tippt = false; ui.getippt = ''; ui.um = false; zeichne(); }
    },
    um: () => { ui.um = true; if (cfg.tippen === 'nur') ui.getippt = runde.hand?.mein?.text || ''; zeichne(); },
    umzu: () => { ui.um = false; ui.karte = null; ui.tippt = false; ui.getippt = ''; zeichne(); },
    tausch: () => { ui.sicher = 'tausch'; zeichne(); },
    tauschja: async () => { ui.sicher = null; const r = await runde.tu({ t: 'tausch' }); if (r.ok) sag('Du hast sieben neue Karten.'); },
    anderes: () => runde.tu({ t: 'anderes' }),
    ohne: () => runde.tu({ t: 'ohne' }),
    zeig: () => runde.tu({ t: 'zeig' }),
    spruch: (t) => { ui.spruch = t.dataset.key; zeichne(); },
    entscheiden: () => { if (ui.spruch) return runde.tu({ t: runde.stand.richter === null ? 'stimme' : 'wahl', key: ui.spruch }); return null; },
    weiter: () => runde.tu({ t: 'weiter' }),
    lobby: () => ctx.toLobby(),
    abbruch: () => { ui.sicher = 'abbruch'; zeichne(); },
    abbruchja: () => ctx.toLobby(),
    verlassen: () => ctx.leave(), // die App fragt selbst nach
  };
  // Diese Wünsche gehen ans Handy des Spielleiters. Solange einer offen ist, zählt kein zweiter Tipp.
  const WUNSCH = new Set(['nimmbild', 'nimmeigenes', 'legen', 'tauschja', 'anderes', 'ohne', 'zeig', 'entscheiden', 'weiter']);
  haus.addEventListener('click', (e) => {
    const t = e.target.closest('[data-tu]');
    if (!t || t.disabled) return;
    const was = t.dataset.tu;
    if (!Object.hasOwn(TU, was) || (WUNSCH.has(was) && runde.wartet)) return;
    TU[was](t);
  });
  haus.addEventListener('input', (e) => { if (e.target.id === 'memeText') { ui.getippt = e.target.value; zaehle(e.target); zeichne(); } });
  haus.addEventListener('change', (e) => { if (e.target.matches('[data-datei]') && e.target.files.length) { hochladen(e.target.files); e.target.value = ''; } });
  haus.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && ui.blatt) { e.stopPropagation(); schliesse(); }
    if (e.key === 'Enter' && e.target.id === 'memeText' && !e.isComposing) { e.preventDefault(); if (ui.getippt.trim() && !runde.wartet) TU.legen(); }
  });

  runde.on('update', zeichne);
  runde.on('nein', sag);
  const abRaum = room.on('update', zeichne);
  const uhr = setInterval(tickt, 250);
  const nachladen = setInterval(ladeBilder, 4000); // was nicht ankam, noch einmal versuchen
  male();

  return () => {
    zu = true;
    clearInterval(uhr);
    clearInterval(nachladen);
    stoppProbe?.();
    if (typeof abRaum === 'function') abRaum();
    runde.close();
    bilder.close();
    el.innerHTML = '';
  };
}

export default {
  mount(container, ctx) { laeuft?.(); laeuft = starte(container, ctx); },
  unmount() { laeuft?.(); laeuft = null; },
  settings,
};

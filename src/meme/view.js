// Oberfläche der Meme-Runde als Text (HTML), ohne DOM. main.js setzt die Teile ein und lädt die Bilder nach.
// Alles, was von Menschen kommt (Namen, Sprüche, Bildnamen), geht durch esc().
import { FREI } from './frei.js';
import { spruch } from './sprueche.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const wenn = (b, h) => (b ? h : '');
const freiInfo = new Map(FREI.map((f) => [f.id, f]));

// „Anna, Cem und Dana“
export const reihe = (l) => (l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' und ' + l[l.length - 1]);

const knopf = (tu, text, { klasse = 'knopf', aus = false, attr = '' } = {}) => `<button type="button" class="${klasse}" data-tu="${tu}"${attr ? ' ' + attr : ''}${aus ? ' disabled' : ''}>${text}</button>`;
const leise = (tu, text, attr = '') => knopf(tu, text, { klasse: 'leise', attr });

// Das Bild selbst: Die Adresse setzt main.js als Eigenschaft, hier steht nur, welches es ist.
const bildchen = (b, alt = '') => `<img alt="${esc(alt)}" data-bild="${esc(JSON.stringify(b))}" decoding="async" draggable="false">`;
function bildName(b) {
  if (b?.src === 'frei') return freiInfo.get(b.id)?.titel || 'Bild';
  if (b?.src === 'imgflip') return b.name || 'Meme-Vorlage';
  return 'Meme aus der Runde';
}
const rahmen = (b, klasse = '') => `<div class="rahmen ${klasse}"><div class="passe">${b ? bildchen(b, bildName(b)) : '<span class="ohnebild">Dieses Bild ist verloren gegangen.</span>'}<span class="fehlt">Das Bild ist noch unterwegs.</span></div></div>`;
const FLIP = '<p class="herkunft">Meme-Vorlage von <a href="https://imgflip.com" target="_blank" rel="noopener noreferrer">imgflip.com</a></p>';
const flipLink = (...bilder) => wenn(bilder.some((b) => b?.src === 'imgflip'), FLIP);
const punkte = (n) => `<span class="klebe" aria-hidden="true">${'<i></i>'.repeat(Math.min(n, 10))}</span>`;
const lang = (t) => (t.length > 70 ? ' lang' : '');

export function ansicht({ stand: s, hand, me, roster, cfg, leitet, bereit, ui }) {
  const namen = new Map(roster.map((p) => [p.id, p.name]));
  const name = (id) => esc(namen.get(id) || 'Jemand');
  if (!s || !hand) {
    return {
      phase: 'warten', kopf: '', fuss: '', blatt: '',
      wand: `<div class="rahmen leer"><div class="passe"></div></div>${melde('Die Karten werden verteilt', s ? 'Gleich hast du deine Hand.' : 'Sobald der Spielleiter da ist, geht es los.')}`,
      boden: wenn(!s, `<div class="mitte">${leise('verlassen', 'Spiel verlassen')}</div>`),
    };
  }
  const C = {
    s, hand, me, cfg, leitet, bereit, ui, roster, name,
    ichRichter: s.richter === me, ichWaehle: s.waehler === me, abstimmung: s.richter === null,
    fehlen: roster.map((p) => p.id).filter((id) => id !== s.richter && !s.weg.includes(id)),
  };
  const teile = PHASEN[s.phase](C);
  return { phase: s.phase, kopf: kopf(C), wand: '', boden: '', fuss: '', ...teile, blatt: blatt(C) };
}

const melde = (titel, sub = '', klasse = '') => `<div class="melde ${klasse}"><h2>${titel}</h2>${sub ? `<p>${sub}</p>` : ''}</div>`;

function kopf({ s, me, cfg }) {
  const n = s.punkte[me] || 0;
  return `<span class="runde">Runde ${s.runde}</span>`
    + wenn(cfg.bilder.eigene, leise('galerie', 'Meine Memes'))
    + knopf('stand', `<span class="punkt" aria-hidden="true"></span>${n}<span class="nurlesen"> von ${cfg.ziel} Bildern.</span> Spielstand`, { klasse: 'zaehler' });
}

const schild = (text, { tu = '', an = false, attr = '', zusatz = '', klasse = '', aus = false } = {}) => (tu
  ? `<button type="button" class="schild${lang(text)} ${klasse}" data-tu="${tu}" aria-pressed="${an}" ${attr}${aus ? ' disabled' : ''}><span>${esc(text)}</span>${zusatz}</button>`
  : `<div class="schild${lang(text)} ${klasse}"><span>${esc(text)}</span>${zusatz}</div>`);

// ---------- Hand ----------
function karten({ hand, ui, bereit }, waehlbar) {
  return `<div class="karten">${hand.karten.map((k) => schild(spruch(k) || '', waehlbar ? { tu: 'karte', an: ui.karte === k && !ui.tippt, attr: `data-karte="${esc(k)}"`, aus: !bereit } : { klasse: 'ruht' })).join('')}</div>`;
}

const jokerText = (n) => (n > 100 ? '' : ` (${n} Joker)`);

function legeFeld(C) {
  const { hand, ui, cfg, s, me } = C;
  const nur = cfg.tippen === 'nur';
  const darf = hand.joker > 0;
  let h = '';
  if (nur || (ui.tippt && darf)) {
    h += `<div class="tippen"><label for="memeText">Selbst tippen${nur ? '' : jokerText(hand.joker)}</label>`
      + '<textarea id="memeText" class="schild" rows="3" maxlength="110" placeholder="Wenn …" enterkeyhint="done" autocomplete="off"></textarea>'
      + '<span class="zeichen" data-zeichen aria-hidden="true"></span></div>';
    if (!nur) h += `<div class="mitte">${leise('tippzu', 'Zurück zu den Karten')}</div>`;
    return h;
  }
  h += karten(C, true);
  const unten = [];
  if (cfg.tausch && (s.punkte[me] || 0) > 0 && !hand.mein) {
    unten.push(ui.sicher === 'tausch' ? knopf('tauschja', 'Ja, 1 Bild gegen 7 neue Karten', { klasse: 'leise warnt' }) : leise('tausch', 'Hand gegen 1 Bild tauschen'));
  }
  return h + wenn(unten.length, `<div class="mitte">${unten.join('')}</div>`);
}

// ---------- Phasen ----------
const PHASEN = {
  bild(C) {
    const { s, name, ui, cfg, ichWaehle, leitet, bereit, abstimmung } = C;
    if (ichWaehle) {
      const v = ui.vorschlaege;
      return {
        wand: melde('Such ein Bild aus', abstimmung ? 'Danach legen alle einen Spruch dazu.' : 'Die anderen legen dir dann ihre Sprüche dazu.')
          + (v?.length
            ? `<div class="auswahl">${v.map((b, i) => `<button type="button" class="rahmen klein" data-tu="nimmbild" data-nr="${i}" aria-label="${esc(bildName(b))} nehmen"${bereit ? '' : ' disabled'}><span class="passe">${bildchen(b)}<span class="fehlt">Unterwegs</span></span></button>`).join('')}</div>`
            : `<p class="hinweis">${v ? (cfg.bilder.eigene ? 'Hier hat noch niemand Memes hochgeladen. Nimm eins von deinem Handy.' : 'Gerade sind keine Bilder zu bekommen. Versuch es gleich noch einmal.') : 'Bilder werden geholt …'}</p>`)
          + flipLink(...(v || [])),
        fuss: knopf('mischen', 'Andere Bilder', { klasse: 'knopf hell', aus: !v }) + wenn(cfg.bilder.eigene, knopf('galerie', 'Eigenes Meme')),
      };
    }
    return {
      wand: `<div class="rahmen leer"><div class="passe"></div></div>${melde(`${name(s.waehler)} sucht ein Bild aus`)}`,
      boden: cfg.tippen === 'nur' ? '' : `<h3>Deine Karten</h3>${karten(C, false)}`,
      fuss: wenn(leitet, leise('ohne', `${name(s.waehler)} überspringen`)),
    };
  },

  legen(C) {
    const { s, hand, me, name, ui, leitet, ichRichter, ichWaehle, bereit, fehlen } = C;
    const offen = fehlen.filter((id) => !s.gelegt.includes(id));
    const andere = offen.filter((id) => id !== me).map(name);
    const ichFehle = offen.includes(me);
    const wer = ichFehle ? (andere.length ? `Du fehlst noch, dazu ${reihe(andere)}.` : 'Nur du fehlst noch.') : andere.length ? `Es fehlen noch ${reihe(andere)}.` : 'Alle haben gelegt.';
    const wand = `${gross(s.bild)}<div class="zeile"><span data-uhr></span><span>${s.gelegt.length} von ${fehlen.length} haben gelegt</span>${wenn(ichWaehle || leitet, leise('anderes', 'Anderes Bild'))}</div>${flipLink(s.bild)}`;
    const notaus = wenn(leitet && s.gelegt.length > 0 && offen.length > 0, `<div class="mitte">${leise('ohne', 'Ohne die Fehlenden weiter')}</div>`);
    if (ichRichter) {
      return { wand, boden: melde('Du bist Richter', `Die anderen legen dir ihre Sprüche. ${wer}`) + stapelchen(s.gelegt.length) + notaus };
    }
    if (hand.mein && !ui.um) {
      return {
        wand,
        boden: melde('Dein Spruch liegt', wer) + schild(hand.mein.text, { klasse: 'gelegt' }) + notaus,
        fuss: knopf('um', 'Noch umentscheiden', { klasse: 'knopf hell' }),
      };
    }
    const fertig = bereit && (C.cfg.tippen === 'nur' || (ui.tippt && hand.joker > 0) ? !!ui.getippt : hand.karten.includes(ui.karte));
    return {
      wand,
      boden: `<div class="frage"><h3>${hand.mein ? 'Was stattdessen?' : 'Was passt?'}</h3>${wenn(C.cfg.tippen !== 'nur' && hand.joker > 0 && !ui.tippt, leise('tippen', 'Selbst tippen' + jokerText(hand.joker)))}</div>${legeFeld(C)}<p class="hinweis">${wer}</p>${notaus}`,
      fuss: wenn(hand.mein, knopf('umzu', 'Dabei bleiben', { klasse: 'knopf hell' })) + knopf('legen', 'Spruch legen', { aus: !fertig }),
    };
  },

  lesen(C) {
    const { s, name, leitet, ichRichter, abstimmung, bereit, hand } = C;
    const n = s.gezeigt.length;
    const jetzt = s.gezeigt[n - 1];
    const ich = abstimmung ? leitet : ichRichter;
    return {
      wand: `${gross(s.bild)}${jetzt ? `<div class="schild vorn${lang(jetzt.text)}" data-neu="${esc(jetzt.key)}"><span>${esc(jetzt.text)}</span></div>` : ''}${flipLink(s.bild)}`,
      boden: melde(ich ? (n ? 'Lies vor' : 'Alle haben gelegt') : `${abstimmung ? 'Der Spielleiter' : name(s.richter)} liest vor`, n ? `Spruch ${n} von ${s.anzahl}` : ich ? 'Deck die Sprüche einzeln auf und lies sie laut vor.' : `${s.anzahl} Sprüche liegen verdeckt.`)
        + (n > 1 ? `<div class="karten">${s.gezeigt.slice(0, -1).reverse().map((x) => schild(x.text, { klasse: 'ruht', zusatz: meins(hand, x) })).join('')}</div>` : wenn(!n, stapelchen(s.anzahl))),
      fuss: (ich ? knopf('zeig', n === 0 ? 'Ersten Spruch aufdecken' : 'Nächsten Spruch aufdecken', { aus: !bereit }) : wenn(leitet, leise('ohne', `Ohne ${name(s.richter)} abstimmen`))),
    };
  },

  wahl(C) {
    const { s, me, name, ui, leitet, ichRichter, abstimmung, hand, bereit } = C;
    const kann = (x) => (abstimmung ? x.key !== hand.mein?.key : ichRichter);
    const gewaehlt = ui.spruch || hand.stimme;
    const schon = s.gestimmt.includes(me);
    const offen = roster0(C).filter((id) => !s.gestimmt.includes(id) && id !== me).map(name);
    const titel = abstimmung ? 'Welcher Spruch gewinnt?' : ichRichter ? 'Wähl den besten Spruch' : `${name(s.richter)} entscheidet`;
    const sub = abstimmung ? (schon ? (offen.length ? `Deine Stimme liegt. Es fehlen noch ${reihe(offen)}.` : 'Alle haben abgestimmt.') : 'Tipp einen an und gib deine Stimme ab.') : '';
    return {
      wand: `${gross(s.bild)}${flipLink(s.bild)}`,
      boden: melde(titel, sub) + `<div class="karten breit">${s.gezeigt.map((x) => (kann(x)
        ? schild(x.text, { tu: 'spruch', an: gewaehlt === x.key, attr: `data-key="${esc(x.key)}"`, aus: !bereit })
        : schild(x.text, { klasse: 'ruht', zusatz: meins(hand, x) }))).join('')}</div>`,
      fuss: wenn(leitet && !ichRichter, leise('ohne', abstimmung ? 'Jetzt auszählen' : `Ohne ${name(s.richter)} abstimmen`))
        + wenn(ichRichter || abstimmung, knopf('entscheiden', ichRichter ? 'Diesem Spruch das Bild geben' : schon ? 'Stimme ändern' : 'Stimme abgeben', { aus: !bereit || !ui.spruch || (abstimmung && ui.spruch === hand.stimme) })),
    };
  },

  ergebnis(C) {
    const { s, me, name, leitet, cfg, roster } = C;
    const e = s.ergebnis;
    const sieger = e.sieger;
    const titel = !sieger.length ? 'Niemand bekommt das Bild'
      : sieger.length === 1 ? (sieger[0] === me ? 'Du bekommst das Bild' : `${name(sieger[0])} bekommt das Bild`)
        : `${reihe(sieger.map(name))} bekommen das Bild`;
    const fertig = roster.some((p) => s.punkte[p.id] >= cfg.ziel);
    const dann = fertig ? 'Damit ist die Ausstellung voll.' : cfg.sieger === 'richter' && sieger.length === 1 ? (sieger[0] === me ? 'Du bist als Nächstes Richter.' : `${name(sieger[0])} ist als Nächstes Richter.`) : '';
    const vorn = e.spiele.filter((x) => e.keys.includes(x.key));
    const rest = e.spiele.filter((x) => !e.keys.includes(x.key));
    const wer = (x) => `<em>${x.id ? (x.id === me ? 'dein Spruch' : name(x.id)) : 'unbekannt'}${x.stimmen ? `, ${x.stimmen} ${x.stimmen === 1 ? 'Stimme' : 'Stimmen'}` : ''}</em>`;
    return {
      wand: `${gross(s.bild, 'verkauft')}${vorn.map((x) => `<div class="schild vorn${lang(x.text)}"><span>${esc(x.text)}</span>${wer(x)}</div>`).join('')}${flipLink(s.bild)}`,
      boden: melde(titel, dann) + wenn(rest.length, `<div class="karten breit">${rest.map((x) => schild(x.text, { klasse: 'ruht', zusatz: wer(x) })).join('')}</div>`),
      fuss: leitet ? knopf('weiter', fertig ? 'Zur Siegerehrung' : 'Weiter') : '<p class="hinweis">Weiter geht es, wenn der Spielleiter drückt.</p>',
    };
  },

  ende(C) {
    const { s, me, name, leitet, roster } = C;
    const w = s.sieger || [];
    const n = s.punkte[w[0]] || 0;
    const titel = w.length === 1 ? (w[0] === me ? 'Du gewinnst die Ausstellung' : `${name(w[0])} gewinnt die Ausstellung`) : `${reihe(w.map(name))} gewinnen zusammen`;
    const reihenfolge = [...roster].sort((a, b) => s.punkte[b.id] - s.punkte[a.id]);
    const werke = (id) => (s.tafel?.[id] || []).map((x) => `<figure>${rahmen(x.bild, 'klein')}<figcaption class="schild${lang(x.text)}"><span>${esc(x.text)}</span></figcaption></figure>`).join('');
    const alle = Object.values(s.tafel || {}).flat().map((x) => x.bild);
    return {
      wand: melde(titel, `${n} ${n === 1 ? 'Bild' : 'Bilder'} in ${s.runde} Runden`, 'gross') + w.map((id) => `<div class="werke">${werke(id)}</div>`).join('') + flipLink(...alle),
      boden: reihenfolge.filter((p) => !w.includes(p.id)).map((p) => `<section class="nische"><h3>${p.id === me ? 'Du' : name(p.id)}: ${s.punkte[p.id]} ${s.punkte[p.id] === 1 ? 'Bild' : 'Bilder'}</h3>${wenn(s.punkte[p.id], `<div class="werke">${werke(p.id)}</div>`)}</section>`).join(''),
      fuss: leitet ? knopf('lobby', 'Zurück in den Warteraum') : '<p class="hinweis">Der Spielleiter bringt euch zurück in den Warteraum.</p>',
    };
  },
};

const roster0 = ({ roster, s }) => roster.map((p) => p.id).filter((id) => !s.weg.includes(id));
const meins = (hand, x) => wenn(hand.mein?.key === x.key, '<em>dein Spruch</em>');
const gross = (b, klasse = '') => `<div class="haengt"><button type="button" class="vergroessern" data-tu="gross" aria-label="Bild groß zeigen">${rahmen(b, klasse)}</button></div>`;
const stapelchen = (n) => `<div class="verdeckt" aria-hidden="true">${'<i></i>'.repeat(Math.min(n, 14))}</div>`;

// ---------- Blätter (liegen über dem Spiel) ----------
function blatt(C) {
  const { ui } = C;
  if (!ui.blatt || !BLAETTER[ui.blatt]) return '';
  const { titel, inhalt, klasse = '' } = BLAETTER[ui.blatt](C);
  return `<div class="blatt ${klasse}" role="dialog" aria-modal="true" aria-label="${titel}"><div class="blattkopf"><h2>${titel}</h2>${knopf('zu', 'Schließen', { klasse: 'leise' })}</div><div class="blattinhalt">${inhalt}</div></div>`;
}

const BLAETTER = {
  stand({ s, me, name, roster, cfg, leitet, ui }) {
    const sortiert = [...roster].sort((a, b) => s.punkte[b.id] - s.punkte[a.id]);
    const zeile = (p) => {
      const was = [s.weg.includes(p.id) ? 'nicht verbunden' : '', p.id === s.richter ? 'Richter' : ''].filter(Boolean).join(', ');
      return `<li${p.id === me ? ' class="ich"' : ''}><span class="wer">${name(p.id)}${p.id === me ? ' (du)' : ''}${was ? `<small>${was}</small>` : ''}</span>${punkte(s.punkte[p.id])}<b>${s.punkte[p.id]}</b></li>`;
    };
    const frage = (tu, text, ja) => (ui.sicher === tu ? knopf(tu + 'ja', ja, { klasse: 'knopf warnt' }) : knopf(tu, text, { klasse: 'knopf hell' }));
    return {
      titel: 'Spielstand',
      inhalt: `<p>Wer zuerst ${cfg.ziel} Bilder hat, gewinnt.</p><ol class="stand">${sortiert.map(zeile).join('')}</ol>`
        + `<div class="blattfuss">${wenn(leitet, frage('abbruch', 'Alle in den Warteraum', 'Ja, Spiel für alle beenden'))}${knopf('verlassen', 'Spiel verlassen', { klasse: 'knopf hell' })}</div>`,
    };
  },
  galerie({ s, ui, ichWaehle, bereit }) {
    const g = ui.galerie;
    const nehmen = s.phase === 'bild' && ichWaehle && !ui.loeschen;
    return {
      titel: 'Meine Memes',
      inhalt: `<p>${nehmen ? 'Tipp ein Meme an, um es auszustellen.' : 'Der Aufnahmeort wird beim Hochladen entfernt. Ein Meme verlässt dein Handy erst, wenn es vorgeschlagen oder gezeigt wird.'}</p>`
        + `<button type="button" class="schalter" role="switch" data-tu="teilen" aria-checked="${!!ui.teilt}"><span>Meine Memes auch den anderen vorschlagen</span><i aria-hidden="true"></i></button>`
        + `<label class="knopf hochladen${ui.laedt ? ' laedt' : ''}">${ui.laedt ? 'Wird vorbereitet …' : 'Vom Handy hochladen'}<input type="file" accept="image/*" multiple data-datei${ui.laedt ? ' disabled' : ''}></label>`
        + (g?.length
          ? `<div class="auswahl viele">${g.map((b, i) => `<button type="button" class="rahmen klein${ui.loeschen ? ' weg' : ''}" data-tu="${ui.loeschen ? 'loesche' : nehmen ? 'nimmeigenes' : 'zeigeigenes'}" data-nr="${i}" aria-label="Meme ${i + 1} ${ui.loeschen ? 'löschen' : nehmen ? 'nehmen' : 'groß zeigen'}"${nehmen && !bereit ? ' disabled' : ''}><span class="passe">${bildchen(b)}</span></button>`).join('')}</div><div class="mitte">${leise('loeschmodus', ui.loeschen ? 'Fertig mit Löschen' : 'Memes löschen')}</div>`
          : `<p class="hinweis">${g ? 'Noch leer. Lade Memes, Fotos oder Screenshots hoch.' : 'Wird geöffnet …'}</p>`),
    };
  },
  gross({ s, ui }) {
    const b = ui.gross || s.bild;
    const f = b?.src === 'frei' ? freiInfo.get(b.id) : null;
    return {
      klasse: 'ganz', titel: b ? esc(bildName(b)) : 'Bild',
      inhalt: `<div class="ganzbild">${b ? bildchen(b, bildName(b)) : ''}</div>${f ? `<p class="herkunft">${esc(f.urheber)}</p>` : ''}${flipLink(b)}`,
    };
  },
};

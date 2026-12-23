// Baut die Fassung ohne Server (Seite auf claude.ai, nur gegen Computer) in einen Ordner:
// alle Dateien der App, index.html mit Merker window.ZST_SOLO und Suchbeschreibung, ohne APK.
// Aufruf (nach node tools/stamp.mjs): node tools/solo.mjs /pfad/zum/ziel
import { mkdirSync, cpSync, readFileSync, writeFileSync, rmSync, readdirSync } from 'node:fs';

const out = process.argv[2];
if (!out) { console.error('Ziel-Ordner fehlt'); process.exit(1); }
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync('styles.css', out + '/styles.css');
for (const d of ['src', 'icons']) cpSync(d, out + '/' + d, { recursive: true });

const TITLE = process.argv[3] || 'Zauberstich';
const SEARCH = 'Spielesammlung für das Handy, hier als Fassung ohne Netz zum Ausprobieren. Auf dem Startbildschirm wählst du zwischen '
  + 'Wizard (Stiche ansagen, gegen Computer in sechs Stufen), Achtung die Kurve (Linien lenken wie bei Curve Fever), '
  + 'der Meme-Runde (Sprüche zu Bildern legen) und Uno. Die Mitspieler sind Computer oder simulierte Testspieler.';
let html = readFileSync('index.html', 'utf8');
const swap = (from, to) => { if (!html.includes(from)) throw new Error('nicht gefunden: ' + from); html = html.replace(from, to); };
swap('<title>Zauberstich</title>', `<title>${TITLE}</title>\n<meta name="claude:search" content="${SEARCH}">`);
swap('<script type="module"', '<script>window.ZST_SOLO = true;</script>\n<script type="module"');
// Beschreibungen für Entwickler braucht die Seite nicht.
for (const f of readdirSync(out + '/src', { recursive: true })) if (String(f).endsWith('.md')) rmSync(out + '/src/' + f);
// Die Sicherheitsregel gilt für die eigene Adresse; claude.ai setzt seine eigene.
html = html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>\n/, '');
// Ohne Installation als Web-App (dort gibt es kein Manifest).
swap('<link rel="manifest" href="manifest.webmanifest">\n', '');
// Dateien zum Herunterladen erlaubt die Seite dort nicht: kein APK-Link.
swap('<a class="linkbtn" id="apkLink" href="zauberstich.apk" download hidden>Android-App laden</a>', '');
// Ohne Server braucht es keine MQTT-Bibliothek.
swap('<script src="vendor/mqtt.min.js"></script>\n', '');
writeFileSync(out + '/index.html', html);
console.log('Fassung ohne Server in ' + out);

// Versionsstempel: Import-Map + ?v= in index.html, damit nach einem Update alle Module frisch geladen werden.
// Aufruf vor jeder Auslieferung: node tools/stamp.mjs
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { nameOf } from '../src/names.js';

const START = '<!--stamp-->';
const END = '<!--/stamp-->';

export function stampHtml(html, files, v) {
  const imports = {};
  for (const f of [...files].sort()) imports['./' + f] = './' + f + '?v=' + v;
  const map = JSON.stringify({ imports }, null, 1);
  const block = `${START}<script type="importmap">${map}</script>${END}`;
  let out = html.replace(new RegExp(`${START}[\\s\\S]*?${END}\\n?`), '');
  const i = out.indexOf('<script');
  out = out.slice(0, i) + block + '\n' + out.slice(i);
  // Die Sicherheitsregel der Seite (CSP) erlaubt als eingebettetes Script nur genau diese Import-Map.
  out = out.replace(/'sha256-[^']*'/, `'sha256-${createHash('sha256').update(map).digest('base64')}'`);
  out = out.replace(/styles\.css\?v=[\w-]+/g, 'styles.css?v=' + v);
  out = out.replace(/src\/ui\/app\.js\?v=[\w-]+/g, 'src/ui/app.js?v=' + v);
  return out;
}

// Nach einem Merge streiten sich in index.html meist nur die Stempel. Solche Stellen löst der neue Stempel auf, alles andere nicht.
export function settle(html) {
  const bare = (t) => t.replace(/\?v=[\w-]+/g, '').replace(/'sha256-[^']*'/g, '').replace(/^\s*"\.\/src\/[^"]*": "[^"]*",?$\n?/gm, '');
  return html.replace(/^<{7} .*\n([\s\S]*?)^={7}\n([\s\S]*?)^>{7} .*\n/gm, (all, a, b) => {
    if (bare(a) !== bare(b)) throw new Error('Merge-Konflikt in index.html, der nicht nur den Stempel betrifft:\n' + all);
    return a;
  });
}

// files.txt für die Android-App: erste Zeile die Version, dann je Datei Prüfsumme und Pfad. Daraus baut sie ihre eigene Kopie
// und aktualisiert sie, sobald Netz da ist (AppFiles.java). Die Namensdatei wird auch ohne neuen Stempel geändert, deshalb
// steht bei ihr „frei“ statt einer Prüfsumme.
const FREE = ['src/namen.js'];
export function fileList(v, files) {
  return 'v ' + v + '\n' + [...files].sort((a, b) => (a.path < b.path ? -1 : 1)).map((f) => (FREE.includes(f.path) ? 'frei' : createHash('sha256').update(f.data).digest('hex')) + ' ' + f.path).join('\n') + '\n';
}

// Titel der Seite aus der Namensdatei (src/namen.js).
export function nameHtml(html, app) {
  const e = app.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  return html.replace(/<title>[^<]*<\/title>/, () => `<title>${e}</title>`).replace(/(name="apple-mobile-web-app-title" content=)"[^"]*"/, (_, k) => `${k}"${e}"`);
}

function listJs(dir, ext = '.js') {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...listJs(p, ext));
    else if (name.endsWith(ext)) out.push(p);
  }
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const files = listJs(join(root, 'src')).map((p) => relative(root, p).split('\\').join('/')).sort();
  const h = createHash('sha256');
  const css = listJs(join(root, 'src'), '.css').map((p) => relative(root, p).split('\\').join('/')).sort();
  for (const f of [...files, ...css, 'styles.css']) h.update(f + '\0' + readFileSync(join(root, f)));
  const v = h.digest('hex').slice(0, 10);
  const file = join(root, 'index.html');
  const app = nameOf('app');
  const manifest = join(root, 'manifest.webmanifest');
  const m = JSON.parse(readFileSync(manifest, 'utf8'));
  if (m.name !== app) writeFileSync(manifest, readFileSync(manifest, 'utf8').replace(/("(?:short_)?name": )"[^"]*"/g, (_, k) => k + JSON.stringify(app)));
  writeFileSync(file, stampHtml(nameHtml(settle(readFileSync(file, 'utf8')), app), files, v));
  const all = ['index.html', 'styles.css', 'manifest.webmanifest'];
  for (const d of ['src', 'vendor', 'icons', 'fonts']) if (existsSync(join(root, d))) all.push(...listJs(join(root, d), '').map((p) => relative(root, p).split('\\').join('/')));
  const bad = all.filter((p) => !/^[A-Za-z0-9_-][A-Za-z0-9._-]*(\/[A-Za-z0-9_-][A-Za-z0-9._-]*)*$/.test(p));
  if (bad.length) throw new Error('Dateinamen nur aus A-Z, 0-9, Punkt, Strich: ' + bad.join(', '));
  writeFileSync(join(root, 'files.txt'), fileList(v, all.filter((p) => !p.endsWith('.md')).map((path) => ({ path, data: readFileSync(join(root, path)) }))));
  console.log('Version', v, '–', files.length, 'Module');
}

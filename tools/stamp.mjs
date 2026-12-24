// Versionsstempel: Import-Map + ?v= in index.html, damit nach einem Update alle Module frisch geladen werden.
// Aufruf vor jeder Auslieferung: node tools/stamp.mjs
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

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

// files.txt für die Android-App: erste Zeile die Version, dann je Datei Prüfsumme und Pfad. Daraus baut sie ihre eigene Kopie
// und aktualisiert sie, sobald Netz da ist (AppFiles.java).
export function fileList(v, files) {
  return 'v ' + v + '\n' + [...files].sort((a, b) => (a.path < b.path ? -1 : 1)).map((f) => createHash('sha256').update(f.data).digest('hex') + ' ' + f.path).join('\n') + '\n';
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
  writeFileSync(file, stampHtml(readFileSync(file, 'utf8'), files, v));
  const all = ['index.html', 'styles.css', 'manifest.webmanifest'];
  for (const d of ['src', 'vendor', 'icons', 'fonts']) if (existsSync(join(root, d))) all.push(...listJs(join(root, d), '').map((p) => relative(root, p).split('\\').join('/')));
  const bad = all.filter((p) => !/^[A-Za-z0-9_-][A-Za-z0-9._-]*(\/[A-Za-z0-9_-][A-Za-z0-9._-]*)*$/.test(p));
  if (bad.length) throw new Error('Dateinamen nur aus A-Z, 0-9, Punkt, Strich: ' + bad.join(', '));
  writeFileSync(join(root, 'files.txt'), fileList(v, all.filter((p) => !p.endsWith('.md')).map((path) => ({ path, data: readFileSync(join(root, path)) }))));
  console.log('Version', v, '–', files.length, 'Module');
}

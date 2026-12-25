// Server der Android-App (LanServer.java) am Computer starten, für Tests und zum Ausprobieren ohne Handy.
// Aufruf: node tools/lan.mjs [Ordner] [Anschluss] und dann http://<Adresse dieses Computers>:<Anschluss>/ öffnen.
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const src = join(root, 'android/app/src/main/java/de/zauberstich/app');
export const hasJava = () => spawnSync('javac', ['-version']).status === 0;

let classes = null;
function build() {
  if (classes) return classes;
  classes = mkdtempSync(join(tmpdir(), 'lan-'));
  process.on('exit', () => rmSync(classes, { recursive: true, force: true }));
  const r = spawnSync('javac', ['--release', '8', '-encoding', 'UTF-8', '-Xlint:-options', '-d', classes, ...['LanHub', 'LanServer', 'AppFiles', 'LanAddress'].map((n) => join(src, n + '.java')), ...['LanProbe', 'FilesProbe'].map((n) => join(root, 'tools/lan', n + '.java'))], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr);
  return classes;
}

const esc = (s) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n');
const unesc = (s) => s.replace(/\\(n|\\)/g, (_, c) => (c === 'n' ? '\n' : '\\'));

// Ein Start der App im Kleinen (AppFiles.java): Zeilen, die FilesProbe ausgibt. Nicht synchron, damit der Test den Webserver spielen kann.
export const startFiles = (...args) => new Promise((resolve) => {
  const p = spawn('java', ['-Dstdout.encoding=UTF-8', '-Dfile.encoding=UTF-8', '-cp', build(), 'de.zauberstich.app.FilesProbe', ...args], { stdio: ['ignore', 'pipe', 'ignore'] });
  let out = '';
  p.stdout.on('data', (d) => { out += d; });
  p.on('close', () => resolve(out.trim().split('\n')));
});

// host: die Verbindung, die in der App die eigene Seite des Spielleiters hat.
export async function startLan({ dir = root, port = 0 } = {}) {
  const p = spawn('java', ['-cp', build(), 'de.zauberstich.app.LanProbe', dir, String(port)], { stdio: ['pipe', 'pipe', 'pipe'] });
  p.stderr.on('data', (d) => { const t = String(d).split('\n').filter((l) => l && !l.startsWith('Picked up')).join('\n'); if (t) console.error(t); });
  p.stdin.on('error', () => {}); // Nach dem Schließen darf der Spielleiter noch etwas schicken wollen.
  p.stdout.setEncoding('utf8');
  const host = { onText: () => {}, send: (t) => p.stdin.write(esc(t) + '\n'), join: () => p.stdin.write('!join\n') };
  let rest = '';
  const real = await new Promise((resolve, reject) => {
    p.on('exit', () => reject(new Error('Server beendet')));
    p.stdout.on('data', (d) => {
      rest += d;
      for (let i; (i = rest.indexOf('\n')) >= 0;) {
        const line = rest.slice(0, i);
        rest = rest.slice(i + 1);
        if (line[0] === '!') resolve(Number(line.slice(1))); else host.onText(unesc(line));
      }
    });
  });
  return { port: real, url: `http://127.0.0.1:${real}/`, host, stop: () => p.stdin.write('!stop\n'), close: () => new Promise((r) => { p.on('exit', r); p.kill(); }) };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const s = await startLan({ dir: process.argv[2] || root, port: Number(process.argv[3] || 8377) });
  console.log('Anschluss ' + s.port);
}

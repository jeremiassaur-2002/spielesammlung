// Eigene Kopie der Spielseite in der Android-App: aktualisiert sich bei Netz, nie halb, und übersteht jede Störung.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileList } from '../tools/stamp.mjs';
import { startFiles, hasJava } from '../tools/lan.mjs';

const site = (v, files) => ({ ...files, 'files.txt': fileList(v, Object.entries(files).map(([path, data]) => ({ path, data }))) });
const put = (dir, files) => { rmSync(dir, { recursive: true, force: true }); for (const [p, d] of Object.entries(files)) { mkdirSync(dirname(join(dir, p)), { recursive: true }); writeFileSync(join(dir, p), d); } };

test('AppFiles: Aktualisieren, Neustart, Störungen, Neuinstallation', { skip: hasJava() ? false : 'braucht javac', timeout: 60000 }, async (t) => {
  const tmp = mkdtempSync(join(tmpdir(), 'app-'));
  const www = join(tmp, 'www'); const data = join(tmp, 'data');
  const asked = []; let live = {};
  const web = http.createServer((q, r) => { const p = q.url.slice(1); asked.push(p); if (live[p] === undefined) r.writeHead(404); r.end(live[p] ?? ''); });
  await new Promise((r) => web.listen(0, '127.0.0.1', r));
  t.after(() => { web.close(); rmSync(tmp, { recursive: true, force: true }); });
  const base = `http://127.0.0.1:${web.address().port}/`;
  const run = (url, file = 'src/a.js') => startFiles(www, data, url, file);

  put(www, site('eins', { 'index.html': 'start', 'src/a.js': 'A1', 'src/b.js': 'B1' }));
  assert.deepEqual(await run(base), ['eins A1', 'Fehler files.txt: 404', 'eins A1'], 'Seite kennt noch keine Dateiliste');
  assert.deepEqual(await run('-', 'src/../files.txt'), ['eins -'], 'nur Dateien aus der Liste');

  live = site('zwei', { 'index.html': 'start', 'src/a.js': 'A2', 'src/b.js': 'B1', 'src/c.js': 'C' });
  asked.length = 0;
  assert.deepEqual(await run(base), ['eins A1', 'true', 'zwei A2']);
  assert.deepEqual(asked.sort(), ['files.txt', 'src/a.js', 'src/c.js'], 'lädt nur Geändertes');
  assert.deepEqual(await run(base), ['zwei A2', 'false', 'zwei A2'], 'bleibt nach dem Neustart');
  assert.deepEqual(await run('-', 'src/b.js'), ['zwei B1'], 'ohne Netz');

  live = { ...site('drei', { 'index.html': 'start', 'src/a.js': 'A3', 'src/b.js': 'B3' }), 'src/b.js': 'halb' };
  assert.deepEqual(await run(base), ['zwei A2', 'Fehler Prüfsumme passt nicht: src/b.js', 'zwei A2']);
  live = { 'files.txt': 'v boese\n' + '0'.repeat(64) + ' ../../raus.js\n' };
  assert.deepEqual(await run(base), ['zwei A2', 'Fehler Dateiliste unlesbar', 'zwei A2']);
  live = { 'files.txt': '<!doctype html>Anmeldung im Hotel-WLAN' };
  assert.deepEqual((await run(base))[2], 'zwei A2');
  // Jeremias ändert nur die Namensdatei, ohne neuen Stempel.
  const names = (n) => ({ ...site('fuenf', { 'index.html': 'start', 'src/namen.js': 'alt' }), 'src/namen.js': n });
  live = names('Durak');
  assert.deepEqual(await run(base, 'src/namen.js'), ['zwei -', 'true', 'fuenf Durak']);
  live = names('Der Dumme');
  assert.deepEqual(await run(base, 'src/namen.js'), ['fuenf Durak', 'true', 'fuenf Der Dumme']);
  assert.deepEqual(await run(base, 'src/namen.js'), ['fuenf Der Dumme', 'false', 'fuenf Der Dumme']);
  assert.equal(readdirSync(data).length, 3, 'Reste sind aufgeräumt: ' + readdirSync(data));

  put(www, site('vier', { 'index.html': 'start', 'src/a.js': 'A4' }));
  assert.deepEqual(await run('-'), ['vier A4'], 'neu installiert: die mitgelieferte Seite gilt');
});

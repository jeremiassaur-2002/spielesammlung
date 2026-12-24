import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stampHtml, fileList, settle } from '../tools/stamp.mjs';

const HTML = `<!DOCTYPE html><html><head>
<link rel="stylesheet" href="styles.css?v=1">
</head><body>
<script src="vendor/mqtt.min.js"></script>
<script type="module" src="src/ui/app.js?v=1"></script>
</body></html>`;

test('stampHtml: Import-Map mit einem Eintrag je Modul und neue ?v=-Werte', () => {
  const out = stampHtml(HTML, ['src/engine.js', 'src/ui/app.js'], 'abc123');
  const m = out.match(/<script type="importmap">([\s\S]*?)<\/script>/);
  assert.ok(m, 'Import-Map fehlt');
  const map = JSON.parse(m[1]);
  assert.deepEqual(map.imports, {
    './src/engine.js': './src/engine.js?v=abc123',
    './src/ui/app.js': './src/ui/app.js?v=abc123',
  });
  assert.match(out, /styles\.css\?v=abc123/);
  assert.match(out, /src\/ui\/app\.js\?v=abc123"/);
  assert.ok(out.indexOf('importmap') < out.indexOf('vendor/mqtt.min.js'), 'Import-Map muss vor dem ersten Script stehen');
});

test('stampHtml ist idempotent', () => {
  const once = stampHtml(HTML, ['src/engine.js'], 'v9');
  assert.equal(stampHtml(once, ['src/engine.js'], 'v9'), once);
  const again = stampHtml(once, ['src/engine.js', 'src/room.js'], 'w1');
  assert.equal((again.match(/importmap/g) || []).length, 1);
  assert.match(again, /"\.\/src\/room\.js": "\.\/src\/room\.js\?v=w1"/);
});

test('fileList: Version zuerst, dann Prüfsumme und Pfad, sortiert', () => {
  assert.equal(fileList('v1', [{ path: 'src/b.js', data: 'b' }, { path: 'index.html', data: 'a' }]),
    'v v1\nca978112ca1bbdcafac231b39a23dc4da786eff8147c4e72b9807785afee48bb index.html\n3e23e8160039594a33894f6564e1b1348bbd7a0088d42c4acb73eeaed59c009d src/b.js\n');
});

test('settle: löst nach einem Merge nur Stempel-Konflikte auf', () => {
  const hunk = (a, b) => `<p>vor</p>\n<<<<<<< HEAD\n${a}\n=======\n${b}\n>>>>>>> origin/zweig\n<p>nach</p>\n`;
  assert.equal(settle(hunk('<link href="styles.css?v=aaa">', '<link href="styles.css?v=bbb">')), '<p>vor</p>\n<link href="styles.css?v=aaa">\n<p>nach</p>\n');
  const map = settle(hunk('  "./src/a.js": "./src/a.js?v=1",\n  "./src/b.js": "./src/b.js?v=1",', '  "./src/a.js": "./src/a.js?v=2",'));
  assert.ok(!/[<>=]{7}/.test(map));
  assert.throws(() => settle(hunk('<button id="offBtn">', '<button id="neuBtn">')), /nicht nur den Stempel/);
});

test('index.html hat jeden Knopf, an den app.js sich beim Laden hängt', () => {
  const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
  const html = read('index.html');
  const ids = [...read('src/ui/app.js').matchAll(/^\$\('#([\w-]+)'\)\./gm)].map((m) => m[1]);
  assert.ok(ids.length > 10);
  assert.deepEqual(ids.filter((id) => !html.includes(`id="${id}"`)), []);
});

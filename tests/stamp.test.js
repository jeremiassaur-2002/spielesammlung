import test from 'node:test';
import assert from 'node:assert/strict';
import { stampHtml } from '../tools/stamp.mjs';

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

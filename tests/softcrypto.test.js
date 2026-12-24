// Beim Spielen ohne Internet rechnet ein Teil der Handys mit crypto.subtle (App des Spielleiters, https) und der Rest mit dem
// Ersatz in JavaScript (Seite über http). Beide müssen sich in jeder Richtung verstehen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { subtle as soft } from '../src/softcrypto.js';
import { useSubtle, roomKeys, seal, unseal, loadIdentity, sign, verify, pairKey, sha256Hex } from '../src/net.js';

const web = globalThis.crypto.subtle;
const as = async (s, fn) => { useSubtle(s); try { return await fn(); } finally { useSubtle(null); } };
const pairs = [['Browser', web, 'Ersatz', soft], ['Ersatz', soft, 'Browser', web]];

test('Raum-Code ergibt mit beiden dasselbe Thema, und jeder liest den anderen', async () => {
  for (const [, a, , b] of pairs) {
    const ka = await as(a, () => roomKeys('ABCDE', 1000));
    const kb = await as(b, () => roomKeys('abcde ', 1000));
    assert.equal(ka.topic, kb.topic);
    const box = await as(a, () => seal(ka.key, { x: 'Grüße', n: [1, 2] }));
    assert.deepEqual(await as(b, () => unseal(kb.key, box)), { x: 'Grüße', n: [1, 2] });
    const bad = box.slice(0, -6) + (box.at(-6) === 'A' ? 'B' : 'A') + box.slice(-5);
    assert.equal(await as(b, () => unseal(kb.key, bad)), null, 'verändert: unlesbar');
  }
});

test('Unterschriften gelten beim jeweils anderen, gefälschte nicht', async () => {
  for (const [an, a, bn, b] of pairs) {
    const me = await as(a, () => loadIdentity(null));
    const other = await as(a, () => loadIdentity(null));
    for (let i = 0; i < 12; i++) {
      const s = await as(a, () => sign(me, 'zug ' + i));
      assert.equal(await as(b, () => verify(me.pub, 'zug ' + i, s)), true, `${an} an ${bn}`);
      assert.equal(await as(b, () => verify(me.pub, 'zug x', s)), false, 'anderer Text');
      assert.equal(await as(b, () => verify(other.pub, 'zug ' + i, s)), false, 'anderer Absender');
    }
    assert.equal(await as(b, () => verify(me.pub, 'x', 'AAAA')), false);
  }
});

test('Post an ein Gerät: gemeinsamer Schlüssel ist auf beiden Seiten gleich, ein Dritter kommt nicht dran', async () => {
  const host = await as(web, () => loadIdentity(null));
  const guest = await as(soft, () => loadIdentity(null));
  const third = await as(soft, () => loadIdentity(null));
  const kh = await as(web, () => pairKey(host.priv, guest.pub));
  const box = await as(web, () => seal(kh, { hand: ['Z1', 'b7'] }));
  const kg = await as(soft, () => pairKey(guest.priv, host.pub));
  assert.deepEqual(await as(soft, () => unseal(kg, box)), { hand: ['Z1', 'b7'] });
  const kt = await as(soft, () => pairKey(third.priv, host.pub));
  assert.equal(await as(soft, () => unseal(kt, box)), null);
});

test('Gespeicherte Schlüssel lassen sich mit beiden wieder laden', async () => {
  for (const [, a, , b] of pairs) {
    const me = await as(a, () => loadIdentity(null));
    const saved = JSON.parse(JSON.stringify({ pub: me.pub, jwk: me.jwk, sigJwk: me.sigJwk }));
    const again = await as(b, () => loadIdentity(saved));
    assert.equal(again.pub, me.pub);
    const s = await as(b, () => sign(again, 'da bin ich'));
    assert.equal(await as(a, () => verify(me.pub, 'da bin ich', s)), true);
  }
});

test('Fremde Schlüssel, die nicht auf der Kurve liegen, werden abgelehnt', async () => {
  const bad = new Uint8Array(65).fill(7); bad[0] = 4;
  await assert.rejects(soft.importKey('raw', bad, { name: 'ECDH' }));
  await assert.rejects(soft.importKey('raw', bad.slice(0, 33), { name: 'ECDSA' }));
});

test('Prüfsumme für Dateien und Bilder ist gleich', async () => {
  const data = new Uint8Array([1, 2, 3]);
  assert.equal(await as(web, () => sha256Hex(data)), await as(soft, () => sha256Hex(data)));
});

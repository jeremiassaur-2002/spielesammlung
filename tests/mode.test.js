import test from 'node:test';
import assert from 'node:assert/strict';
import { isSolo, showApkLink } from '../src/ui/mode.js';

const UA = {
  androidChrome: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36',
  androidApp: 'Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36 ZauberstichApp/1',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  ipad: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
  desktop: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
};

test('Fassung ohne Server erkennt man am Merker der Seite', () => {
  assert.equal(isSolo({ ZST_SOLO: true }), true);
  assert.equal(isSolo({}), false);
  assert.equal(isSolo(undefined), false);
});

test('Link zur Android-App: auf Android und am Computer, nicht im iPhone/iPad, nicht in der App selbst, nicht ohne Server', () => {
  assert.equal(showApkLink({ solo: false, ua: UA.androidChrome, platform: 'Linux armv8l', touch: 5 }), true);
  assert.equal(showApkLink({ solo: false, ua: UA.desktop, platform: 'Win32', touch: 0 }), true);
  assert.equal(showApkLink({ solo: false, ua: UA.androidApp, platform: 'Linux armv8l', touch: 5 }), false);
  assert.equal(showApkLink({ solo: false, ua: UA.iphone, platform: 'iPhone', touch: 5 }), false);
  assert.equal(showApkLink({ solo: false, ua: UA.ipad, platform: 'MacIntel', touch: 5 }), false);
  assert.equal(showApkLink({ solo: true, ua: UA.androidChrome, platform: 'Linux armv8l', touch: 5 }), false);
});

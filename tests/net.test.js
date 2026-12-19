import test from 'node:test';
import assert from 'node:assert/strict';
import { BrokerPool, DEFAULT_BROKERS } from '../src/net.js';

function fakeLib() {
  const calls = [];
  return {
    calls,
    connect(url, opts) {
      calls.push({ url, opts });
      return { connected: false, on() {}, subscribe() {}, publish() {}, end() {} };
    },
  };
}

test('broker entries may carry a username and password', () => {
  const lib = fakeLib();
  const pool = new BrokerPool({ urls: ['wss://a.example/mqtt', { url: 'wss://b.example', username: 'public', password: 'public' }], mqttLib: lib, clientId: 'x', onMessage() {} });
  pool.connect();
  assert.equal(lib.calls[0].url, 'wss://a.example/mqtt');
  assert.equal(lib.calls[0].opts.username, undefined);
  assert.equal(lib.calls[1].url, 'wss://b.example');
  assert.equal(lib.calls[1].opts.username, 'public');
  assert.equal(lib.calls[1].opts.password, 'public');
});

test('default brokers include one on port 443 for strict networks', () => {
  const urls = DEFAULT_BROKERS.map((b) => (typeof b === 'string' ? b : b.url));
  assert.ok(urls.some((u) => !/:\d+/.test(u.replace('wss://', '')) || /:443\b/.test(u)), urls.join(', '));
  assert.ok(urls.length >= 3);
});

// Kleine Geräusche, im Browser erzeugt (keine Audiodateien).
let ctx = null;
let enabled = true;

export function setSound(on) { enabled = on; }
export function soundOn() { return enabled; }

function ac() {
  if (!enabled) return null;
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

export function unlockAudio() { try { ac(); } catch { /* egal */ } }

function noiseBurst(c, t, dur, freq, gain) {
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.9;
  const g = c.createGain(); g.gain.value = gain;
  src.connect(f); f.connect(g); g.connect(c.destination);
  src.start(t);
}

function tone(c, t, f0, f1, dur, gain, type = 'sine') {
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(c.destination);
  o.start(t); o.stop(t + dur + 0.02);
}

function play(fn) {
  try { const c = ac(); if (c) fn(c, c.currentTime); } catch { /* egal */ }
}

export const sfx = {
  card: () => play((c, t) => noiseBurst(c, t, 0.06, 2600, 0.35)),
  deal: (n) => play((c, t) => { for (let i = 0; i < Math.min(n, 14); i++) noiseBurst(c, t + i * 0.05, 0.045, 3000, 0.22); }),
  chip: () => play((c, t) => { tone(c, t, 1200, 900, 0.09, 0.08, 'triangle'); }),
  win: () => play((c, t) => { tone(c, t, 660, 660, 0.12, 0.06); tone(c, t + 0.1, 880, 880, 0.18, 0.06); }),
  bomb: () => play((c, t) => { tone(c, t, 140, 40, 0.5, 0.25); noiseBurst(c, t, 0.35, 300, 0.4); }),
  turn: () => play((c, t) => { tone(c, t, 988, 988, 0.15, 0.05); tone(c, t + 0.12, 1319, 1319, 0.22, 0.04); }),
  magic: () => play((c, t) => { for (let i = 0; i < 5; i++) tone(c, t + i * 0.05, 700 + i * 180, 900 + i * 180, 0.12, 0.03); }),
};

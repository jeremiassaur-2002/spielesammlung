// Reaktionen am Tisch (rein): Emoji-Auswahl, Text säubern, Flut begrenzen.
// Der Text wird nie als HTML eingesetzt; hier wird er nur gekürzt und von unsichtbaren Steuerzeichen befreit.

export const EMOJIS = ['👍', '👏', '😂', '😅', '😮', '😱', '😡', '😭', '🙈', '🤞', '🎉', '🔥', '😎', '🤔', '💪', '🍀'];
export const MAX_SAY = 80;
// Mindestabstand zwischen zwei eigenen Nachrichten.
export const SEND_GAP_MS = 1200;

// Steuerzeichen (C0, C1) und Richtungs-/unsichtbare Formatzeichen.
const STRIP = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g;

export function cleanSay(txt) {
  if (typeof txt !== 'string') return null;
  const s = txt.replace(/[\t\n\r]/g, ' ').replace(STRIP, '').replace(/\s+/g, ' ').trim();
  if (!s) return null;
  return Array.from(s).slice(0, MAX_SAY).join('');
}

// Höchstens max Nachrichten je windowMs und Absender.
export class SayLimiter {
  constructor(max = 6, windowMs = 10000) {
    this.max = max;
    this.windowMs = windowMs;
    this.seen = new Map();
  }

  allow(id, now = Date.now()) {
    const list = (this.seen.get(id) || []).filter((t) => now - t <= this.windowMs);
    if (list.length >= this.max) { this.seen.set(id, list); return false; }
    list.push(now);
    this.seen.set(id, list);
    return true;
  }
}

// Vier Murmeln: Einstellungen.
export const TIPS = ['aus', 'drei', 'immer'];
export const TIP_INFO = {
  aus: { name: 'Aus', chip: 'Ohne Tipps' },
  drei: { name: '3 pro Runde', chip: '3 Tipps pro Runde' },
  immer: { name: 'Immer', chip: 'Tipps, so oft ihr wollt' },
};

export function normalize(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return { tips: TIPS.includes(r.tips) ? r.tips : 'aus' };
}

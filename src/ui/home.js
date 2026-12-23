// Startbildschirm: vier Bereiche, je Spiel ein Viertel des Bildschirms.
import { HOME_ORDER, GAMES } from '../games.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Eigene Zeichnungen, ein Motiv je Spiel.
const ART = {
  wizard: '<path d="M60 12 88 78H32Z" fill="#2b4f9e"/><path d="M60 12 74 45 52 60 40 60Z" fill="#3c66bd"/><ellipse cx="60" cy="80" rx="44" ry="10" fill="#22407f"/><path d="M34 72h52l3 8H31Z" fill="#ecd38c"/><path d="m60 30 3.6 7.6 8.4 1-6.2 5.7 1.7 8.3L60 48.5l-7.5 4.100 1.7-8.3-6.2-5.7 8.400-1Z" fill="#ecd38c"/><circle cx="20" cy="30" r="3" fill="#ecd38c"/><circle cx="101" cy="24" r="2.5" fill="#ecd38c"/><circle cx="98" cy="52" r="3.5" fill="#ecd38c"/>',
  kurve: '<g fill="none" stroke-width="7" stroke-linecap="round"><path d="M12 82C20 40 52 78 58 44S92 16 104 32" stroke="#ff5d5d"/><path d="M14 22c22-8 34 6 32 22" stroke="#4dd0ff"/><path d="M43 60c-3 14 12 26 30 22s34-6 33-22" stroke="#4dd0ff"/><path d="M80 90c-2-12 6-18 4-30" stroke="#ffd84d"/></g><circle cx="104" cy="32" r="6" fill="#fff"/><circle cx="106" cy="60" r="6" fill="#fff"/><circle cx="84" cy="60" r="6" fill="#fff"/>',
  meme: '<rect x="20" y="8" width="80" height="62" rx="6" fill="#fff"/><rect x="26" y="14" width="68" height="50" fill="#ffd166"/><circle cx="60" cy="40" r="19" fill="#fff3d6"/><path d="M50 36q4-5 8 0M63 36q4-5 8 0" stroke="#3a2030" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M49 44q11 15 23 0Z" fill="#3a2030"/><rect x="12" y="76" width="96" height="18" rx="5" fill="#fff"/><path d="M22 85h50M78 85h18" stroke="#8a3b62" stroke-width="4" stroke-linecap="round"/>',
  uno: '<g transform="translate(36 56) rotate(-20) scale(.4)"><rect x="-50" y="-76" width="100" height="152" rx="13" fill="#fffaf0"/><rect x="-44" y="-70" width="88" height="140" rx="9" fill="#2468d8"/><g fill="#fffaf0"><path d="M-5-43Q0-48 5-43L38-5Q42 0 38 5L5 43Q0 48-5 43L-38 5Q-42 0-38-5Z"/></g></g><g transform="translate(58 48) rotate(-3) scale(.4)"><rect x="-50" y="-76" width="100" height="152" rx="13" fill="#fffaf0"/><rect x="-44" y="-70" width="88" height="140" rx="9" fill="#23863f"/><g fill="#fffaf0"><rect x="-32" y="-32" width="64" height="64" rx="8"/></g></g><g transform="translate(81 55) rotate(15) scale(.4)"><rect x="-50" y="-76" width="100" height="152" rx="13" fill="#fffaf0"/><rect x="-44" y="-70" width="88" height="140" rx="9" fill="#f4b400"/><g fill="#fffaf0"><path d="M-6-41Q0-49 6-41L42 22Q46 32 35 33H-35Q-46 32-42 22Z"/></g></g>',
};

export function homeHTML({ solo = false } = {}) {
  return HOME_ORDER.map((id) => {
    const g = GAMES[id];
    const off = !g.ready;
    const note = !g.ready ? 'Kommt bald' : solo ? (g.bots ? 'Gegen Computer' : 'Mit Testspielern') : `${g.min} bis ${g.max} Spieler`;
    return `<button type="button" class="tile t-${id}" data-game="${id}" ${off ? 'disabled' : ''}>
      <svg viewBox="0 0 120 100" aria-hidden="true">${ART[id]}</svg><b>${esc(g.name)}</b><small>${note}</small></button>`;
  }).join('');
}

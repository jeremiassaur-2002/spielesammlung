// Vier Murmeln: Einstellungen im Warteraum (nutzt die Formular-Klassen der App).
import { TIPS, TIP_INFO, normalize } from './config.js';

const formHTML = (c) => `<div class="cfg"><section><h4>Tipps</h4><div class="seg three">${TIPS.map((t) => `<button type="button" data-v="${t}" class="${c.tips === t ? 'on' : ''}" aria-pressed="${c.tips === t}"><b>${TIP_INFO[t].name}</b></button>`).join('')}</div>
<p class="hint">Auf Wunsch zeigt der Computer eine gute Röhre. Das gilt für beide.</p></section></div>`;

export const settings = {
  normalize,
  problems: () => [],
  chips: (cfg) => [TIP_INFO[normalize(cfg).tips].chip],
  form(el, cfg, onChange) {
    let c = normalize(cfg);
    const draw = () => { el.innerHTML = formHTML(c); };
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-v]');
      if (!b || !el.contains(b)) return;
      c = normalize({ tips: b.dataset.v });
      draw();
      const again = el.querySelector(`[data-v="${c.tips}"]`);
      if (again) again.focus({ preventScroll: true });
      onChange(c);
    });
    draw();
    onChange(c);
  },
};

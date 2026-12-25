// Ändert einen Teil der Seite nur dort, wo er sich wirklich unterscheidet. So laden Bilder nicht neu, das Textfeld
// behält Eingabe und Tastatur, und nichts springt, wenn jemand anderes gerade etwas tut.
const gleich = (a, b) => a.nodeType === b.nodeType && a.nodeName === b.nodeName;

function merkmale(alt, neu) {
  if (alt.dataset?.bild !== undefined && alt.getAttribute('data-bild') !== neu.getAttribute('data-bild')) alt.removeAttribute('src');
  for (const { name, value } of [...neu.attributes]) if (alt.getAttribute(name) !== value) alt.setAttribute(name, value);
  for (const { name } of [...alt.attributes]) if (!neu.hasAttribute(name) && !(name === 'src' && alt.nodeName === 'IMG')) alt.removeAttribute(name);
}

export function flicke(alt, neu) {
  const a = [...alt.childNodes];
  const b = [...neu.childNodes];
  b.forEach((n, i) => {
    const v = a[i];
    if (!v) alt.append(n);
    else if (!gleich(v, n)) v.replaceWith(n);
    else if (n.nodeType === 1) { merkmale(v, n); if (!v.hasAttribute('data-uhr')) flicke(v, n); } else if (v.nodeValue !== n.nodeValue) v.nodeValue = n.nodeValue;
  });
  a.slice(b.length).forEach((n) => n.remove());
}

export function setze(el, html) {
  if (el._html === html) return false;
  el._html = html;
  const t = document.createElement('template');
  t.innerHTML = html;
  flicke(el, t.content);
  return true;
}

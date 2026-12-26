/** el('p', { class: 'x', onclick }, 'text', child). Text is never read as HTML. */
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k === 'style') node.style.cssText = v;
    else node.setAttribute(k, v === true ? '' : v);
  }
  node.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}
export const $ = (id) => document.getElementById(id);
export const link = (source) => el('a', { href: source.url, target: '_blank', rel: 'noopener' }, source.by);

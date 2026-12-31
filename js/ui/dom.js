// Small helpers: escaping, icons, dialogs, sheets and messages.
import { tr } from '../core.js';

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (selector, root = document) => root.querySelector(selector);

const PATHS = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',
  chart: '<path d="M4 19V10M10 19V5M16 19v-7M22 19H2"/>',
  chat: '<path d="M21 12a8 8 0 0 1-8 8H4l2-3a8 8 0 1 1 15-5Z"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19 12l2-1-2-4-2 .5-2-1.500L14.500 3h-5L9 6 7 7.500 5 7l-2 4 2 1-2 1 2 4 2-.5 2 1.500.500 3h5l.500-3 2-1.500 2 .5 2-4Z"/>',
  book: '<path d="M12 6C10 4 6 4 3 5v14c3-1 7-1 9 1 2-2 6-2 9-1V5c-3-1-7-1-9 1Zm0 0v14"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="m5 12.500 4.500 4.500L19 7"/>',
  left: '<path d="m15 5-7 7 7 7"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  star: '<path d="m12 3 2.700 5.600 6.100.800-4.500 4.200 1.200 6-5.500-3-5.500 3 1.200-6L3.200 9.400l6.100-.800Z"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.500v.500"/>',
  undo: '<path d="M8 6 4 10l4 4M4 10h10a6 6 0 0 1 0 12h-3"/>',
  reset: '<path d="M4 12a8 8 0 1 0 2.500-5.800L4 8.500M4 3v5.500h5.500"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16ZM13.500 6.500l4 4"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"/>',
  share: '<path d="M12 15V3M8 7l4-4 4 4M5 12v8h14v-8"/>',
  download: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
  moon: '<path d="M20 14A8.500 8.500 0 0 1 10 4a8.500 8.500 0 1 0 10 10Z"/>',
  sunset: '<path d="M3 18h18M7 18a5 5 0 0 1 10 0M12 4v6M9 8l3 3 3-3M4 13l2 1M20 13l-2 1"/>',
  logout: '<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/>',
  cloud: '<path d="M7 18a4 4 0 1 1 .500-8 5.500 5.500 0 0 1 10.700 1.500A3.300 3.300 0 0 1 17.500 18Z"/>',
  repeat: '<path d="M17 3l3 3-3 3M4 11V9a3 3 0 0 1 3-3h13M7 21l-3-3 3-3M20 13v2a3 3 0 0 1-3 3H4"/>',
  send: '<path d="m4 12 16-8-6 16-3-6Z"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V4H4v12h4"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1.500"/><rect x="13" y="4" width="7" height="7" rx="1.500"/><rect x="4" y="13" width="7" height="7" rx="1.500"/><rect x="13" y="13" width="7" height="7" rx="1.500"/>',
  people: '<circle cx="9" cy="8" r="3"/><path d="M3 19a6 6 0 0 1 12 0M16 5a3 3 0 0 1 0 6M18 19a6 6 0 0 0-2-4.500"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  circle: '<circle cx="12" cy="12" r="8"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4ZM10 21h4"/>',
};
export const icon = (name, cls = '') =>
  `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${PATHS[name]}</svg>`;

/** A button that runs the action `a` with the value `v`. */
export const btn = (a, label, { v = '', cls = 'btn', aria = '', disabled = false } = {}) =>
  `<button type="button" class="${cls}" data-a="${a}" data-v="${esc(v)}"${aria ? ` aria-label="${esc(aria)}" title="${esc(aria)}"` : ''}${disabled ? ' disabled' : ''}>${label}</button>`;

// --- Sheets and dialogs ------------------------------------------------------

const layers = [];
export const overlayOpen = () => layers.length > 0;

/** Opens a sheet or dialog. `render` is called again by `refreshOverlays`. */
export function openLayer(render, { kind = 'sheet', onClose } = {}) {
  const el = document.createElement('div');
  el.className = `layer ${kind}`;
  const layer = { el, render, onClose, returnTo: document.activeElement };
  el.innerHTML = `<div class="scrim" data-a="close"></div><div class="panel" role="dialog" aria-modal="true" tabindex="-1"></div>`;
  document.body.append(el);
  layers.push(layer);
  paint(layer);
  requestAnimationFrame(() => el.classList.add('in'));
  el.querySelector('.panel').focus({ preventScroll: true });
  return layer;
}
function paint(layer) {
  const html = layer.render();
  if (html === null) return closeLayer(layer);
  const panel = layer.el.querySelector('.panel');
  const top = panel.scrollTop;
  const focused = panel.contains(document.activeElement) ? document.activeElement.dataset.a : null;
  panel.innerHTML = html;
  panel.scrollTop = top;
  if (focused) panel.querySelector(`[data-a="${focused}"]:not(:disabled)`)?.focus({ preventScroll: true });
}
export function closeLayer(layer = layers.at(-1)) {
  const at = layers.indexOf(layer);
  if (at < 0) return;
  layers.splice(at, 1);
  layer.el.remove();
  layer.returnTo?.focus?.({ preventScroll: true });
  layer.onClose?.();
}
export const closeAll = () => { while (layers.length) closeLayer(); };
export const refreshOverlays = () => [...layers].forEach((l) => { if (!l.static) paint(l); });

/** A yes/no question. Resolves to true only for the action button. */
export function confirmDialog(title, message, action, { danger = false, cancel = 'Cancel' } = {}) {
  return new Promise((resolve) => {
    let answer = false;
    const layer = openLayer(() => `<h2>${esc(title)}</h2><p>${esc(message)}</p>
      <div class="row end"><button type="button" class="btn ghost" data-x="no">${esc(tr(cancel))}</button>
      <button type="button" class="btn ${danger ? 'danger' : 'primary'}" data-x="yes">${esc(action)}</button></div>`,
    { kind: 'dialog', onClose: () => resolve(answer) });
    layer.static = true;
    layer.el.addEventListener('click', (e) => {
      const x = e.target.closest('[data-x]')?.dataset.x;
      if (!x) return;
      answer = x === 'yes';
      closeLayer(layer);
    });
  });
}

export function toast(title, text = '', error = false) {
  let host = $('#toasts');
  if (!host) {
    host = document.createElement('div');
    host.id = 'toasts';
    host.setAttribute('role', 'status');
    document.body.append(host);
  }
  const el = document.createElement('div');
  el.className = `toast${error ? ' error' : ''}`;
  el.innerHTML = `<b>${esc(title)}</b>${text ? `<span>${esc(text)}</span>` : ''}`;
  host.append(el);
  setTimeout(() => el.remove(), 3500);
}

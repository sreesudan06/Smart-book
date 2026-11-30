/**
 * Material-style ripple on press for any element matching RIPPLE_SELECTOR.
 * One delegated listener for the whole app; returns a cleanup function.
 */
const RIPPLE_SELECTOR = [
  '.pc-book-btn', '.search-form__submit', '.auth-btn-primary', '.auth-btn-google',
  '.ride-confirm__yes', '.ride-confirm__no', '.dash-view-btn', '.history-tab',
  '.map-picker__confirm', '.dash-back-btn', '[data-ripple]',
].join(',');

export function installRipple() {
  function onDown(e) {
    const el = e.target.closest?.(RIPPLE_SELECTOR);
    if (!el || el.disabled) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const rect = el.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height) * 2;
    const span = document.createElement('span');
    span.className = 'fx-ripple';
    span.style.width = span.style.height = `${size}px`;
    span.style.left = `${e.clientX - rect.left - size / 2}px`;
    span.style.top = `${e.clientY - rect.top - size / 2}px`;
    el.appendChild(span);
    span.addEventListener('animationend', () => span.remove(), { once: true });
  }
  document.addEventListener('pointerdown', onDown);
  return () => document.removeEventListener('pointerdown', onDown);
}

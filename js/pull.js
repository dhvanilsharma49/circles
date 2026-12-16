// Pull-to-refresh for touch screens. Drag down from the very top of any screen and let go past the line:
// the app syncs and reloads its data. Ignores horizontal swipes (chip rows), upward scrolls, open dialogs and menus.
const THRESHOLD = 64, MAX = 110, RESIST = 0.5, MIN_SPIN_MS = 700;
let current = null;

export function pullToRefresh({ onRefresh, isBlocked = () => false, host = document.body } = {}) {
  current?.destroy();
  const el = document.createElement('div');
  el.className = 'c-ptr'; el.setAttribute('aria-hidden', 'true');
  el.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 4v4.5h-4.5"/></svg>';
  host.appendChild(el);

  let x0 = 0, y0 = 0, pull = 0, mode = 'idle', busy = false; // idle | maybe | pulling
  const atTop = () => (document.scrollingElement?.scrollTop ?? window.scrollY) <= 0;
  const show = (p, animate) => {
    el.style.transition = animate ? 'transform .25s ease, opacity .2s' : 'none';
    el.style.transform = `translate(-50%, ${p - 46}px)`;
    el.style.opacity = String(Math.min(1, p / (THRESHOLD * 0.6)));
    el.style.setProperty('--r', `${(p / THRESHOLD) * 270}deg`);
    el.classList.toggle('ready', p >= THRESHOLD);
  };
  show(0, false);

  const start = (e) => {
    mode = 'idle'; pull = 0;
    if (busy || e.touches.length !== 1 || !atTop() || isBlocked()) return;
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; mode = 'maybe';
  };
  const move = (e) => {
    if (mode === 'idle' || busy) return;
    const dx = e.touches[0].clientX - x0, dy = e.touches[0].clientY - y0;
    if (mode === 'maybe') {
      if (dy < -4 || (Math.abs(dx) > 8 && Math.abs(dx) > dy)) { mode = 'idle'; return; } // scrolling up, or a sideways swipe
      if (dy < 8) return;
      mode = 'pulling';
    }
    if (!atTop()) { mode = 'idle'; show(0, true); return; }
    pull = Math.min(MAX, Math.max(0, dy) * RESIST);
    if (e.cancelable) e.preventDefault(); // stops the browser's own bounce / pull-to-reload
    show(pull, false);
  };
  const end = async () => {
    const was = mode; mode = 'idle';
    if (was !== 'pulling') return;
    if (pull < THRESHOLD) { show(0, true); return; }
    busy = true; el.classList.add('busy'); show(THRESHOLD * 0.8, true);
    try { navigator.vibrate?.(8); } catch { /* not supported */ }
    try { await Promise.all([onRefresh?.(), new Promise(r => setTimeout(r, MIN_SPIN_MS))]); } catch { /* onRefresh reports its own errors */ }
    busy = false; el.classList.remove('busy'); show(0, true);
  };

  document.addEventListener('touchstart', start, { passive: true });
  document.addEventListener('touchmove', move, { passive: false });
  document.addEventListener('touchend', end, { passive: true });
  document.addEventListener('touchcancel', end, { passive: true });
  current = { destroy() { document.removeEventListener('touchstart', start); document.removeEventListener('touchmove', move); document.removeEventListener('touchend', end); document.removeEventListener('touchcancel', end); el.remove(); current = null; } };
  return current;
}

// Small HTML helpers shared by the views.
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const initials = (name) => (name === 'You' ? 'Y' : name.split(/\s+/).map(s => s[0]).join('').slice(0, 2).toUpperCase());

/** Initials in a neutral circle. Identity comes from the name, never from a colour. */
export const avatar = (m, size = 'md') => `<span class="c-av ${size}${m.me ? ' me' : ''}" aria-hidden="true">${initials(m.name)}</span>`;

/** Progress ring. The arc animates in from empty; `inner` sits in the middle. */
export function ring(frac, { size = 64, stroke = 6, me = false, inner = '' } = {}) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, f = Math.max(0, Math.min(1, frac || 0));
  return `<span class="c-ring${me ? ' me' : ''}" style="--s:${size}px"><svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true">
    <circle class="t" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke-width="${stroke}"/>
    <circle class="v" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke-width="${stroke}" stroke-linecap="round"
      stroke-dasharray="${c}" style="--c:${c};--o:${c * (1 - f)}" transform="rotate(-90 ${size / 2} ${size / 2})"/></svg><span class="in">${inner}</span></span>`;
}

/** Thin progress bar (frac 0–1). */
export const bar = (frac, me = false) => `<span class="c-bar${me ? ' me' : ''}"><i style="--f:${Math.max(0, Math.min(1, frac || 0))}"></i></span>`;

export const ICONS = {
  admin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.500-7-10V6z"/><path d="M9.500 12l2 2 3.500-4"/></svg>',
  board: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M6 20V11M12 20V5M18 20v-6"/></svg>',
  factors: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="4" y="4" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="2"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="2"/></svg>',
  circle: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="9" cy="12" r="5.5"/><circle cx="15" cy="12" r="5.5"/></svg>',
  logo: '<svg viewBox="0 0 28 28" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2"><circle cx="10" cy="11" r="6" opacity=".55"/><circle cx="18" cy="11" r="6" opacity=".8"/><circle cx="14" cy="17" r="6" style="stroke:var(--series-1)"/></svg>',
  theme: '◐',
};

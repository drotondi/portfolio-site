// Colores del tema activo, leídos de las variables CSS (así los gráficos siguen al toggle claro/oscuro).
export const cssVar = (name, el = document.documentElement) => getComputedStyle(el).getPropertyValue(name).trim();

/** Ejecuta fn con los colores resueltos contra un elemento con paleta propia (ej. el reporte, siempre claro) */
let scopeEl = null;
export const scopeRoot = () => scopeEl || document.documentElement;
export function withScope(className, fn) {
  const el = document.createElement('div');
  el.className = className; el.hidden = true; document.body.append(el);
  scopeEl = el;
  try { return fn(); } finally { scopeEl = null; el.remove(); }
}
export const isLight = () => document.documentElement.dataset.theme === 'light';

export function chartTheme() {
  return {
    text: cssVar('--muted'), strong: cssVar('--text-strong'), grid: cssVar('--grid'), border: cssVar('--border'),
    panel: cssVar('--panel'), crosshair: cssVar('--crosshair'), up: cssVar('--up'), down: cssVar('--down'),
    tooltipBg: cssVar('--panel'), tooltipText: cssVar('--text'), light: isLight(),
  };
}

export function hexAlpha(hex, a) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

export function setTheme(t) {
  document.documentElement.dataset.theme = t;
  localStorage.setItem('portfolio.theme', t);
  syncThemeColor();
}

/** Color de la barra de estado del iPhone / navegador móvil según el tema */
export function syncThemeColor() {
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', cssVar('--panel') || '#1e222d');
}

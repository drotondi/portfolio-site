const nf = (opts) => new Intl.NumberFormat('es-AR', opts);
const money0 = nf({ maximumFractionDigits: 0 });
const money2 = nf({ minimumFractionDigits: 2, maximumFractionDigits: 2 });
const compact = nf({ notation: 'compact', maximumFractionDigits: 1 });
const pct1 = nf({ style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: 'exceptZero' });
const pct2 = nf({ style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: 'exceptZero' });
const share = nf({ style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 });

export const SYMBOL = { usd: 'US$', ars: '$' };

export function money(v, ccy, { decimals = false, sign = false } = {}) {
  if (v == null || Number.isNaN(v)) return '—';
  const s = (decimals ? money2 : money0).format(Math.abs(v));
  const pre = v < 0 ? '−' : sign && v > 0 ? '+' : '';
  return `${pre}${SYMBOL[ccy] ?? ''} ${s}`;
}
export const moneyCompact = (v, ccy) => (v == null ? '—' : `${SYMBOL[ccy]} ${compact.format(v)}`);
export const pct = (v, digits = 2) => (v == null || !Number.isFinite(v) ? '—' : (digits === 1 ? pct1 : pct2).format(v));
export const sharePct = (v) => (v == null ? '—' : share.format(v));
export const num = (v, max = 4) => (v == null ? '—' : nf({ maximumFractionDigits: max }).format(v));
export const tone = (v) => (v == null || v === 0 ? '' : v > 0 ? 'up' : 'down');

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export function monthLabel(ym, short = false) {
  const [y, m] = ym.split('-').map(Number);
  const name = MONTHS[m - 1];
  return short ? `${name.slice(0, 3)} ${String(y).slice(2)}` : `${name[0].toUpperCase()}${name.slice(1)} ${y}`;
}
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

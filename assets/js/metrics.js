// Cálculos derivados del payload (rendimientos encadenados, agrupaciones, variaciones).
import { cssVar, scopeRoot } from './theme.js?v=202612012059';

// El color sigue a la entidad (clase de activo / cuenta), nunca al ranking. Se resuelve contra el tema activo.
const slot = (n) => cssVar(`--s${n}`, scopeRoot());
const CLASSES = {
  accion: ['Acciones', 1], cedear: ['CEDEARs', 2], bono: ['Bonos', 3], on: ['Obligaciones negociables', 4],
  fci: ['FCI', 5], crypto: ['Crypto', 6], cash: ['Liquidez', 7], otro: ['Otros', 8],
};
export const CLASS_META = new Proxy({}, {
  get: (_, k) => { const c = CLASSES[k]; return c ? { label: c[0], hex: slot(c[1]) } : undefined; },
});
export const seriesHex = (i) => slot((i % 8) + 1);
const STABLES = new Set(['USD', 'USDT', 'USDC', 'DAI', 'USDP', 'BUSD']);

export function link(returns) {
  return returns.reduce((acc, r) => (r == null ? acc : acc * (1 + r)), 1) - 1;
}

export function ytd(data, idx, ccy, pick = (m) => m.ret[ccy]) {
  const year = data.months[idx].month.slice(0, 4);
  return link(data.months.slice(0, idx + 1).filter((m) => m.month.startsWith(year)).map(pick));
}
export const itd = (data, idx, ccy, pick = (m) => m.ret[ccy]) => link(data.months.slice(0, idx + 1).map(pick));

export function flowsYtd(data, idx, ccy) {
  const year = data.months[idx].month.slice(0, 4);
  return data.months.slice(0, idx + 1).filter((m) => m.month.startsWith(year))
    .reduce((s, m) => s + m.flows_detail.filter((f) => !f.implicit).reduce((a, f) => a + f[ccy], 0), 0);
}

export function monthResult(data, idx, ccy) {
  const cur = data.months[idx];
  const prev = data.months[idx - 1];
  const v0 = prev ? prev.total[ccy] : 0;
  const flows = cur.flows[ccy];
  return { v0, v1: cur.total[ccy], flows, result: cur.total[ccy] - v0 - flows };
}

/** Período anterior con datos (puede no ser el mes calendario anterior) */
export const prevMonth = (data, idx) => data.months[idx - 1] ?? null;

/** Fecha de inicio del rango (3M, 6M, YTD, 1A) contada hacia atrás desde el corte */
export function rangeStart(cutoff, range) {
  const d = new Date(cutoff + 'T00:00:00');
  if (range === 'ytd') return `${cutoff.slice(0, 4)}-01-01`;
  if (!range) return '0000-00-00';
  d.setMonth(d.getMonth() - range);
  return d.toISOString().slice(0, 10);
}

const monthEnd = (y, m) => new Date(Date.UTC(y, m + 1, 0)).toISOString().slice(0, 10); // m: 0-11

/**
 * Eje fijo de meses (fines de mes) para el rango elegido, aunque no haya datos en todos.
 * 3M/6M/1A = N meses que terminan en el mes del corte; YTD = enero → corte; Todo = primer corte → corte.
 */
export function monthAxis(cutoff, range, firstCutoff) {
  const [y, m] = cutoff.split('-').map(Number);
  let n;
  if (range === 'ytd') n = m;
  else if (range) n = range;
  else { const [fy, fm] = firstCutoff.split('-').map(Number); n = (y - fy) * 12 + (m - fm) + 1; }
  return Array.from({ length: Math.max(1, n) }, (_, i) => monthEnd(y, m - 1 - (n - 1 - i)));
}

/** Períodos con rendimiento cuyo corte cae en el eje: barra en el corte + meses que cubre (banda) */
export function periodsInAxis(data, idx, axis, ccy) {
  const inAxis = new Set(axis);
  return data.months.slice(0, idx + 1)
    .filter((m) => m.ret[ccy] != null && inAxis.has(m.cutoff))
    .map((m) => {
      const start = (m.start ?? `${m.month}-01`).slice(0, 7);
      const covered = axis.filter((t) => t.slice(0, 7) >= start && t < m.cutoff);
      // duración real del período (no solo la parte visible en el eje)
      const [sy, sm] = start.split('-').map(Number), [cy, cm] = m.cutoff.split('-').map(Number);
      return { cutoff: m.cutoff, start: m.start ?? `${m.month}-01`, value: m.ret[ccy], covered, months: (cy - sy) * 12 + (cm - sm) + 1 };
    });
}

/** Serie acumulada del TWR (base 0) */
export function cumulativeSeries(data, ccy, pick = (m) => m.ret[ccy]) {
  let acc = 1;
  return data.months.map((m) => { const r = pick(m); if (r != null) acc *= 1 + r; return { time: m.cutoff, value: acc - 1 }; });
}

export function exposure(p) {
  if (p.m === 'ARS') return 'ARS';
  if (p.c === 'crypto') return 'Crypto';
  return STABLES.has(p.m) ? 'USD' : p.m;
}
const EXPO_SLOT = { ARS: 1, USD: 3, Crypto: 4 };

/** Agrupa posiciones -> [{key,label,value,share,color}] ordenado desc */
export function group(data, positions, by, ccy) {
  const accIdx = Object.fromEntries(data.accounts.map((a, i) => [a.id, i]));
  const keyFn = { clase: (p) => p.c, cuenta: (p) => p.a, moneda: exposure }[by];
  const map = new Map();
  for (const p of positions) map.set(keyFn(p), (map.get(keyFn(p)) || 0) + p[ccy]);
  const total = [...map.values()].reduce((a, b) => a + b, 0) || 1;
  return [...map.entries()].map(([key, value]) => {
    let label = key, color = '#787b86';
    if (by === 'clase') ({ label, hex: color } = CLASS_META[key] || CLASS_META.otro);
    if (by === 'cuenta') { label = data.accounts[accIdx[key]]?.name ?? key; color = seriesHex(accIdx[key]); }
    if (by === 'moneda') color = slot(EXPO_SLOT[key] || 7);
    return { key, label, value, share: value / total, color };
  }).sort((a, b) => b.value - a.value);
}

/** Variación de precio mensual por posición (en su moneda), clave cuenta|ticker */
export function priceChanges(data, idx) {
  const prev = data.months[idx - 1];
  if (!prev) return new Map();
  const before = new Map(prev.positions.map((p) => [`${p.a}|${p.t}`, p.p]));
  const out = new Map();
  for (const p of data.months[idx].positions) {
    const b = before.get(`${p.a}|${p.t}`);
    if (p.c !== 'cash' && b) out.set(`${p.a}|${p.t}`, p.p / b - 1);
  }
  return out;
}

export function accountYtd(data, idx, accId, ccy) {
  return ytd(data, idx, ccy, (m) => m.accounts[accId]?.[`ret_${ccy}`] ?? null);
}

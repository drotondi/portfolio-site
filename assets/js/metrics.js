// Cálculos derivados del payload (rendimientos encadenados, agrupaciones, variaciones).
export const CLASS_META = {
  accion: { label: 'Acciones', color: 'var(--s1)', hex: '#338ced' },
  cedear: { label: 'CEDEARs', color: 'var(--s2)', hex: '#e76624' },
  bono: { label: 'Bonos', color: 'var(--s3)', hex: '#00a888' },
  on: { label: 'Obligaciones negociables', color: 'var(--s4)', hex: '#d28e05' },
  fci: { label: 'FCI', color: 'var(--s5)', hex: '#e24d8b' },
  crypto: { label: 'Crypto', color: 'var(--s6)', hex: '#0aac23' },
  cash: { label: 'Liquidez', color: 'var(--s7)', hex: '#9887ef' },
  otro: { label: 'Otros', color: 'var(--s8)', hex: '#eb6263' },
};
export const SERIES_HEX = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'];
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
const EXPO_HEX = { ARS: '#338ced', USD: '#00a888', Crypto: '#d28e05' };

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
    if (by === 'cuenta') { label = data.accounts[accIdx[key]]?.name ?? key; color = SERIES_HEX[accIdx[key] % 8]; }
    if (by === 'moneda') color = EXPO_HEX[key] || '#9887ef';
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

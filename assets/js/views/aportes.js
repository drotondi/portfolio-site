// Aportes: cuánto capital se inyectó, cuándo y en qué cuenta.
import { contributionsChart } from '../charts.js?v=202612012103';
import { esc, money, monthLabel, sharePct } from '../format.js?v=202612012103';
import { seriesHex } from '../metrics.js?v=202612012103';
import { allocList } from '../table.js?v=202612012103';

const ESTADO = {
  en_rendimiento: ['En rendimiento', '', 'Entra en el cálculo del rendimiento del período'],
  saldo_inicial: ['En saldo inicial', 'muted', 'Anterior al primer extracto de la cuenta: ya está dentro de su saldo inicial'],
  pendiente: ['Pendiente', 'warn', 'Posterior al último extracto: se toma al cargar el próximo'],
  sin_cuenta: ['Sin cuenta', 'warn', 'La cuenta no tiene extractos cargados'],
};

/** Lista completa de aportes. Si los datos son anteriores a esta versión, se arma con los de los períodos. */
function allFlows(data) {
  if (data.cashflows) return data.cashflows;
  return data.months.flatMap((m) => m.flows_detail.filter((f) => !f.implicit).map((f) => ({ ...f, estado: 'en_rendimiento' })));
}

function monthSpan(from, to) {
  const out = []; let [y, m] = from.split('-').map(Number); const [ty, tm] = to.split('-').map(Number);
  while (y < ty || (y === ty && m <= tm)) { out.push(`${y}-${String(m).padStart(2, '0')}`); m === 12 ? (y++, m = 1) : m++; }
  return out;
}

export function render(view, { data, ccy, ui }) {
  const cleanups = [];
  const flows = allFlows(data);
  const accIdx = Object.fromEntries(data.accounts.map((a, i) => [a.id, i]));
  const accName = (id) => data.accounts.find((a) => a.id === id)?.name ?? id;
  const accColor = (id) => seriesHex(accIdx[id] ?? data.accounts.length);
  const lastMonth = [data.months.at(-1).month, flows.at(-1)?.fecha.slice(0, 7) ?? ''].sort().at(-1);
  const years = [...new Set(flows.map((f) => f.fecha.slice(0, 4)))].sort();
  ui.aportesYear ??= 'Todo';
  if (ui.aportesYear !== 'Todo' && !years.includes(ui.aportesYear)) ui.aportesYear = 'Todo';

  if (!flows.length) {
    view.innerHTML = '<section class="panel"><p class="muted" style="margin:0">Todavía no hay aportes registrados. Se cargan en <code>cashflows.csv</code> del repositorio de datos.</p></section>';
    return cleanups;
  }

  const sel = ui.aportesYear;
  const list = flows.filter((f) => sel === 'Todo' || f.fecha.startsWith(sel));
  const span = sel === 'Todo' ? monthSpan(flows[0].fecha.slice(0, 7), lastMonth)
    : monthSpan(`${sel}-01`, sel === lastMonth.slice(0, 4) ? lastMonth : `${sel}-12`);
  const deposits = list.filter((f) => f[ccy] > 0), withdrawals = list.filter((f) => f[ccy] < 0);
  const net = list.reduce((s, f) => s + f[ccy], 0);
  const gross = deposits.reduce((s, f) => s + f[ccy], 0);
  const lastF = list.at(-1);
  const biggest = deposits.reduce((b, f) => (!b || f[ccy] > b[ccy] ? f : b), null);
  const monthsWith = new Set(list.map((f) => f.fecha.slice(0, 7))).size;
  const fmtDate = (d) => new Date(d + 'T00:00:00').toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' });

  // Por mes y cuenta
  const accounts = [...new Set(list.map((f) => f.cuenta))].sort((a, b) => (accIdx[a] ?? 99) - (accIdx[b] ?? 99));
  const byMonth = new Map(span.map((m) => [m, Object.fromEntries(accounts.map((a) => [a, 0]))]));
  for (const f of list) { const row = byMonth.get(f.fecha.slice(0, 7)); if (row) row[f.cuenta] += f[ccy]; }
  const byAccount = accounts.map((a) => {
    const value = list.filter((f) => f.cuenta === a).reduce((s, f) => s + f[ccy], 0);
    return { key: a, label: accName(a), value, share: net ? value / net : 0, color: accColor(a) };
  }).sort((x, y) => y.value - x.value);

  view.innerHTML = `
    <section class="panel" style="padding:10px 16px"><div class="panel-head" style="margin:0">
      <span class="panel-title">Capital aportado</span><span class="muted">${sel === 'Todo' ? 'todo el historial registrado' : `año ${sel}`}</span>
      <span class="spacer"></span>
      <div class="seg" id="year">${[...years, 'Todo'].map((y) => `<button data-v="${y}" class="${sel === y ? 'active' : ''}">${y}</button>`).join('')}</div>
    </div></section>

    <section class="kpis">
      <div class="kpi kpi-hero"><span class="kpi-label">Aportes netos${sel === 'Todo' ? '' : ` ${sel}`}</span>
        <span class="kpi-value">${money(net, ccy)}</span>
        <span class="kpi-sub muted">${deposits.length} aportes${withdrawals.length ? ` · ${withdrawals.length} retiros (${money(withdrawals.reduce((s, f) => s + f[ccy], 0), ccy)})` : ''}</span></div>
      <div class="kpi"><span class="kpi-label">Promedio mensual</span><span class="kpi-value">${money(net / span.length, ccy)}</span><span class="kpi-sub muted">sobre ${span.length} ${span.length === 1 ? 'mes' : 'meses'}</span></div>
      <div class="kpi"><span class="kpi-label">Promedio por aporte</span><span class="kpi-value">${money(deposits.length ? gross / deposits.length : 0, ccy)}</span><span class="kpi-sub muted">aportes en ${monthsWith} de ${span.length} meses</span></div>
      <div class="kpi"><span class="kpi-label">Mayor aporte</span><span class="kpi-value">${biggest ? money(biggest[ccy], ccy) : '—'}</span><span class="kpi-sub muted">${biggest ? `${esc(accName(biggest.cuenta))} · ${fmtDate(biggest.fecha)}` : ''}</span></div>
      <div class="kpi"><span class="kpi-label">Último aporte</span><span class="kpi-value">${lastF ? money(lastF[ccy], ccy) : '—'}</span><span class="kpi-sub muted">${lastF ? `${esc(accName(lastF.cuenta))} · ${fmtDate(lastF.fecha)}` : ''}</span></div>
    </section>

    <section class="grid-2">
      <div class="panel"><div class="panel-head"><span class="panel-title">Aportes por mes</span><span class="muted">por cuenta</span></div><div class="chart" id="contrib-chart"></div></div>
      <div class="panel"><div class="panel-head"><span class="panel-title">Por cuenta</span></div>${allocList(byAccount, ccy)}</div>
    </section>

    <section class="panel"><div class="panel-head"><span class="panel-title">Resumen por mes</span><span class="muted">solo meses con movimientos</span></div>
      <div class="table-wrap"><table><thead><tr><th>Mes</th>${accounts.map((a) => `<th class="n"><span class="cls-dot" style="background:${accColor(a)}"></span>${esc(accName(a))}</th>`).join('')}<th class="n">Total</th></tr></thead>
      <tbody>${[...byMonth.entries()].filter(([, r]) => Object.values(r).some((v) => v)).reverse().map(([m, r]) => `<tr><td>${monthLabel(m)}</td>${accounts.map((a) => `<td class="n">${r[a] ? money(r[a], ccy) : '<span class="muted">—</span>'}</td>`).join('')}<td class="n"><b>${money(Object.values(r).reduce((s, v) => s + v, 0), ccy)}</b></td></tr>`).join('')}</tbody>
      <tfoot><tr><td>Total</td>${accounts.map((a) => `<td class="n">${money(byAccount.find((b) => b.key === a).value, ccy)}</td>`).join('')}<td class="n">${money(net, ccy)}</td></tr></tfoot></table></div>
    </section>

    <section class="panel"><div class="panel-head"><span class="panel-title">Detalle</span><span class="muted">${list.length} movimientos</span></div>
      <div class="table-wrap"><table><thead><tr><th>Fecha</th><th>Cuenta</th><th class="opt">Detalle</th><th class="n opt">Monto</th><th class="n">${ccy.toUpperCase()}</th><th class="n opt">MEP</th><th>Estado</th></tr></thead>
      <tbody>${[...list].reverse().map((f) => { const [lbl, cls, tip] = ESTADO[f.estado] || ESTADO.en_rendimiento; return `<tr>
        <td>${fmtDate(f.fecha)}</td><td><span class="cls-dot" style="background:${accColor(f.cuenta)}"></span>${esc(accName(f.cuenta))}</td><td class="muted opt">${esc(f.nota)}</td>
        <td class="n opt">${f.monto.toLocaleString('es-AR')} <span class="muted">${esc(f.moneda)}</span></td><td class="n">${money(f[ccy], ccy, { sign: f[ccy] < 0 })}</td>
        <td class="n muted opt">${f.moneda === 'ARS' && f.usd ? Math.round(f.ars / f.usd).toLocaleString('es-AR') : '—'}</td>
        <td><span class="badge ${cls}" title="${esc(tip)}">${lbl}</span></td></tr>`; }).join('')}</tbody></table></div>
      <p class="muted" style="font-size:12px;margin:10px 0 0">Los aportes <b>en saldo inicial</b> son anteriores al primer extracto de su cuenta: ya están dentro de ese saldo y no se cuentan otra vez en el rendimiento. Equivalentes al dólar MEP de la fecha de cada aporte.</p>
    </section>`;

  cleanups.push(contributionsChart(view.querySelector('#contrib-chart'), span,
    accounts.map((a) => ({ name: accName(a), color: accColor(a), values: span.map((m) => byMonth.get(m)[a]) })), ccy));
  view.querySelector('#year').addEventListener('click', (e) => {
    const v = e.target.dataset.v; if (!v) return;
    ui.aportesYear = v; cleanups.forEach((f) => f()); cleanups.length = 0;
    cleanups.push(...render(view, { data, ccy, ui }));
  });
  return cleanups;
}

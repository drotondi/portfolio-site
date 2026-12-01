import { areaChart, returnsHistogram, donut } from '../charts.js';
import { money, pct, tone, moneyCompact, monthLabel } from '../format.js';
import { cumulativeSeries, flowsYtd, group, itd, monthResult, priceChanges, ytd } from '../metrics.js';
import { allocList, positionsTable } from '../table.js';

const RANGES = { '3M': 3, '6M': 6, YTD: 'ytd', '1A': 12, Todo: 0 };

export function render(view, { data, idx, ccy, ui }) {
  const cleanups = [];
  const m = data.months[idx];
  const { result, v0 } = monthResult(data, idx, ccy);
  const retM = m.ret[ccy], retY = ytd(data, idx, ccy), retI = itd(data, idx, ccy);
  ui.range ??= 'Todo'; ui.chartKind ??= 'valor'; ui.groupBy ??= 'clase';

  view.innerHTML = `
    <section class="kpis">
      <div class="kpi kpi-hero"><span class="kpi-label">Patrimonio total · ${monthLabel(m.month)}</span>
        <span class="kpi-value">${money(m.total[ccy], ccy)}</span>
        <span class="kpi-sub"><span class="pill ${tone(result)}">${money(result, ccy, { sign: true })} · ${pct(retM)}</span> <span class="muted">resultado del mes</span></span></div>
      <div class="kpi"><span class="kpi-label">Rendimiento del mes</span><span class="kpi-value ${tone(retM)}">${pct(retM)}</span><span class="kpi-sub muted">TWR, neto de aportes</span></div>
      <div class="kpi"><span class="kpi-label">Rendimiento ${m.month.slice(0, 4)} (YTD)</span><span class="kpi-value ${tone(retY)}">${pct(retY)}</span><span class="kpi-sub muted">TWR encadenado</span></div>
      <div class="kpi"><span class="kpi-label">Desde el inicio</span><span class="kpi-value ${tone(retI)}">${pct(retI)}</span><span class="kpi-sub muted">desde ${monthLabel(data.months[0].month, true)}</span></div>
      <div class="kpi"><span class="kpi-label">Aportes netos ${m.month.slice(0, 4)}</span><span class="kpi-value">${moneyCompact(flowsYtd(data, idx, ccy), ccy)}</span><span class="kpi-sub muted">aportes − retiros</span></div>
    </section>

    <section class="grid-2">
      <div class="panel">
        <div class="panel-head">
          <div class="seg" id="kind">${['valor', 'rendimiento'].map((k) => `<button data-v="${k}" class="${ui.chartKind === k ? 'active' : ''}">${k === 'valor' ? 'Patrimonio' : 'Rendimiento acumulado'}</button>`).join('')}</div>
          <span class="spacer"></span>
          <div class="seg" id="range">${Object.keys(RANGES).map((r) => `<button data-v="${r}" class="${ui.range === r ? 'active' : ''}">${r}</button>`).join('')}</div>
        </div>
        <div class="chart" id="main-chart"></div>
      </div>
      <div class="panel">
        <div class="panel-head"><span class="panel-title">Asignación</span><span class="spacer"></span>
          <div class="seg" id="groupby">${['clase', 'cuenta', 'moneda'].map((g) => `<button data-v="${g}" class="${ui.groupBy === g ? 'active' : ''}">${g[0].toUpperCase() + g.slice(1)}</button>`).join('')}</div></div>
        <div class="donut" id="donut"></div><div id="alloc"></div>
      </div>
    </section>

    <section class="grid-2">
      <div class="panel"><div class="chart chart-sm" id="hist"></div></div>
      <div class="panel" id="movers"></div>
    </section>

    <section class="panel" id="positions"></section>`;

  const seg = (id, key, redraw) => view.querySelector(`#${id}`).addEventListener('click', (e) => {
    const v = e.target.dataset.v; if (!v) return;
    ui[key] = v; e.currentTarget.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.v === v)); redraw();
  });

  // Gráfico principal
  let disposeMain = null;
  const drawMain = () => {
    disposeMain?.();
    const r = RANGES[ui.range];
    let months = data.months.slice(0, idx + 1);
    if (r === 'ytd') months = months.filter((x) => x.month.startsWith(m.month.slice(0, 4)));
    else if (r) months = months.slice(-(r + 1));
    const sub = { ...data, months };
    const el = view.querySelector('#main-chart');
    disposeMain = ui.chartKind === 'valor'
      ? areaChart(el, months.map((x) => ({ time: x.cutoff, value: x.total[ccy] })), { ccy, label: 'Patrimonio' })
      : areaChart(el, cumulativeSeries({ ...sub, months: months.map((x, i) => (i === 0 ? { ...x, ret: { usd: null, ars: null } } : x)) }, ccy), { kind: 'pct', label: 'Rendimiento acumulado' });
  };
  drawMain(); seg('kind', 'chartKind', drawMain); seg('range', 'range', drawMain);
  cleanups.push(() => disposeMain?.());

  // Asignación
  let disposeDonut = null;
  const drawAlloc = () => {
    disposeDonut?.();
    const groups = group(data, m.positions, ui.groupBy, ccy);
    disposeDonut = donut(view.querySelector('#donut'), groups, { ccy, center: moneyCompact(m.total[ccy], ccy) });
    view.querySelector('#alloc').innerHTML = allocList(groups, ccy);
  };
  drawAlloc(); seg('groupby', 'groupBy', drawAlloc);
  cleanups.push(() => disposeDonut?.());

  // Histograma de rendimientos
  const hist = data.months.slice(0, idx + 1).filter((x) => x.ret[ccy] != null).map((x) => ({ time: x.cutoff, value: x.ret[ccy] }));
  cleanups.push(returnsHistogram(view.querySelector('#hist'), hist));

  // Mayores variaciones del mes
  const changes = priceChanges(data, idx);
  const accName = Object.fromEntries(data.accounts.map((a) => [a.id, a.name]));
  const movers = m.positions.map((p) => ({ p, c: changes.get(`${p.a}|${p.t}`) })).filter((x) => x.c != null).sort((a, b) => b.c - a.c);
  const top = [...movers.slice(0, 3), ...movers.slice(-3).filter((x) => !movers.slice(0, 3).includes(x))];
  view.querySelector('#movers').innerHTML = `<div class="panel-head"><span class="panel-title">Mayores variaciones de precio</span><span class="spacer"></span><span class="muted">vs. ${data.months[idx - 1] ? monthLabel(data.months[idx - 1].month, true) : '—'}</span></div>
    ${top.length ? `<table><tbody>${top.map(({ p, c }) => `<tr><td><span class="ticker">${p.t}</span><span class="sub">${accName[p.a] ?? p.a}</span></td><td class="n">${money(p[ccy], ccy)}</td><td class="n"><span class="pill ${tone(c)}">${pct(c, 1)}</span></td></tr>`).join('')}</tbody></table>` : '<p class="muted">Se necesitan al menos dos meses de datos.</p>'}`;

  positionsTable(view.querySelector('#positions'), { data, positions: m.positions, ccy, changes });
  return cleanups;
}

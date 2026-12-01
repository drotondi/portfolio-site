import { areaChart, returnsHistogram, donut } from '../charts.js';
import { money, pct, tone, moneyCompact, monthLabel } from '../format.js';
import { cumulativeSeries, flowsYtd, group, itd, monthResult, prevMonth, priceChanges, rangeStart, ytd } from '../metrics.js';
import { allocList, positionsTable } from '../table.js';

const RANGES = { '3M': 3, '6M': 6, YTD: 'ytd', '1A': 12, Todo: 0 };

export function render(view, { data, idx, ccy, ui }) {
  const cleanups = [];
  const m = data.months[idx];
  const { result, v0 } = monthResult(data, idx, ccy);
  const retM = m.ret[ccy], retY = ytd(data, idx, ccy), retI = itd(data, idx, ccy);
  ui.range ??= 'Todo'; ui.chartKind ??= 'valor'; ui.groupBy ??= 'clase'; ui.openGroups ??= new Set();
  const prev = prevMonth(data, idx);
  const vsPrev = prev ? `vs. ${monthLabel(prev.month, true)}` : 'primer período';

  view.innerHTML = `
    <section class="kpis">
      <div class="kpi kpi-hero"><span class="kpi-label">Patrimonio total · ${monthLabel(m.month)}</span>
        <span class="kpi-value">${money(m.total[ccy], ccy)}</span>
        <span class="kpi-sub"><span class="pill ${tone(result)}">${money(result, ccy, { sign: true })} · ${pct(retM)}</span> <span class="muted">resultado ${vsPrev}</span></span></div>
      <div class="kpi"><span class="kpi-label">Rendimiento del período</span><span class="kpi-value ${tone(retM)}">${pct(retM)}</span><span class="kpi-sub muted">TWR ${vsPrev}</span></div>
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
    // Rango por fecha (no por cantidad de puntos): los períodos pueden ser irregulares.
    // Se incluye el último corte anterior al rango como base de comparación.
    const from = rangeStart(m.cutoff, RANGES[ui.range]);
    const all = data.months.slice(0, idx + 1);
    const firstIn = all.findIndex((x) => x.cutoff >= from);
    const months = all.slice(Math.max(0, (firstIn < 0 ? all.length - 1 : firstIn) - (RANGES[ui.range] ? 1 : 0)));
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
  view.querySelector('#movers').innerHTML = `<div class="panel-head"><span class="panel-title">Mayores variaciones de precio</span><span class="spacer"></span><span class="muted">${vsPrev}</span></div>
    ${top.length ? `<table><tbody>${top.map(({ p, c }) => `<tr><td><span class="ticker">${p.t}</span><span class="sub">${accName[p.a] ?? p.a}</span></td><td class="n">${money(p[ccy], ccy)}</td><td class="n"><span class="pill ${tone(c)}">${pct(c, 1)}</span></td></tr>`).join('')}</tbody></table>` : '<p class="muted">Se necesitan al menos dos períodos cargados.</p>'}`;

  const accRet = Object.fromEntries(Object.entries(m.accounts).map(([id, s]) => [id, s[`ret_${ccy}`]]));
  positionsTable(view.querySelector('#positions'), { data, positions: m.positions, ccy, changes, grouped: true, open: ui.openGroups, accRet, title: 'Posiciones por cuenta' });
  return cleanups;
}

import { areaChart, returnsHistogram, donut } from '../charts.js?v=202612012059';
import { money, pct, tone, moneyCompact, monthLabel } from '../format.js?v=202612012059';
import { cumulativeSeries, flowsYtd, group, itd, monthAxis, monthResult, periodsInAxis, prevMonth, priceChanges, ytd } from '../metrics.js?v=202612012059';
import { allocList, positionsTable } from '../table.js?v=202612012059';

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
          <div class="seg" id="range" title="Controla ambos gráficos">${Object.keys(RANGES).map((r) => `<button data-v="${r}" class="${ui.range === r ? 'active' : ''}">${r}</button>`).join('')}</div>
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

  // Gráficos de evolución y rendimiento: un mismo eje fijo de meses según el rango elegido
  let disposeMain = null, disposeHist = null;
  const axisFor = () => monthAxis(m.cutoff, RANGES[ui.range], data.months[0].cutoff);
  const drawMain = () => {
    disposeMain?.();
    const axis = axisFor();
    const months = data.months.slice(0, idx + 1).filter((x) => x.cutoff >= axis[0] && x.cutoff <= axis.at(-1));
    const el = view.querySelector('#main-chart');
    disposeMain = ui.chartKind === 'valor'
      ? areaChart(el, months.map((x) => ({ time: x.cutoff, value: x.total[ccy] })), { ccy, label: 'Patrimonio', axis })
      : areaChart(el, cumulativeSeries({ ...data, months: months.map((x, i) => (i === 0 ? { ...x, ret: { usd: null, ars: null } } : x)) }, ccy),
        { kind: 'pct', label: 'Rendimiento acumulado', axis });
  };
  const drawHist = () => {
    disposeHist?.();
    const axis = axisFor();
    disposeHist = returnsHistogram(view.querySelector('#hist'), periodsInAxis(data, idx, axis, ccy), { axis });
  };
  drawMain(); drawHist();
  seg('kind', 'chartKind', drawMain);
  seg('range', 'range', () => { drawMain(); drawHist(); });
  cleanups.push(() => disposeMain?.(), () => disposeHist?.());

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

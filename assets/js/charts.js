// Envoltorios de gráficos: Lightweight Charts (series temporales) y ECharts (donut).
import { money, pct, moneyCompact } from './format.js?v=202612012103';
import { chartTheme, hexAlpha } from './theme.js?v=202612012103';

const LWC = window.LightweightCharts;
let BASE, T;
function refreshTheme() {
  T = chartTheme();
  BASE = {
    autoSize: true,
    layout: { background: { color: 'transparent' }, textColor: T.text, fontFamily: 'Inter, system-ui, sans-serif', fontSize: 11 },
    grid: { vertLines: { color: T.grid }, horzLines: { color: T.grid } },
    rightPriceScale: { borderColor: T.border, scaleMargins: { top: 0.18, bottom: 0.08 }, minimumWidth: 84 }, // mismo ancho => meses alineados entre gráficos
    timeScale: { borderColor: T.border, fixLeftEdge: true, fixRightEdge: true, lockVisibleTimeRangeOnResize: true },
    crosshair: { mode: LWC.CrosshairMode.Magnet,
      vertLine: { color: T.crosshair, labelBackgroundColor: T.light ? '#131722' : '#2a2e39', style: 3 },
      horzLine: { color: T.crosshair, labelBackgroundColor: T.light ? '#131722' : '#2a2e39', style: 3 } },
    handleScroll: false, handleScale: false,
  };
}
/** Serie invisible con un punto vacío por mes: fija la escala de tiempo aunque falten datos */
function addAxis(chart, axis) {
  if (!axis?.length) return;
  chart.addLineSeries({ visible: false, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false })
    .setData(axis.map((time) => ({ time })));
}
const toIso = (t) => (typeof t === 'string' ? t : `${t.year}-${String(t.month).padStart(2, '0')}-${String(t.day).padStart(2, '0')}`);
const monthFmt = (t) => {
  const d = typeof t === 'string' ? new Date(t + 'T00:00:00') : new Date(t.year, t.month - 1, t.day);
  return d.toLocaleDateString('es-AR', { month: 'short', year: '2-digit' });
};

/** Serie de área con leyenda tipo TradingView (valor bajo el crosshair) */
export function areaChart(el, points, { kind = 'money', ccy = 'usd', label = '', axis = null } = {}) {
  refreshTheme();
  el.innerHTML = '<div class="chart-legend"></div>';
  const legend = el.firstChild;
  const chart = LWC.createChart(el, {
    ...BASE,
    localization: { locale: 'es-AR', timeFormatter: monthFmt,
      priceFormatter: kind === 'pct' ? (v) => pct(v, 1) : (v) => moneyCompact(v, ccy) },
    timeScale: { ...BASE.timeScale, tickMarkFormatter: monthFmt },
  });
  addAxis(chart, axis);
  const last = points.at(-1)?.value ?? 0;
  const first = points[0]?.value ?? 0;
  const upTrend = kind === 'pct' ? last >= 0 : last >= first;
  const line = upTrend ? T.up : T.down;
  const series = chart.addAreaSeries({
    lineColor: line, lineWidth: 2,
    topColor: hexAlpha(line, T.light ? 0.18 : 0.28), bottomColor: hexAlpha(line, 0),
    priceLineVisible: false, lastValueVisible: true, crosshairMarkerRadius: 4,
    crosshairMarkerBorderColor: T.panel, crosshairMarkerBorderWidth: 2,
  });
  series.setData(points);
  if (kind === 'pct') series.createPriceLine({ price: 0, color: T.crosshair, lineWidth: 1, lineStyle: 2, axisLabelVisible: false });
  chart.timeScale().fitContent();
  const show = (p, time) => {
    if (!p) { legend.innerHTML = `<span class="muted">${label}</span><b class="muted">sin datos</b><span class="muted">${monthFmt(time)}</span>`; return; }
    const v = kind === 'pct' ? pct(p.value) : money(p.value, ccy);
    legend.innerHTML = `<span class="muted">${label}</span><b>${v}</b><span class="muted">${monthFmt(p.time)}</span>`;
  };
  const lastPoint = points.at(-1);
  if (lastPoint) show(lastPoint); else legend.innerHTML = `<span class="muted">${label}</span><b class="muted">sin datos en el rango</b>`;
  chart.subscribeCrosshairMove((param) => {
    if (!param.time) { if (lastPoint) show(lastPoint); return; }
    const d = param.seriesData.get(series);
    show(d && d.value != null ? { ...d, time: param.time } : null, param.time);
  });
  return () => chart.remove();
}

/**
 * Rendimiento por período sobre un eje fijo de meses.
 * periods: [{cutoff, start, value, covered: [meses cubiertos antes del corte], months}]
 * Barra en el mes de corte; los meses que cubre un período multi-mes llevan una banda tenue de la misma altura.
 */
export function returnsHistogram(el, periods, { axis = [] } = {}) {
  refreshTheme();
  el.innerHTML = '<div class="chart-legend"></div>';
  const legend = el.firstChild;
  const chart = LWC.createChart(el, {
    ...BASE,
    localization: { locale: 'es-AR', timeFormatter: monthFmt, priceFormatter: (v) => pct(v, 1) },
    timeScale: { ...BASE.timeScale, tickMarkFormatter: monthFmt },
    rightPriceScale: { ...BASE.rightPriceScale, scaleMargins: { top: 0.2, bottom: 0.05 } },
  });
  addAxis(chart, axis);
  const color = (v) => (v >= 0 ? T.up : T.down);
  const band = chart.addHistogramSeries({ priceLineVisible: false, lastValueVisible: false, base: 0 });
  const bars = chart.addHistogramSeries({ priceLineVisible: false, lastValueVisible: false, base: 0 });
  const info = new Map(); // mes -> período
  const bandData = [];
  for (const p of periods) {
    info.set(p.cutoff, p);
    for (const t of p.covered) { info.set(t, p); bandData.push({ time: t, value: p.value, color: hexAlpha(color(p.value), T.light ? 0.16 : 0.22) }); }
  }
  band.setData(bandData.sort((a, b) => a.time.localeCompare(b.time)));
  bars.setData(periods.map((p) => ({ time: p.cutoff, value: p.value, color: color(p.value) })));
  if (periods.length) bars.createPriceLine({ price: 0, color: T.crosshair, lineWidth: 1, lineStyle: 0, axisLabelVisible: false });
  chart.timeScale().fitContent();

  const short = (iso) => monthFmt(iso);
  const periodLabel = (p) => (p.months > 1 ? `${short(p.start)}–${short(p.cutoff)} · ${p.months} meses` : short(p.cutoff));
  const show = (time) => {
    const p = time && info.get(time);
    if (!p) {
      legend.innerHTML = time
        ? `<span class="muted">Rendimiento del período</span><b class="muted">sin datos</b><span class="muted">${monthFmt(time)}</span>`
        : `<span class="muted">Rendimiento del período</span><b class="muted">sin datos en el rango</b>`;
      return;
    }
    const covered = time !== p.cutoff ? ` <span class="muted">(incluido en el período)</span>` : '';
    legend.innerHTML = `<span class="muted">Rendimiento del período</span><b class="${p.value >= 0 ? 'up' : 'down'}">${pct(p.value)}</b><span class="muted">${periodLabel(p)}</span>${covered}`;
  };
  const last = periods.at(-1)?.cutoff;
  show(last);
  chart.subscribeCrosshairMove((param) => show(param.time ? toIso(param.time) : last));
  return () => chart.remove();
}

/** Sparkline sin ejes para tarjetas */
export function sparkline(el, points) {
  refreshTheme();
  const chart = LWC.createChart(el, {
    ...BASE, layout: { ...BASE.layout, attributionLogo: false }, // crédito en el pie de página
    rightPriceScale: { visible: false }, timeScale: { visible: false },
    grid: { vertLines: { visible: false }, horzLines: { visible: false } },
    crosshair: { vertLine: { visible: false }, horzLine: { visible: false } },
  });
  const up = (points.at(-1)?.value ?? 0) >= (points[0]?.value ?? 0);
  const c = up ? T.up : T.down;
  chart.addAreaSeries({
    lineColor: c, lineWidth: 2, topColor: hexAlpha(c, 0.2),
    bottomColor: hexAlpha(c, 0), priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false,
  }).setData(points);
  chart.timeScale().fitContent();
  return () => chart.remove();
}

/** Donut de asignación (ECharts) */
export function donut(el, groups, { ccy = 'usd', light = null, center = '' } = {}) {
  refreshTheme();
  light ??= T.light;
  const chart = echarts.init(el, null, { renderer: 'svg' });
  chart.setOption({
    animationDuration: 400,
    tooltip: {
      trigger: 'item', backgroundColor: light ? '#fff' : '#1e222d', borderColor: light ? '#ddd' : '#2a2e39',
      textStyle: { color: light ? '#191919' : '#d1d4dc', fontFamily: 'Inter' },
      formatter: (p) => `${p.marker}${p.name}<br><b>${money(p.value, ccy)}</b> · ${p.percent.toFixed(1)}%`,
    },
    title: { text: center, left: 'center', top: 'center',
      textStyle: { color: light ? '#191919' : '#f0f3fa', fontSize: 15, fontWeight: 600, fontFamily: 'Inter' } },
    series: [{
      type: 'pie', radius: ['62%', '88%'], avoidLabelOverlap: true, label: { show: false },
      itemStyle: { borderColor: light ? '#fff' : T.panel, borderWidth: 2, borderRadius: 4 },
      emphasis: { scale: true, scaleSize: 4 },
      data: groups.map((g) => ({ name: g.label, value: g.value, itemStyle: { color: g.color } })),
    }],
  });
  return printAware(el, chart);
}

/** Línea simple para el reporte impreso (SVG nítido en PDF) */
export function reportLine(el, points, ccy) {
  const chart = echarts.init(el, null, { renderer: 'svg' });
  chart.setOption({
    animation: false, grid: { left: 8, right: 16, top: 16, bottom: 8, containLabel: true },
    xAxis: { type: 'category', data: points.map((p) => monthFmt(p.time)), axisLine: { lineStyle: { color: '#ccc' } },
      axisLabel: { color: '#666', fontSize: 10 }, axisTick: { show: false } },
    yAxis: { type: 'value', scale: true, splitLine: { lineStyle: { color: '#eee' } },
      axisLabel: { color: '#666', fontSize: 10, formatter: (v) => moneyCompact(v, ccy) } },
    series: [{ type: 'line', data: points.map((p) => p.value), symbol: 'circle', symbolSize: 6, smooth: false,
      lineStyle: { width: 2, color: '#2962ff' }, itemStyle: { color: '#2962ff' },
      areaStyle: { color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [{ offset: 0, color: 'rgba(41,98,255,.18)' }, { offset: 1, color: 'rgba(41,98,255,0)' }]) } }],
  });
  return printAware(el, chart);
}

/** Ajusta un gráfico ECharts al ancho de la hoja A4 al imprimir y lo restaura después. */
function printAware(el, chart) {
  const ro = new ResizeObserver(() => chart.resize());
  ro.observe(el);
  const before = () => {
    const ratio = el.getBoundingClientRect().width / (el.closest('.report')?.getBoundingClientRect().width || 1);
    chart.resize({ width: Math.floor(PRINT_WIDTH * Math.min(1, ratio)) });
  };
  const after = () => chart.resize({ width: 'auto' });
  window.addEventListener('beforeprint', before);
  window.addEventListener('afterprint', after);
  return () => { ro.disconnect(); window.removeEventListener('beforeprint', before); window.removeEventListener('afterprint', after); chart.dispose(); };
}
const PRINT_WIDTH = 700; // A4 (210mm) menos márgenes de 12mm ≈ 700px CSS

/**
 * Aportes por mes, apilados por cuenta (ECharts). Retiros como barras negativas.
 * months: ['2026-01', ...]  series: [{name, color, values: [por mes]}]
 */
export function contributionsChart(el, months, series, ccy) {
  refreshTheme();
  const chart = echarts.init(el, null, { renderer: 'svg' });
  const label = (ym) => { const [y, m] = ym.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString('es-AR', { month: 'short', year: '2-digit' }); };
  chart.setOption({
    animationDuration: 300,
    grid: { left: 8, right: 8, top: 36, bottom: 4, containLabel: true },
    legend: { top: 0, right: 0, icon: 'roundRect', itemWidth: 10, itemHeight: 10, textStyle: { color: T.text, fontFamily: 'Inter' } },
    tooltip: {
      trigger: 'axis', axisPointer: { type: 'shadow', shadowStyle: { color: hexAlpha(T.light ? '#131722' : '#ffffff', 0.04) } },
      backgroundColor: T.tooltipBg, borderColor: T.border, textStyle: { color: T.tooltipText, fontFamily: 'Inter', fontSize: 12 },
      formatter: (items) => {
        const rows = items.filter((i) => i.value);
        const total = rows.reduce((s, i) => s + i.value, 0);
        return `<b>${items[0].axisValueLabel}</b><br>${rows.map((i) => `${i.marker}${i.seriesName}: <b>${money(i.value, ccy)}</b>`).join('<br>') || 'Sin aportes'}`
          + (rows.length > 1 ? `<br><span style="opacity:.7">Total</span> <b>${money(total, ccy)}</b>` : '');
      },
    },
    xAxis: { type: 'category', data: months.map(label), axisTick: { show: false }, axisLine: { lineStyle: { color: T.border } },
      axisLabel: { color: T.text, fontSize: 11, fontFamily: 'Inter' } },
    yAxis: { type: 'value', splitLine: { lineStyle: { color: T.grid } },
      axisLabel: { color: T.text, fontSize: 11, fontFamily: 'Inter', formatter: (v) => moneyCompact(v, ccy) } },
    series: series.map((s) => ({
      name: s.name, type: 'bar', stack: 'aportes', data: s.values.map((v) => v || null), barMaxWidth: 32,
      itemStyle: { color: s.color, borderColor: T.panel, borderWidth: 1, borderRadius: 2 },
      emphasis: { focus: 'series' },
    })),
  });
  const ro = new ResizeObserver(() => chart.resize());
  ro.observe(el);
  return () => { ro.disconnect(); chart.dispose(); };
}

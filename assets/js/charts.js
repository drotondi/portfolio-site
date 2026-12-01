// Envoltorios de gráficos: Lightweight Charts (series temporales) y ECharts (donut).
import { money, pct, moneyCompact } from './format.js';
import { chartTheme, hexAlpha } from './theme.js';

const LWC = window.LightweightCharts;
let BASE, T;
function refreshTheme() {
  T = chartTheme();
  BASE = {
    autoSize: true,
    layout: { background: { color: 'transparent' }, textColor: T.text, fontFamily: 'Inter, system-ui, sans-serif', fontSize: 11 },
    grid: { vertLines: { color: T.grid }, horzLines: { color: T.grid } },
    rightPriceScale: { borderColor: T.border, scaleMargins: { top: 0.18, bottom: 0.08 } },
    timeScale: { borderColor: T.border, fixLeftEdge: true, fixRightEdge: true, lockVisibleTimeRangeOnResize: true },
    crosshair: { mode: LWC.CrosshairMode.Magnet,
      vertLine: { color: T.crosshair, labelBackgroundColor: T.light ? '#131722' : '#2a2e39', style: 3 },
      horzLine: { color: T.crosshair, labelBackgroundColor: T.light ? '#131722' : '#2a2e39', style: 3 } },
    handleScroll: false, handleScale: false,
  };
}
const monthFmt = (t) => {
  const d = typeof t === 'string' ? new Date(t + 'T00:00:00') : new Date(t.year, t.month - 1, t.day);
  return d.toLocaleDateString('es-AR', { month: 'short', year: '2-digit' });
};

/** Serie de área con leyenda tipo TradingView (valor bajo el crosshair) */
export function areaChart(el, points, { kind = 'money', ccy = 'usd', label = '' } = {}) {
  refreshTheme();
  el.innerHTML = '<div class="chart-legend"></div>';
  const legend = el.firstChild;
  const chart = LWC.createChart(el, {
    ...BASE,
    localization: { locale: 'es-AR', timeFormatter: monthFmt,
      priceFormatter: kind === 'pct' ? (v) => pct(v, 1) : (v) => moneyCompact(v, ccy) },
    timeScale: { ...BASE.timeScale, tickMarkFormatter: monthFmt },
  });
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
  const show = (p) => {
    if (!p) return;
    const v = kind === 'pct' ? pct(p.value) : money(p.value, ccy);
    legend.innerHTML = `<span class="muted">${label}</span><b>${v}</b><span class="muted">${monthFmt(p.time)}</span>`;
  };
  show(points.at(-1));
  chart.subscribeCrosshairMove((param) => {
    const d = param.time ? param.seriesData.get(series) : null;
    show(d ? { ...d, time: param.time } : points.at(-1));
  });
  return () => chart.remove();
}

/** Histograma de rendimientos mensuales (verde/rojo) */
export function returnsHistogram(el, points) {
  refreshTheme();
  el.innerHTML = '<div class="chart-legend"></div>';
  const legend = el.firstChild;
  const chart = LWC.createChart(el, {
    ...BASE,
    localization: { locale: 'es-AR', timeFormatter: monthFmt, priceFormatter: (v) => pct(v, 1) },
    timeScale: { ...BASE.timeScale, tickMarkFormatter: monthFmt, barSpacing: 28 },
    rightPriceScale: { ...BASE.rightPriceScale, scaleMargins: { top: 0.2, bottom: 0.05 } },
  });
  const series = chart.addHistogramSeries({ priceLineVisible: false, lastValueVisible: false, base: 0 });
  series.setData(points.map((p) => ({ ...p, color: p.value >= 0 ? T.up : T.down })));
  chart.timeScale().fitContent();
  const show = (p) => { if (p) legend.innerHTML = `<span class="muted">Rendimiento del período</span><b class="${p.value >= 0 ? 'up' : 'down'}">${pct(p.value)}</b><span class="muted">${monthFmt(p.time)}</span>`; };
  show(points.at(-1));
  chart.subscribeCrosshairMove((param) => {
    const d = param.time ? param.seriesData.get(series) : null;
    show(d ? { ...d, time: param.time } : points.at(-1));
  });
  return () => chart.remove();
}

/** Sparkline sin ejes para tarjetas */
export function sparkline(el, points) {
  refreshTheme();
  const chart = LWC.createChart(el, {
    ...BASE, rightPriceScale: { visible: false }, timeScale: { visible: false },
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

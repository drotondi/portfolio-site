import { donut, reportLine } from '../charts.js?v=202612020103';
import { esc, money, monthLabel, pct, sharePct, tone } from '../format.js?v=202612020103';
import { group, itd, monthResult, priceChanges, ytd } from '../metrics.js?v=202612020103';
import { withScope } from '../theme.js?v=202612020103';
import { allocList, positionsTable } from '../table.js?v=202612020103';

export function render(view, ctx) {
  // Todo el reporte (HTML + gráficos) se arma con la paleta clara, independientemente del tema
  return withScope('light-scope', () => renderReport(view, ctx));
}

function renderReport(view, { data, idx, ccy }) {
  const cleanups = [];
  const m = data.months[idx];
  const prev = data.months[idx - 1];
  const fmtDate = (d) => new Date(d + 'T00:00:00').toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' });
  const period = prev ? `${fmtDate(m.start ?? `${m.month}-01`)} – ${fmtDate(m.cutoff)}` : `al ${fmtDate(m.cutoff)}`;
  const span = prev ? Math.round((new Date(m.cutoff) - new Date(prev.cutoff)) / (30.44 * 864e5)) : 0;
  const prevLbl = prev ? monthLabel(prev.month).toLowerCase() : '';
  const { v0, v1, flows, result } = monthResult(data, idx, ccy);
  const retM = m.ret[ccy], retY = ytd(data, idx, ccy), retI = itd(data, idx, ccy);
  const accName = Object.fromEntries(data.accounts.map((a) => [a.id, a.name]));
  const classes = group(data, m.positions, 'clase', ccy);
  const prevClasses = prev ? Object.fromEntries(group(data, prev.positions, 'clase', ccy).map((g) => [g.key, g.share])) : {};
  const changes = priceChanges(data, idx);
  const movers = m.positions.map((p) => ({ p, c: changes.get(`${p.a}|${p.t}`) })).filter((x) => x.c != null).sort((a, b) => b.c - a.c);
  const realFlows = m.flows_detail.filter((f) => !f.implicit);
  const stale = Object.entries(m.accounts).filter(([, s]) => s.stale).map(([id]) => accName[id] ?? id);
  const C = ccy.toUpperCase();

  // Resumen ejecutivo generado a partir de los datos
  const best = movers[0], worst = movers.at(-1);
  const summary = [
    `Al cierre de ${monthLabel(m.month).toLowerCase()} el patrimonio consolidado es de <b>${money(v1, ccy)}</b>${prev ? `, ${v1 >= v0 ? 'un aumento' : 'una baja'} de ${money(Math.abs(v1 - v0), ccy)} frente al cierre de ${prevLbl}${span > 1 ? ` (período de ${span} meses)` : ''}` : ''}.`,
    prev ? `Descontando aportes netos por ${money(flows, ccy)}, el resultado de las inversiones fue de <b class="${tone(result)}">${money(result, ccy, { sign: true })}</b> (${pct(retM)} TWR).` : 'Es el primer período con datos: se toma como base para medir rendimientos.',
    `En ${m.month.slice(0, 4)} la cartera acumula <b class="${tone(retY)}">${pct(retY)}</b> y ${pct(retI)} desde el inicio.`,
    classes[0] ? `La mayor exposición es ${classes[0].label.toLowerCase()} (${sharePct(classes[0].share)}).` : '',
    best && worst && best !== worst ? `Mejor desempeño: ${esc(best.p.t)} (${pct(best.c, 1)}); peor: ${esc(worst.p.t)} (${pct(worst.c, 1)}).` : '',
  ].filter(Boolean).join(' ');

  view.innerHTML = `
    <div class="report-toolbar no-print">
      <span class="muted">Elegí el período en el selector <b>Corte</b> de arriba. Moneda del reporte: ${C}.</span><span style="flex:1"></span>
      <button class="btn btn-primary" id="print">Descargar PDF</button>
    </div>
    <article class="report">
      <header class="report-head">
        <div><div class="muted" style="font-size:12px;font-weight:600;letter-spacing:.06em">REPORTE DE CARTERA</div><h1>${monthLabel(m.month)}</h1><div class="muted" style="font-size:12px;margin-top:2px">Período: ${period}</div></div>
        <div class="muted" style="text-align:right;font-size:12px">Fecha de corte: ${m.cutoff}<br>Moneda: ${C}${ccy === 'usd' ? ` · MEP ${m.fx.toLocaleString('es-AR')}` : ''}</div>
      </header>
      <section><h2>Resumen ejecutivo</h2><p class="summary">${summary}</p>
        ${stale.length ? `<p class="muted" style="font-size:12px;margin:8px 0 0">⚠ Sin extracto en este período (se usó el anterior, congelado en USD): ${stale.map(esc).join(', ')}.</p>` : ''}</section>
      <section class="kpis">
        ${[['Patrimonio inicial', money(v0, ccy)], ['Aportes netos', money(flows, ccy, { sign: true })], ['Resultado de inversiones', money(result, ccy, { sign: true }), tone(result)],
          ['Patrimonio final', money(v1, ccy)], ['Rendimiento del período (TWR)', pct(retM), tone(retM)], [`Rendimiento ${m.month.slice(0, 4)} (YTD)`, pct(retY), tone(retY)]]
          .map(([l, v, t = '']) => `<div class="kpi"><span class="kpi-label">${l}</span><span class="kpi-value ${t}">${v}</span></div>`).join('')}
      </section>
      <section><h2>Evolución del patrimonio (últimos 12 cortes)</h2><div class="chart-r" id="r-line"></div></section>
      <section class="two">
        <div><h2>Asignación por clase de activo</h2><div class="donut" id="r-donut"></div></div>
        <div><h2 class="h2-spacer">&nbsp;</h2><table><thead><tr><th>Clase</th><th class="n">Valor</th><th class="n">%</th><th class="n">Δ pp</th></tr></thead><tbody>
          ${classes.map((g) => { const d = prev ? (g.share - (prevClasses[g.key] || 0)) * 100 : null; return `<tr><td><span class="cls-dot" style="background:${g.color}"></span>${g.label}</td><td class="n">${money(g.value, ccy)}</td><td class="n">${sharePct(g.share)}</td><td class="n muted">${d == null ? '—' : `${d > 0 ? '+' : ''}${d.toFixed(1)}`}</td></tr>`; }).join('')}
        </tbody></table></div>
      </section>
      <section><h2>Rendimiento por cuenta</h2><table><thead><tr><th>Cuenta</th><th class="n opt">Saldo inicial</th><th class="n opt">Aportes netos</th><th class="n">Saldo final</th><th class="n">TWR período</th><th class="n">% cartera</th></tr></thead><tbody>
        ${Object.entries(m.accounts).sort((a, b) => b[1][ccy] - a[1][ccy]).map(([id, s]) => `<tr><td>${esc(accName[id] ?? id)}${s.stale ? ' <span class="badge">sin extracto</span>' : ''}</td>
          <td class="n opt">${money(prev?.accounts[id]?.[ccy] ?? 0, ccy)}</td><td class="n opt">${money(s[`flows_${ccy}`], ccy, { sign: true })}</td><td class="n">${money(s[ccy], ccy)}</td>
          <td class="n ${tone(s[`ret_${ccy}`])}">${pct(s[`ret_${ccy}`])}</td><td class="n">${sharePct(s[ccy] / v1)}</td></tr>`).join('')}
      </tbody></table></section>
      ${movers.length ? `<section class="two">
        <div><h2>Mejores variaciones de precio</h2><table><tbody>${movers.slice(0, 5).map(({ p, c }) => `<tr><td><span class="ticker">${esc(p.t)}</span> <span class="muted">${esc(accName[p.a])}</span></td><td class="n ${tone(c)}">${pct(c, 1)}</td></tr>`).join('')}</tbody></table></div>
        <div><h2>Peores variaciones de precio</h2><table><tbody>${movers.slice(Math.max(5, movers.length - 5)).reverse().map(({ p, c }) => `<tr><td><span class="ticker">${esc(p.t)}</span> <span class="muted">${esc(accName[p.a])}</span></td><td class="n ${tone(c)}">${pct(c, 1)}</td></tr>`).join('')}</tbody></table></div>
      </section>` : ''}
      <section><h2>Aportes y retiros del período</h2>${realFlows.length ? `<table><thead><tr><th>Fecha</th><th>Cuenta</th><th>Detalle</th><th class="n">Monto</th><th class="n">Equivalente ${C}</th></tr></thead><tbody>
        ${realFlows.map((f) => `<tr><td>${f.fecha}</td><td>${esc(accName[f.cuenta] ?? f.cuenta)}</td><td>${esc(f.nota)}</td><td class="n">${f.monto.toLocaleString('es-AR')} ${esc(f.moneda)}</td><td class="n">${money(f[ccy], ccy, { sign: true })}</td></tr>`).join('')}
        </tbody></table>` : '<p class="muted" style="margin:0">Sin aportes ni retiros registrados en el período.</p>'}</section>
      <section><h2>Posiciones al cierre</h2><div id="r-positions"></div></section>
      <footer class="muted" style="font-size:11px;border-top:1px solid #e4e4e4;padding-top:10px">
        Rendimientos calculados por TWR (Modified Dietz por período, encadenado), netos de aportes y retiros. Cada período va desde el corte anterior cargado hasta este. Valuación según extractos de cada institución; ARS convertidos a dólar MEP de la fecha de corte. Generado ${new Date(data.generated_at).toLocaleString('es-AR')}.
      </footer>
    </article>`;

  // Toda tabla del reporte va dentro de un marco con desplazamiento horizontal (pantallas chicas)
  view.querySelectorAll('.report table').forEach((t) => {
    if (t.parentElement.classList.contains('table-wrap')) return;
    const w = document.createElement('div'); w.className = 'table-wrap'; t.replaceWith(w); w.append(t);
  });
  const last12 = data.months.slice(Math.max(0, idx - 11), idx + 1).map((x) => ({ time: x.cutoff, value: x.total[ccy] }));
  cleanups.push(reportLine(view.querySelector('#r-line'), last12, ccy));
  cleanups.push(donut(view.querySelector('#r-donut'), classes, { ccy, light: true }));
  const accRet = Object.fromEntries(Object.entries(m.accounts).map(([id, s]) => [id, s[`ret_${ccy}`]]));
  positionsTable(view.querySelector('#r-positions'), { data, positions: m.positions, ccy, changes, search: false,
    grouped: true, open: new Set(Object.keys(m.accounts)), accRet });
  view.querySelector('#print').addEventListener('click', () => {
    const t = document.title; document.title = `reporte-cartera-${m.month}`; window.print(); document.title = t;
  });
  return cleanups;
}

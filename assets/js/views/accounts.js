import { areaChart, sparkline } from '../charts.js?v=202612012103';
import { esc, money, monthLabel, pct, sharePct, tone } from '../format.js?v=202612012103';
import { accountYtd, priceChanges } from '../metrics.js?v=202612012103';
import { positionsTable } from '../table.js?v=202612012103';

export function render(view, { data, idx, ccy, ui }) {
  const cleanups = [];
  const m = data.months[idx];
  const accounts = data.accounts.filter((a) => m.accounts[a.id]).sort((a, b) => m.accounts[b.id][ccy] - m.accounts[a.id][ccy]);
  if (!accounts.some((a) => a.id === ui.account)) ui.account = accounts[0]?.id;

  view.innerHTML = `<section class="cards">${accounts.map((a) => {
    const s = m.accounts[a.id];
    const r = s[`ret_${ccy}`], y = accountYtd(data, idx, a.id, ccy);
    return `<button class="card ${ui.account === a.id ? 'selected' : ''}" data-id="${a.id}">
      <div class="card-top"><div><div class="card-name">${esc(a.name)}</div><div class="muted" style="font-size:12px">${esc(a.institution)}</div></div>
        ${s.stale ? '<span class="badge warn" title="No se cargó el extracto de este período; se usa el anterior congelado en USD">Sin extracto</span>' : `<span class="badge">${sharePct(s[ccy] / m.total[ccy])}</span>`}</div>
      <div class="card-value">${money(s[ccy], ccy)}</div>
      <div class="spark" data-spark="${a.id}"></div>
      <div class="card-stats"><div><span class="muted">Período</span><span class="${tone(r)}">${pct(r)}</span></div>
        <div><span class="muted">YTD</span><span class="${tone(y)}">${pct(y)}</span></div>
        <div><span class="muted">Aportes período</span><span>${money(s[`flows_${ccy}`], ccy, { sign: true })}</span></div></div>
    </button>`;
  }).join('')}</section>
  <section class="panel"><div class="panel-head"><span class="panel-title" id="acc-title"></span></div><div class="chart" id="acc-chart"></div></section>
  <section class="panel" id="acc-positions"></section>`;

  const series = (id) => data.months.slice(0, idx + 1).filter((x) => x.accounts[id]).map((x) => ({ time: x.cutoff, value: x.accounts[id][ccy] }));
  view.querySelectorAll('[data-spark]').forEach((el) => cleanups.push(sparkline(el, series(el.dataset.spark))));

  let dispose = null;
  const drawDetail = () => {
    dispose?.();
    const acc = data.accounts.find((a) => a.id === ui.account);
    if (!acc) return;
    view.querySelector('#acc-title').textContent = `${acc.name} · evolución`;
    dispose = areaChart(view.querySelector('#acc-chart'), series(acc.id), { ccy, label: acc.name });
    positionsTable(view.querySelector('#acc-positions'), { data, positions: m.positions.filter((p) => p.a === acc.id), ccy, changes: priceChanges(data, idx) });
  };
  view.querySelector('.cards').addEventListener('click', (e) => {
    const card = e.target.closest('.card'); if (!card) return;
    ui.account = card.dataset.id;
    view.querySelectorAll('.card').forEach((c) => c.classList.toggle('selected', c === card));
    drawDetail();
  });
  drawDetail();
  cleanups.push(() => dispose?.());
  return cleanups;
}

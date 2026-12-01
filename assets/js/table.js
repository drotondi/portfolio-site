// Tabla de posiciones ordenable con buscador.
import { money, num, pct, sharePct, tone, esc } from './format.js';
import { CLASS_META } from './metrics.js';

export function positionsTable(el, { data, positions, ccy, changes, search = true, limit = null }) {
  const accName = Object.fromEntries(data.accounts.map((a) => [a.id, a.name]));
  const total = positions.reduce((s, p) => s + p[ccy], 0) || 1;
  const rows = positions.map((p) => ({ ...p, acc: accName[p.a] ?? p.a, share: p[ccy] / total, chg: changes.get(`${p.a}|${p.t}`) ?? null }));
  const cols = [
    { k: 't', label: 'Activo' }, { k: 'acc', label: 'Cuenta' }, { k: 'c', label: 'Clase' },
    { k: 'q', label: 'Cantidad', n: 1 }, { k: 'p', label: 'Precio', n: 1 }, { k: 'chg', label: 'Var. mes', n: 1 },
    { k: ccy, label: `Valor ${ccy.toUpperCase()}`, n: 1 }, { k: 'share', label: '% cartera', n: 1 },
  ];
  let sortKey = ccy, asc = false, q = '';

  el.innerHTML = `${search ? '<div class="panel-head"><span class="panel-title">Posiciones</span><span class="muted pos-count"></span><span class="spacer"></span><input type="search" placeholder="Buscar activo o cuenta…" class="pos-search"></div>' : ''}
    <div class="table-wrap"><table><thead><tr>${cols.map((c) => `<th class="sortable ${c.n ? 'n' : ''}" data-k="${c.k}">${c.label}</th>`).join('')}</tr></thead><tbody></tbody><tfoot></tfoot></table></div>`;
  const tbody = el.querySelector('tbody'), tfoot = el.querySelector('tfoot');

  function draw() {
    const term = q.toLowerCase();
    let list = rows.filter((r) => !term || `${r.t} ${r.n} ${r.acc}`.toLowerCase().includes(term));
    list.sort((a, b) => {
      const x = a[sortKey], y = b[sortKey];
      if (x == null) return 1; if (y == null) return -1;
      return (typeof x === 'string' ? x.localeCompare(y) : x - y) * (asc ? 1 : -1);
    });
    const shown = limit ? list.slice(0, limit) : list;
    tbody.innerHTML = shown.map((r) => {
      const cm = CLASS_META[r.c] || CLASS_META.otro;
      return `<tr>
        <td><span class="ticker">${esc(r.t)}</span><span class="sub">${esc(r.n)}</span></td>
        <td>${esc(r.acc)}</td>
        <td><span class="cls-dot" style="background:${cm.hex}"></span>${cm.label}</td>
        <td class="n">${r.c === 'cash' ? '—' : num(r.q)}</td>
        <td class="n">${r.c === 'cash' ? '—' : `${num(r.p, 2)} <span class="muted">${esc(r.m)}</span>`}</td>
        <td class="n ${tone(r.chg)}">${pct(r.chg, 1)}</td>
        <td class="n">${money(r[ccy], ccy)}</td>
        <td class="n">${sharePct(r.share)}</td></tr>`;
    }).join('') || `<tr><td colspan="${cols.length}" class="muted">Sin resultados</td></tr>`;
    const sum = list.reduce((s, r) => s + r[ccy], 0);
    tfoot.innerHTML = `<tr><td colspan="6">Total${limit && list.length > limit ? ` (top ${limit} de ${list.length})` : ''}</td><td class="n">${money(sum, ccy)}</td><td class="n">${sharePct(sum / total)}</td></tr>`;
    el.querySelectorAll('th').forEach((th) => { th.classList.toggle('sorted', th.dataset.k === sortKey); th.classList.toggle('asc', th.dataset.k === sortKey && asc); });
    const cnt = el.querySelector('.pos-count'); if (cnt) cnt.textContent = `${list.length} posiciones`;
  }
  el.querySelectorAll('th').forEach((th) => th.addEventListener('click', () => {
    if (sortKey === th.dataset.k) asc = !asc; else { sortKey = th.dataset.k; asc = ['t', 'acc', 'c'].includes(sortKey); }
    draw();
  }));
  el.querySelector('.pos-search')?.addEventListener('input', (e) => { q = e.target.value; draw(); });
  draw();
}

export function allocList(groups, ccy) {
  return `<div class="alloc-list">${groups.map((g) => `
    <div class="alloc-row"><span class="swatch" style="background:${g.color}"></span><span>${esc(g.label)}</span>
      <span class="num">${money(g.value, ccy)}</span><span class="num muted" style="text-align:right">${sharePct(g.share)}</span>
      <div class="bar-track"><div class="bar-fill" style="width:${(g.share * 100).toFixed(1)}%;background:${g.color}"></div></div></div>`).join('')}</div>`;
}

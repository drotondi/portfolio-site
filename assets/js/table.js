// Tabla de posiciones: ordenable, con buscador y (opcional) agrupada por cuenta con filas colapsables.
import { money, num, pct, sharePct, tone, esc } from './format.js?v=202612020103';
import { CLASS_META } from './metrics.js?v=202612020103';

// En pantallas chicas las columnas .opt se ocultan: los colspan tienen que contar solo las visibles
const NARROW = window.matchMedia('screen and (max-width: 960px)');

/**
 * opts.grouped   agrupa por cuenta (filas de cabecera clickeables)
 * opts.open      Set con las cuentas abiertas (se conserva entre renders); vacío = todo colapsado
 * opts.accRet    {cuentaId: rendimiento del período} para la cabecera de grupo
 */
export function positionsTable(el, { data, positions, ccy, changes, search = true, grouped = false, open = new Set(), accRet = {}, title = 'Posiciones' }) {
  const accName = Object.fromEntries(data.accounts.map((a) => [a.id, a.name]));
  const total = positions.reduce((s, p) => s + p[ccy], 0) || 1;
  const rows = positions.map((p) => ({ ...p, acc: accName[p.a] ?? p.a, share: p[ccy] / total, chg: changes.get(`${p.a}|${p.t}`) ?? null }));
  const cols = [
    { k: 't', label: 'Activo' }, ...(grouped ? [] : [{ k: 'acc', label: 'Cuenta', opt: 1 }]), { k: 'c', label: 'Clase', opt: 1 },
    { k: 'q', label: 'Cantidad', n: 1, opt: 1 }, { k: 'p', label: 'Precio', n: 1, opt: 1 }, { k: 'chg', label: 'Var.', n: 1 },
    { k: ccy, label: `Valor ${ccy.toUpperCase()}`, n: 1 }, { k: 'share', label: '% cartera', n: 1 },
  ];
  let sortKey = ccy, asc = false, q = '';
  // colores resueltos una vez (respetan el tema/paleta vigente al crear la tabla, también al reordenar)
  const meta = Object.fromEntries(rows.map((r) => [r.c, CLASS_META[r.c] || CLASS_META.otro]));

  el.innerHTML = `${search ? `<div class="panel-head"><span class="panel-title">${title}</span><span class="muted pos-count"></span><span class="spacer"></span>
      ${grouped ? '<div class="table-tools no-print"><button class="link-btn" data-all="open">Expandir todo</button><button class="link-btn" data-all="close">Colapsar todo</button></div>' : ''}
      <input type="search" placeholder="Buscar activo o cuenta…" class="pos-search"></div>` : ''}
    <div class="table-wrap"><table><thead><tr>${cols.map((c) => `<th class="sortable ${c.n ? 'n' : ''} ${c.opt ? 'opt' : ''}" data-k="${c.k}">${c.label}</th>`).join('')}</tr></thead><tbody></tbody><tfoot></tfoot></table></div>`;
  const tbody = el.querySelector('tbody'), tfoot = el.querySelector('tfoot');

  const cmp = (a, b) => {
    const x = a[sortKey], y = b[sortKey];
    if (x == null) return 1; if (y == null) return -1;
    return (typeof x === 'string' ? x.localeCompare(y) : x - y) * (asc ? 1 : -1);
  };
  const rowHtml = (r, child) => {
    const cm = meta[r.c];
    return `<tr class="${child ? 'child' : ''}">
      <td><span class="ticker">${esc(r.t)}</span><span class="sub">${esc(r.n)}</span>${grouped ? '' : `<span class="sub only-mobile">${esc(r.acc)}</span>`}</td>
      ${grouped ? '' : `<td class="opt">${esc(r.acc)}</td>`}
      <td class="opt"><span class="cls-dot" style="background:${cm.hex}"></span>${cm.label}</td>
      <td class="n opt">${r.c === 'cash' ? '—' : num(r.q)}</td>
      <td class="n opt">${r.c === 'cash' ? '—' : `${num(r.p, 2)} <span class="muted">${esc(r.m)}</span>`}</td>
      <td class="n ${tone(r.chg)}">${pct(r.chg, 1)}</td>
      <td class="n">${money(r[ccy], ccy)}</td>
      <td class="n">${sharePct(r.share)}</td></tr>`;
  };

  function draw() {
    const term = q.toLowerCase();
    const list = rows.filter((r) => !term || `${r.t} ${r.n} ${r.acc}`.toLowerCase().includes(term)).sort(cmp);
    if (!grouped) {
      tbody.innerHTML = list.map((r) => rowHtml(r, false)).join('') || `<tr><td colspan="${cols.length}" class="muted">Sin resultados</td></tr>`;
    } else {
      const groups = new Map();
      for (const r of list) { if (!groups.has(r.a)) groups.set(r.a, []); groups.get(r.a).push(r); }
      const ordered = [...groups.entries()].map(([a, items]) => ({ a, items, value: items.reduce((s, r) => s + r[ccy], 0) }))
        .sort((x, y) => (['t', 'c'].includes(sortKey)
          ? (accName[x.a] ?? x.a).localeCompare(accName[y.a] ?? y.a) * (asc ? 1 : -1)
          : y.value - x.value));
      tbody.innerHTML = ordered.map(({ a, items, value }) => {
        const isOpen = term ? true : open.has(a);
        const r = accRet[a];
        return `<tr class="group ${isOpen ? 'open' : ''}" data-acc="${esc(a)}" tabindex="0" aria-expanded="${isOpen}">
            <td colspan="${NARROW.matches ? 1 : 4}" class="grp-name"><span class="chev">▸</span>${esc(accName[a] ?? a)}<span class="count">${items.length} ${items.length === 1 ? 'posición' : 'posiciones'}</span></td>
            <td class="n ${tone(r)}" title="Rendimiento de la cuenta en el período (TWR)">${r == null ? '' : pct(r, 1)}</td>
            <td class="n">${money(value, ccy)}</td><td class="n">${sharePct(value / total)}</td></tr>`
          + (isOpen ? items.map((x) => rowHtml(x, true)).join('') : '');
      }).join('') || `<tr><td colspan="${cols.length}" class="muted">Sin resultados</td></tr>`;
    }
    const sum = list.reduce((s, r) => s + r[ccy], 0);
    const visible = NARROW.matches ? cols.filter((c) => !c.opt).length : cols.length;
    tfoot.innerHTML = `<tr><td colspan="${visible - 2}" class="grp-name">Total</td><td class="n">${money(sum, ccy)}</td><td class="n">${sharePct(sum / total)}</td></tr>`;
    el.querySelectorAll('th').forEach((th) => { th.classList.toggle('sorted', th.dataset.k === sortKey); th.classList.toggle('asc', th.dataset.k === sortKey && asc); });
    const cnt = el.querySelector('.pos-count');
    if (cnt) cnt.textContent = grouped ? `${new Set(list.map((r) => r.a)).size} cuentas · ${list.length} posiciones` : `${list.length} posiciones`;
  }

  const toggle = (tr) => { const a = tr.dataset.acc; open.has(a) ? open.delete(a) : open.add(a); draw(); };
  tbody.addEventListener('click', (e) => { const tr = e.target.closest('tr.group'); if (tr) toggle(tr); });
  tbody.addEventListener('keydown', (e) => { const tr = e.target.closest('tr.group'); if (tr && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); toggle(tr); } });
  el.querySelectorAll('[data-all]').forEach((b) => b.addEventListener('click', () => {
    open.clear(); if (b.dataset.all === 'open') rows.forEach((r) => open.add(r.a)); draw();
  }));
  el.querySelectorAll('th').forEach((th) => th.addEventListener('click', () => {
    if (sortKey === th.dataset.k) asc = !asc; else { sortKey = th.dataset.k; asc = ['t', 'acc', 'c'].includes(sortKey); }
    draw();
  }));
  el.querySelector('.pos-search')?.addEventListener('input', (e) => { q = e.target.value; draw(); });
  // al rotar el teléfono o cambiar el ancho, recalcular los colspan (y soltar el listener si la tabla ya no está)
  const onResize = () => (el.isConnected ? draw() : NARROW.removeEventListener('change', onResize));
  NARROW.addEventListener('change', onResize);
  draw();
}

export function allocList(groups, ccy) {
  return `<div class="alloc-list">${groups.map((g) => `
    <div class="alloc-row"><span class="swatch" style="background:${g.color}"></span><span>${esc(g.label)}</span>
      <span class="num">${money(g.value, ccy)}</span><span class="num muted" style="text-align:right">${sharePct(g.share)}</span>
      <div class="bar-track"><div class="bar-fill" style="width:${(g.share * 100).toFixed(1)}%;background:${g.color}"></div></div></div>`).join('')}</div>`;
}

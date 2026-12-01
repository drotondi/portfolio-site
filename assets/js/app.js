import { loadData } from './crypto.js';
import { esc, monthLabel } from './format.js';
import * as dashboard from './views/dashboard.js';
import * as accounts from './views/accounts.js';
import * as report from './views/report.js';

const VIEWS = { resumen: dashboard, cuentas: accounts, reporte: report };
const KEY = 'portfolio.pw';
const $ = (s) => document.querySelector(s);
const state = { data: null, idx: 0, ccy: localStorage.getItem('portfolio.ccy') || 'usd', ui: {}, cleanups: [] };

async function unlock(password, remember) {
  const data = await loadData(password);
  if (remember) sessionStorage.setItem(KEY, password);
  state.data = data;
  state.idx = data.months.length - 1;
  $('#login').hidden = true;
  $('#app').hidden = false;
  $('#month-select').innerHTML = data.months.map((m, i) => `<option value="${i}">${monthLabel(m.month)}</option>`).reverse().join('');
  $('#month-select').value = state.idx;
  $('#footer').textContent = `Datos actualizados ${new Date(data.generated_at).toLocaleString('es-AR')} · ${data.accounts.length} cuentas · ${data.months.length} meses`;
  render();
}

function lock() {
  sessionStorage.removeItem(KEY);
  state.cleanups.forEach((f) => f());
  state.data = null;
  $('#view').innerHTML = '';
  $('#app').hidden = true;
  $('#login').hidden = false;
  $('#password').value = '';
  $('#password').focus();
}

function route() {
  const name = location.hash.replace(/^#\/?/, '').split('/')[0];
  return VIEWS[name] ? name : 'resumen';
}

function render() {
  if (!state.data) return;
  state.cleanups.forEach((f) => { try { f(); } catch { /* ignore */ } });
  const name = route();
  document.querySelectorAll('#tabs a').forEach((a) => a.classList.toggle('active', a.dataset.route === name));
  document.querySelectorAll('#ccy-toggle button').forEach((b) => b.classList.toggle('active', b.dataset.ccy === state.ccy));
  const m = state.data.months[state.idx];
  const stale = Object.entries(m.accounts).filter(([, s]) => s.stale).map(([id]) => state.data.accounts.find((a) => a.id === id)?.name ?? id);
  $('#warnings').hidden = !stale.length;
  $('#warnings').innerHTML = stale.length ? `⚠ Falta el extracto de ${monthLabel(m.month).toLowerCase()} para: <b>${stale.map(esc).join(', ')}</b>. Se muestran los saldos del mes anterior.` : '';
  const view = $('#view');
  view.innerHTML = '';
  state.cleanups = VIEWS[name].render(view, { data: state.data, idx: state.idx, ccy: state.ccy, ui: state.ui }) || [];
}

$('#login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('#login-btn');
  btn.disabled = true; btn.textContent = 'Descifrando…'; $('#login-error').textContent = '';
  try {
    await unlock($('#password').value, $('#remember').checked);
  } catch (err) {
    $('#login-error').textContent = err.message;
  } finally {
    btn.disabled = false; btn.textContent = 'Desbloquear';
  }
});
$('#lock-btn').addEventListener('click', lock);
$('#month-select').addEventListener('change', (e) => { state.idx = Number(e.target.value); render(); });
$('#ccy-toggle').addEventListener('click', (e) => {
  const c = e.target.dataset.ccy; if (!c) return;
  state.ccy = c; localStorage.setItem('portfolio.ccy', c); render();
});
window.addEventListener('hashchange', render);

const saved = sessionStorage.getItem(KEY);
if (saved) unlock(saved, true).catch(() => sessionStorage.removeItem(KEY));

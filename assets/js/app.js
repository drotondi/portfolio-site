import { loadData, fetchFingerprint, currentFingerprint } from './crypto.js?v=202612020103';
import { esc, monthLabel } from './format.js?v=202612020103';
import { setTheme, syncThemeColor } from './theme.js?v=202612020103';
import { forgetToken, loadToken, runConsolidation, saveToken } from './consolidate.js?v=202612020103';
import * as dashboard from './views/dashboard.js?v=202612020103';
import * as accounts from './views/accounts.js?v=202612020103';
import * as report from './views/report.js?v=202612020103';
import * as aportes from './views/aportes.js?v=202612020103';

const VIEWS = { resumen: dashboard, cuentas: accounts, reporte: report, aportes };
const KEY = 'portfolio.pw';
const $ = (s) => document.querySelector(s);
const state = { data: null, password: null, idx: 0, ccy: localStorage.getItem('portfolio.ccy') || 'usd', ui: {}, cleanups: [], job: false };

async function unlock(password, remember) {
  const data = await loadData(password);
  if (remember) sessionStorage.setItem(KEY, password);
  state.password = password;
  setData(data);
  $('#login').hidden = true;
  $('#app').hidden = false;
  render();
}

function setData(data) {
  state.data = data;
  state.idx = data.months.length - 1; // siempre el último corte cargado
  fillCutoff();
  const n = data.months.length;
  $('#footer').innerHTML = `Datos actualizados ${new Date(data.generated_at).toLocaleString('es-AR')} · ${data.accounts.length} cuentas · ${n} ${n === 1 ? 'período' : 'períodos'}<br>Gráficos: <a href="https://www.tradingview.com/" target="_blank" rel="noopener">TradingView Lightweight Charts</a> y Apache ECharts`;
}

// Selector de corte en dos pasos: año (todos los años con extractos) y mes (solo los meses cargados de ese año)
const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
function fillCutoff() {
  const months = state.data.months;
  const year = months[state.idx].month.slice(0, 4);
  const years = [...new Set(months.map((m) => m.month.slice(0, 4)))].reverse();
  $('#year-select').innerHTML = years.map((y) => `<option value="${y}">${y}</option>`).join('');
  $('#year-select').value = year;
  $('#month-select').innerHTML = months.map((m, i) => ({ m, i })).filter(({ m }) => m.month.startsWith(year)).reverse()
    .map(({ m, i }) => `<option value="${i}">${MESES[Number(m.month.slice(5, 7)) - 1]}</option>`).join('');
  $('#month-select').value = state.idx;
}

function lock() {
  sessionStorage.removeItem(KEY);
  state.cleanups.forEach((f) => f());
  state.data = null; state.password = null;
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
  // Aportes no depende del corte: se oculta el selector y el aviso de extractos faltantes
  const perCutoff = name !== 'aportes';
  document.querySelector('.select-wrap').style.visibility = perCutoff ? '' : 'hidden';
  const m = state.data.months[state.idx];
  const stale = !perCutoff ? [] : Object.entries(m.accounts).filter(([, s]) => s.stale).map(([id]) => state.data.accounts.find((a) => a.id === id)?.name ?? id);
  $('#warnings').hidden = !stale.length;
  $('#warnings').innerHTML = stale.length ? `⚠ Falta el extracto de ${monthLabel(m.month).toLowerCase()} para: <b>${stale.map(esc).join(', ')}</b>. Se muestran los saldos del período anterior, congelados en USD.` : '';
  const view = $('#view');
  view.innerHTML = '';
  state.cleanups = VIEWS[name].render(view, { data: state.data, idx: state.idx, ccy: state.ccy, ui: state.ui, actions }) || [];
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
$('#year-select').addEventListener('change', (e) => {
  // al cambiar de año se va al último corte cargado de ese año
  const months = state.data.months;
  for (let i = months.length - 1; i >= 0; i--) if (months[i].month.startsWith(e.target.value)) { state.idx = i; break; }
  fillCutoff(); render();
});
$('#ccy-toggle').addEventListener('click', (e) => {
  const c = e.target.dataset.ccy; if (!c) return;
  state.ccy = c; localStorage.setItem('portfolio.ccy', c); render();
});
window.addEventListener('hashchange', render);

// ----- Tema claro / oscuro -----
document.querySelectorAll('[data-action="theme"]').forEach((b) => b.addEventListener('click', () => {
  setTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light');
  render(); // los gráficos se redibujan con los colores del tema
}));

// ----- Consolidar ahora -----
const STEPS = [['send', 'Enviando pedido a GitHub'], ['queue', 'En cola'], ['build', 'Procesando extractos y validando totales'],
  ['publish', 'Publicando en el sitio'], ['reload', 'Actualizando el dashboard']];

function tokenModal(error = '') {
  return new Promise((resolve) => {
    const back = document.createElement('div');
    back.className = 'modal-back';
    back.innerHTML = `<form class="modal" autocomplete="off">
      <h3>Conectar con GitHub</h3>
      <p>Para consolidar desde acá, el sitio necesita un token que solo pueda <b>ejecutar la Action</b> del repo de datos. Se guarda en este navegador, cifrado con tu contraseña del dashboard.</p>
      <ol>
        <li>GitHub → Settings → Developer settings → <b>Fine-grained tokens</b> → Generate new token.</li>
        <li>Repository access: <b>Only select repositories</b> → <code>${esc(state.data.source.repo)}</code>.</li>
        <li>Permissions → Repository → <b>Actions: Read and write</b>. Nada más.</li>
      </ol>
      <input type="password" name="token" placeholder="github_pat_…" required>
      <p class="error">${esc(error)}</p>
      <div class="row"><button type="button" class="btn" data-x>Cancelar</button><button class="btn btn-primary">Guardar y consolidar</button></div>
    </form>`;
    document.body.append(back);
    back.querySelector('input').focus();
    const close = (v) => { back.remove(); resolve(v); };
    back.querySelector('[data-x]').onclick = () => close(null);
    back.addEventListener('click', (e) => { if (e.target === back) close(null); });
    back.querySelector('form').onsubmit = (e) => { e.preventDefault(); close(back.querySelector('input').value.trim()); };
  });
}

function jobPanel(title = 'Consolidación', sendLabel = null) {
  const el = document.createElement('div');
  el.className = 'job';
  el.setAttribute('role', 'status');
  const steps = STEPS.map(([id, label]) => [id, id === 'send' && sendLabel ? sendLabel : label]);
  el.innerHTML = `<div class="job-head">${esc(title)}<span class="spacer"></span><button class="link-btn" data-close hidden>Cerrar</button></div>
    <ul class="job-steps">${steps.map(([id, label]) => `<li data-step="${id}"><span class="dot"></span>${label}</li>`).join('')}</ul>
    <p class="error" style="margin:0"></p>`;
  document.body.append(el);
  el.querySelector('[data-close]').onclick = () => el.remove();
  return {
    step(id, st, extra) {
      const li = el.querySelector(`[data-step="${id}"]`);
      li.className = st;
      if (extra?.note) li.lastChild.textContent = extra.note;
      if (extra?.url) li.insertAdjacentHTML('beforeend', ` · <a class="link-btn" href="${extra.url}" target="_blank" rel="noopener">ver log</a>`);
    },
    finish(msg, ok) {
      el.querySelector('[data-close]').hidden = false;
      el.querySelector('.error').textContent = ok ? '' : msg;
      if (ok) { el.querySelector('.job-head').firstChild.textContent = 'Datos actualizados ✓'; setTimeout(() => el.remove(), 6000); }
    },
  };
}

/**
 * Corre la Action (consolidar, o registrar movimientos y consolidar). Devuelve true si terminó bien.
 * job = { inputs?, title?, sendLabel? }
 */
async function runJob(job = {}) {
  if (state.job || !state.data) return false;
  if (!state.data.source) {
    alert('Esta función se habilita después de la próxima consolidación automática (la Action agrega la configuración a los datos cifrados).');
    return false;
  }
  let token = await loadToken(state.password), error = '';
  for (;;) {
    if (!token) {
      token = await tokenModal(error);
      if (!token) return false;
      await saveToken(token, state.password);
    }
    state.job = true;
    $('#consolidate-btn').classList.add('spin');
    const panel = jobPanel(job.title, job.sendLabel);
    try {
      await runConsolidation({ source: state.data.source, token, currentFingerprint, fetchFingerprint, onStep: panel.step, inputs: job.inputs || null });
      panel.step('reload', 'active');
      setData(await loadData(state.password));
      render();
      panel.step('reload', 'done');
      panel.finish('', true);
      return true;
    } catch (err) {
      panel.finish(err.message, false);
      if (err.status === 401 || err.status === 403 || err.status === 404) {
        forgetToken(); token = null; error = err.message;
        document.querySelector('.job')?.remove();
        continue; // pedir un token nuevo
      }
      return false;
    } finally {
      state.job = false;
      $('#consolidate-btn').classList.remove('spin');
    }
  }
}
$('#consolidate-btn').addEventListener('click', () => runJob());

/** Registrar o eliminar aportes/retiros desde la página (los usa la vista Aportes) */
const actions = {
  saveCashflows: (accion, movimientos) => runJob({
    inputs: { accion, movimientos: JSON.stringify(movimientos) },
    title: accion === 'agregar' ? `Registrando ${movimientos.length} movimiento(s)` : 'Eliminando movimiento',
    sendLabel: 'Enviando movimientos a GitHub',
  }),
  busy: () => state.job,
};

syncThemeColor();
const saved = sessionStorage.getItem(KEY);
if (saved) unlock(saved, true).catch(() => sessionStorage.removeItem(KEY));

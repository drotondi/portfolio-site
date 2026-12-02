// Botón "Consolidar ahora": dispara la GitHub Action del repo privado y sigue su avance.
// El token (fine-grained, solo Actions sobre el repo privado) se guarda en este navegador
// cifrado con la contraseña del dashboard. El nombre del repo viaja dentro de data.enc.
const API = 'https://api.github.com';
const KEY = 'portfolio.gh';
const b64 = (u8) => btoa(String.fromCharCode(...u8));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function key(password, salt) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 210000, hash: 'SHA-256' }, base,
    { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function saveToken(token, password) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(password, salt), new TextEncoder().encode(token));
  localStorage.setItem(KEY, JSON.stringify({ salt: b64(salt), iv: b64(iv), ct: b64(new Uint8Array(ct)) }));
}

export async function loadToken(password) {
  const raw = localStorage.getItem(KEY);
  if (!raw) return null;
  try {
    const e = JSON.parse(raw);
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(e.iv) }, await key(password, unb64(e.salt)), unb64(e.ct));
    return new TextDecoder().decode(pt);
  } catch { return null; }
}
export const forgetToken = () => localStorage.removeItem(KEY);

class GhError extends Error { constructor(msg, status) { super(msg); this.status = status; } }

async function gh(path, token, init = {}) {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28', ...(init.headers || {}) },
  });
  if (res.status === 401) throw new GhError('El token no es válido o expiró.', 401);
  if (res.status === 403 || res.status === 404) throw new GhError('El token no tiene permiso de Actions sobre el repositorio de datos.', res.status);
  if (!res.ok) throw new GhError(`GitHub respondió ${res.status}`, res.status);
  return res.status === 204 ? null : res.json();
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Corre la consolidación de punta a punta. onStep(stepId, state, extra) informa el avance:
 * steps: send → queue → build → publish → reload
 */
/** Corrida ya en curso o en cola (ej. la que disparó la subida de un PDF) */
async function activeRun(repo, workflow, token) {
  for (const status of ['in_progress', 'queued']) {
    const { workflow_runs: runs } = await gh(`/repos/${repo}/actions/workflows/${workflow}/runs?status=${status}&per_page=5`, token);
    if (runs.length) return runs.sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  }
  return null;
}

/**
 * inputs (opcional): { accion: 'agregar'|'eliminar', movimientos: '<JSON>' } para registrar aportes/retiros.
 * Con inputs SIEMPRE se dispara una corrida nueva: una que ya esté en curso no trae esos movimientos
 * (la concurrencia de la Action la deja en cola).
 */
export async function runConsolidation({ source, token, currentFingerprint, fetchFingerprint, onStep, inputs = null }) {
  const { repo, workflow, branch } = source;
  const since = Date.now() - 5000;
  onStep('send', 'active');

  // Sin movimientos: si ya hay una consolidación corriendo, seguir esa en vez de lanzar otra
  let run = inputs ? null : await activeRun(repo, workflow, token);
  if (run) {
    onStep('send', 'done', { note: 'Ya había una consolidación en curso: sigo esa' });
  } else {
    await gh(`/repos/${repo}/actions/workflows/${workflow}/dispatches`, token, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(inputs ? { ref: branch, inputs } : { ref: branch }),
    });
    onStep('send', 'done');
  }
  onStep('queue', 'active');

  // Buscar la corrida recién creada
  for (let i = 0; i < 30 && !run; i++) {
    await sleep(i ? 3000 : 1500);
    const { workflow_runs: runs } = await gh(`/repos/${repo}/actions/workflows/${workflow}/runs?event=workflow_dispatch&per_page=5`, token);
    run = runs.find((r) => new Date(r.created_at).getTime() >= since);
  }
  if (!run) throw new GhError('No apareció la corrida en GitHub Actions.');

  // Seguir la corrida
  while (run.status !== 'completed') {
    if (run.status === 'in_progress') { onStep('queue', 'done'); onStep('build', 'active'); }
    await sleep(4000);
    run = await gh(`/repos/${repo}/actions/runs/${run.id}`, token);
  }
  onStep('queue', 'done');
  if (run.conclusion !== 'success') {
    onStep('build', 'fail', { url: run.html_url });
    throw new GhError(inputs
      ? 'No se pudo registrar: la Action rechazó los movimientos o falló la consolidación. El log en GitHub dice el motivo.'
      : 'La consolidación falló. Revisá el log en GitHub (probablemente un extracto no cuadra).', 0);
  }
  onStep('build', 'done'); onStep('publish', 'active');

  // Esperar a que GitHub Pages sirva el data.enc nuevo. Si esta corrida no publicó porque llegaron
  // extractos nuevos mientras corría, los publica la corrida siguiente: se sigue esperando igual.
  for (let i = 0; i < 60; i++) {
    await sleep(8000);
    const fp = await fetchFingerprint().catch(() => null);
    if (fp && fp !== currentFingerprint) { onStep('publish', 'done'); return; }
  }
  throw new GhError('La Action terminó pero el sitio todavía no muestra los datos nuevos. Recargá en unos minutos.');
}

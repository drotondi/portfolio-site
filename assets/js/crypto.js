// Descifra data/data.enc (formato generado por portfolio-source/pipeline/encrypt.py).
// PBKDF2-SHA256 -> AES-256-GCM -> gunzip -> JSON. Todo ocurre en el navegador.
const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function decryptEnvelope(env, password) {
  if (env.v !== 1) throw new Error('Formato de datos no soportado');
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: b64(env.salt), iterations: env.iter, hash: env.hash || 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  let plain;
  try {
    plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(env.iv) }, key, b64(env.ct));
  } catch {
    throw new Error('Contraseña incorrecta');
  }
  const stream = new Blob([plain]).stream().pipeThrough(new DecompressionStream('gzip'));
  return JSON.parse(await new Response(stream).text());
}

async function fetchEnvelope() {
  const res = await fetch(`data/data.enc?t=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) throw new Error('No se encontraron datos publicados');
  return res.json();
}

/** Huella del archivo publicado (el IV cambia en cada consolidación): permite detectar datos nuevos sin descifrar */
export let currentFingerprint = null;
export const fetchFingerprint = async () => (await fetchEnvelope()).iv;

export async function loadData(password) {
  const env = await fetchEnvelope();
  const data = await decryptEnvelope(env, password);
  currentFingerprint = env.iv;
  return data;
}

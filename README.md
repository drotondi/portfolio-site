# portfolio-site

Dashboard de cartera consolidada, publicado con GitHub Pages.

Este repo es **público** pero no contiene datos legibles: `data/data.enc` está cifrado con AES-256-GCM
(clave derivada con PBKDF2-SHA256, 600.000 iteraciones). La página pide la contraseña y descifra
en el navegador; nada se envía a ningún servidor.

`data/data.enc` lo actualiza automáticamente una GitHub Action del repo privado de datos. No editar a mano.

## Vistas
- **Resumen**: patrimonio, rendimiento TWR (período / YTD / desde el inicio), evolución, asignación por clase / cuenta / moneda,
  posiciones **agrupadas por cuenta** (colapsadas; se abren con un clic, "Expandir todo", o buscando).
- **Cuentas**: saldo y rendimiento por cuenta.
- **Reporte**: vista imprimible del período elegido → *Descargar PDF* (A4).
- **Aportes**: estadística de capital inyectado. **+ Registrar** carga aportes/retiros y 🗑 elimina uno;
  la Action los guarda en el repo de datos y vuelve a consolidar (mismo token que ↻).

Los períodos son los cortes que se cargaron: si se saltea un mes, el siguiente se compara contra el último disponible.

## Controles
- **☀ / ☾** — modo claro / oscuro. Claro por defecto; la elección se recuerda en cada navegador.
- **↻ Consolidar ahora** — dispara la GitHub Action del repo de datos, muestra el avance y recarga el dashboard
  cuando el sitio publica los datos nuevos. La primera vez pide un *fine-grained token* con permiso
  **Actions: Read and write** solo sobre el repo de datos; queda guardado en ese navegador, cifrado con la contraseña
  del dashboard. El nombre del repo de datos viaja dentro de `data.enc` (cifrado), no en este código.

## Stack
HTML + CSS + JavaScript (módulos ES), sin build. Gráficos con
[TradingView Lightweight Charts](https://github.com/tradingview/lightweight-charts) (Apache-2.0) y
[Apache ECharts](https://echarts.apache.org) (Apache-2.0), incluidos en `assets/vendor/`.

Local: `python3 -m http.server` y abrir http://localhost:8000.

## Publicar cambios de código
Antes de cada commit que toque `index.html` o `assets/`, correr `python3 tools/set-version.py`.
Pone la misma marca `?v=` en todas las referencias a CSS/JS: así un navegador nunca mezcla el HTML
nuevo con CSS/JS viejos de su caché (GitHub Pages cachea ~10 min).

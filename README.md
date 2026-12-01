# portfolio-site

Dashboard de cartera consolidada, publicado con GitHub Pages.

Este repo es **público** pero no contiene datos legibles: `data/data.enc` está cifrado con AES-256-GCM
(clave derivada con PBKDF2-SHA256, 600.000 iteraciones). La página pide la contraseña y descifra
en el navegador; nada se envía a ningún servidor.

`data/data.enc` lo actualiza automáticamente una GitHub Action del repo privado de datos. No editar a mano.

## Vistas
- **Resumen**: patrimonio, rendimiento TWR (mes / YTD / desde el inicio), evolución, asignación por clase / cuenta / moneda, posiciones.
- **Cuentas**: saldo y rendimiento por cuenta.
- **Reporte mensual**: vista imprimible → *Descargar PDF* (A4).

## Stack
HTML + CSS + JavaScript (módulos ES), sin build. Gráficos con
[TradingView Lightweight Charts](https://github.com/tradingview/lightweight-charts) (Apache-2.0) y
[Apache ECharts](https://echarts.apache.org) (Apache-2.0), incluidos en `assets/vendor/`.

Local: `python3 -m http.server` y abrir http://localhost:8000.

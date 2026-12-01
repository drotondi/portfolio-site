#!/usr/bin/env python3
"""Marca de versión en todas las referencias a CSS/JS (cache busting).

GitHub Pages deja cachear los archivos ~10 min. Sin versión, un teléfono puede combinar el HTML nuevo con
el CSS/JS viejo y el sitio se ve roto. Con `?v=<versión>` en TODAS las referencias (index.html y cada
`import` entre módulos), cada publicación es un conjunto consistente.

Correr antes de cada commit que toque assets:  python3 tools/set-version.py
Importante: todas las importaciones de un mismo módulo deben llevar la MISMA versión (si no, el navegador
lo carga dos veces como módulos distintos) — por eso se reescriben todas juntas.
"""
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
version = sys.argv[1] if len(sys.argv) > 1 else datetime.now(timezone.utc).strftime("%Y%m%d%H%M")

IMPORT = re.compile(r"""(from\s+['"])(\.{1,2}/[^'"?]+\.js)(?:\?v=[^'"]*)?(['"])""")
HTML_REF = re.compile(r"""((?:href|src)=")((?:assets/[^"?]+\.(?:css|js))|manifest\.webmanifest)(?:\?v=[^"]*)?(")""")

changed = 0
for path in [*sorted((ROOT / "assets/js").rglob("*.js")), ROOT / "index.html"]:
    text = path.read_text(encoding="utf-8")
    rx = HTML_REF if path.suffix == ".html" else IMPORT
    new = rx.sub(lambda m: f"{m.group(1)}{m.group(2)}?v={version}{m.group(3)}", text)
    if new != text:
        path.write_text(new, encoding="utf-8")
        changed += 1
print(f"versión {version} aplicada en {changed} archivos")

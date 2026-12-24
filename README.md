# Agricola digital (Revised Edition, 1-6 jugadores) — PWA offline

- **Jugar:** `https://adriangil88-lang.github.io/Agricola/` (versión ligera, iPhone/iPad) y `.../Agricola/hq/` (máxima calidad, escritorio).
- **Sin conexión:** la primera vez que se abre, la app se instala en el dispositivo («Instalación completa»); después se juega contra la IA sin red.
- **Actualización automática:** cada build distinta genera un `sw.js` con versión nueva (hash del contenido). La app instalada la detecta al abrirla o volver a ella y muestra «Hay una versión nueva · Actualizar» (nunca recarga sola a mitad de partida).
- `source/`: motor (`src/`), IA, auditoría con oráculos (`tests/`, `tools/RULESAUDIT.md`), interfaz (`web/`). `python3 source/tools/mkpwa.py LITE.html HQ.html SALIDA` regenera esta carpeta de Pages.

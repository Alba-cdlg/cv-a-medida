# REGISTRO del equipo

Lo rellena el orquestador al cerrar cada tarea, con lo que ha pasado de verdad.

| Fecha | Tarea | Rondas Develop ↔ Testing | Fallos principales que detectó Testing |
|---|---|---|---|
| 2026-11-27 | 00.1 Vitest parcheado (3.2.7 → 4.1.12) | 1 | Ninguno. npm audit pasa de 5 a 2 vulnerabilidades (queda postcss vía Next, tarea 00.2). El lockfile se generó con npm 11 por un fallo `edgesOut` de npm 10; Testing comprobó que `npm ci` con npm 10 funciona. |
| 2026-11-27 | 00.2 postcss parcheado sin salir de Next 15 (`overrides` postcss ^8.5.34) | 1 | Ninguno. npm audit queda en 0 vulnerabilidades; next sigue en 15.5.29. |

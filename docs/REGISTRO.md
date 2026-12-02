# REGISTRO del equipo

Lo rellena el orquestador al cerrar cada tarea, con lo que ha pasado de verdad.

| Fecha | Tarea | Rondas Develop ↔ Testing | Fallos principales que detectó Testing |
|---|---|---|---|
| 2026-11-27 | 00.1 Vitest parcheado (3.2.7 → 4.1.12) | 1 | Ninguno. npm audit pasa de 5 a 2 vulnerabilidades (queda postcss vía Next, tarea 00.2). El lockfile se generó con npm 11 por un fallo `edgesOut` de npm 10; Testing comprobó que `npm ci` con npm 10 funciona. |
| 2026-11-27 | 00.2 postcss parcheado sin salir de Next 15 (`overrides` postcss ^8.5.34) | 1 | Ninguno. npm audit queda en 0 vulnerabilidades; next sigue en 15.5.29. |
| 2026-12-02 | 00.3 Supabase al día (`@supabase/ssr` 0.12.7, `supabase-js` 2.120.0) | 1 | Ninguno. El middleware se adapta a `setAll(cookies, headers)` con cabeceras anti-caché. Además `npm audit fix` sin `--force` sube `cross-spawn` a 7.1.2 por un aviso nuevo. Testing anota fallos anteriores a la tarea (cookies en redirecciones, `engines.node`), que pasan a la 00.4. |
| 2026-12-02 | 00.4 Middleware y versión de Node (cookies y cabeceras en redirecciones, `engines.node >=22`) | 1 | Ninguno. Se añaden 10 tests del middleware con Supabase simulado y `vitest.config.mts` (alias `@/`). Nota de Testing: el patrón `src/**/*.test.ts` no incluiría `*.test.tsx`; ampliarlo si se prueban componentes. |
| 2026-12-02 | A1 Perfil (tabla `perfiles` con RLS, página `/informacion`) | 1 | Ninguno. Testing no pudo ejecutar `schema.sql` en local (sin psql ni Docker); lo revisó a mano. Mejora pendiente: normalizar `\r\n` a `\n` en el resumen antes de validar, porque el navegador y el servidor cuentan distinto los saltos de línea. |
| 2026-12-02 | A1.1 Saltos de línea en el resumen (`texto()` normaliza `\r\n` y `\r` a `\n`) | 1 | Ninguno. Develop tuvo que ejecutar `npm ci` porque `node_modules` tenía 862 carpetas duplicadas con sufijo " 2" (probablemente iCloud) que rompían `tsc`; `package.json` y el lockfile no cambian. |
| 2026-12-02 | A2a Elementos: tabla `elementos` con RLS, alta y listado agrupado (primera mitad de la A2) | 1 | Ninguno. Notas que pasan a la A2b: `actualizado_en` no se actualiza solo (ni en `perfiles`) y el aviso `role="status"` se vuelve a montar con el formulario, así que puede no anunciarse. Testing no pudo ejecutar el SQL en local. |

# DIRECTRICES

Contrato de calidad del proyecto. **Develop** lo cumple en cada entrega y **Testing** lo
comprueba punto por punto. Una sola directriz incumplida = `RECHAZADO`.

## D1 · Todo compila y pasa

- `npm run check` termina sin errores (lint + `tsc --noEmit` + tests + `next build`).
- No se desactivan reglas de ESLint ni de TypeScript para que pase.

## D2 · Sin secretos en el repositorio

- Ninguna clave, URL de proyecto ni token escrito en el código.
- Variables de Supabase: solo en `src/lib/supabase/env.ts`. Variables de IA: solo en
  `src/lib/ia/env.ts`.
- `GEMINI_API_KEY` nunca lleva el prefijo `NEXT_PUBLIC_` ni se importa en un componente
  `"use client"`.
- `.env*.local` está en `.gitignore`; `.env.example` no tiene valores reales.
- Nunca se usa la clave `service_role` / `sb_secret_`.
- Comprobación (no debe devolver nada):
  `grep -rnE "eyJ[a-zA-Z0-9_-]{20,}|sb_secret_|sb_publishable_[A-Za-z0-9]|service_role|AIza[0-9A-Za-z_-]{20,}|[a-z0-9]{20}\.supabase\.co|NEXT_PUBLIC_GEMINI" src supabase .env.example`

## D3 · Seguridad de datos

- Todas las tablas de `supabase/schema.sql` tienen `enable row level security` y una
  política por operación (select, insert, update, delete) limitada a `auth.uid()`.
- Las relaciones entre tablas (por ejemplo, candidatura → versión) solo pueden apuntar a
  filas del mismo usuario (lo exige la política de insert/update).
- `schema.sql` se puede ejecutar varias veces sin error.
- Las rutas privadas se protegen en `src/middleware.ts` **y** en la página
  (sin usuario → `redirect("/login")`).

## D4 · Validación en el servidor

- Toda Server Action valida su entrada con `src/lib/validation.ts` antes de llamar a
  Supabase o a la IA (los ids, con `esUuid`).
- Los errores que ve la persona están en español y son comprensibles. Nunca se muestra
  `error.message` de Supabase ni de Gemini.
- Los límites de la validación coinciden con los `check` de `schema.sql`.

## D5 · Tests

- Cada función exportada de `src/lib/` (salvo `supabase/` e `ia/cliente.ts`) tiene tests.
- Cada función: al menos un caso válido, uno inválido y uno límite.
- Los tests nunca llaman a Gemini ni a Supabase de verdad.

## D6 · Código limpio

- Sin `any`, `@ts-ignore`, `@ts-expect-error` ni `eslint-disable`.
- Sin `console.log` en `src/`.
  Comprobación: `grep -rnE "console\.log|: any\b|as any\b|@ts-ignore|@ts-expect-error|eslint-disable" src`
  no debe devolver nada.
- Excepción expresa: en `src/lib/ia/` se permiten `console.error` y `console.warn` con el
  prefijo `[IA]` para registrar en los logs del servidor (también en producción) los fallos
  de la IA, siempre sin la clave, sin el prompt y sin datos de la persona (ver D10).
  Ningún otro `console.*` fuera de `src/lib/ia/`.
- Sin dependencias sin usar en `package.json`.
- `"use client"` solo en componentes con estado, efectos o eventos.

## D7 · Accesibilidad básica

- `<html lang="es">`.
- Cada `input`, `select` y `textarea` tiene `<label>` asociado.
- Botones con texto visible o `aria-label`.
- Errores de formulario con `role="alert"`; mensajes de éxito con `role="status"`.
- Foco visible (`:focus-visible`).
- Mientras la IA trabaja, el botón queda desactivado y se ve un texto de espera.

## D8 · Interfaz

- Textos en español de España; nada de "lorem ipsum".
- Se ve bien a 375 px sin scroll horizontal.
- Estado vacío con una frase que explique qué hacer.
- La vista de CV se imprime limpia (sin cabecera, navegación ni botones) con `@media print`.

## D9 · Criterio de aceptación

- La entrega cumple el criterio de aceptación de la tarea en `docs/PLAN.md`.

## D10 · Uso de la IA

- Solo `src/lib/ia/cliente.ts` llama a Gemini; se ejecuta solo en el servidor.
- **No inventar:** el prompt incluye solo datos de la persona (y la oferta, si la hay) y
  ordena expresamente no añadir experiencia, títulos, tecnologías, fechas ni resultados que
  no estén en ellos.
- La respuesta se pide en JSON y se valida en `src/lib/ia/respuestas.ts` antes de usarla.
  Si no es válida, se muestra un error amable y no se guarda nada.
- Comprobación de no-invención: toda propuesta que haga referencia a elementos guardados
  lo hace por su id, y `respuestas.ts` descarta ids que no existan (con test).
- La IA nunca guarda directamente: la persona ve la propuesta y pulsa "Guardar".
- Hay **límite diario por persona** (constante en `src/lib/ia/limite.ts`, por defecto 10)
  guardado en la base de datos. Al superarlo, mensaje claro y sin llamar a Gemini.
- Errores de cuota (429), tiempo agotado o falta de clave → mensaje en español
  ("La IA no está disponible ahora mismo, prueba más tarde"); la app sigue funcionando.
- **Tiempos:** presupuesto total de 50 s por llamada (`TIEMPO_MAXIMO_MS`), reintentos y
  respaldos incluidos, y un tope por modelo con `AbortController` (`topeDelModelo`): el
  principal 15 s si hay respaldos; cada respaldo, lo que queda repartido entre los que
  faltan, con un mínimo de 8 s (si no queda el mínimo, no se lanza). Agotar el tope de un
  modelo pasa al siguiente y se registra como `tiempo agotado (tope N s)`.
- Se pide razonamiento bajo (`generation_config.thinking_level: "low"`, junto al `seed`);
  si un modelo responde 400 hablando de «thinking», se repite sin él dentro de su tope.
- Lo que se envía a la IA no incluye teléfono ni dirección de la persona.
- **Registro de fallos:** todo camino que acaba en «La IA no está disponible ahora mismo» o
  en una respuesta descartada deja al menos una línea en el log del servidor, en cualquier
  entorno (no solo en desarrollo), con `console.error` (o `console.warn` para avisos que no
  impiden seguir) y el prefijo `[IA]`: modelo, código HTTP (o «tiempo agotado»/«error de
  red») y un mensaje recortado; la falta de variables, solo por su nombre. Nunca la clave
  (se tapa si aparece), el prompt, el contenido de la respuesta ni datos de la persona.
- Las rutas cuyas Server Actions llaman a Gemini exportan en su `page.tsx` un
  `maxDuration` (en segundos) válido para el plan de Vercel (60 en Hobby) y mayor que el
  presupuesto interno de 50 s.

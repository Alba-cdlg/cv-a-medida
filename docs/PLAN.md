# PLAN

Tareas en orden. El orquestador toma la primera sin marcar, la reparte y la marca `[x]`
cuando Testing da `APROBADO`. Base ya hecha: login, registro, cierre de sesión, panel vacío,
middleware y validación de acceso.

## Bloque 0 · Mantenimiento de dependencias

Punto de partida (2026-11-27): `npm run check` pasa; `npm audit` da 5 vulnerabilidades
(2 críticas, 1 alta, 2 moderadas). Prohibido `npm audit fix --force`. Se mantiene la pila
del proyecto: Next 15, ESLint 9, TypeScript 5, `@types/node` 22.

- [x] **00.1. Vitest parcheado.** Subir `vitest` de 3.2.7 a `^4.1.12` (corrige `vitest`,
  `@vitest/mocker` y `tinypool`). Adaptar configuración o tests si la v4 lo exige.
  *Acepta si:* `npm run check` pasa con los mismos tests y `npm audit` ya no muestra
  vitest, `@vitest/mocker` ni `tinypool`.

- [x] **00.2. postcss parcheado sin salir de Next 15.** Añadir en `package.json` un
  `overrides` que fuerce `postcss` ≥ 8.5.34 (Next 15.5.x trae 8.4.31). `next` sigue en 15.5.x.
  *Acepta si:* `npm ls postcss` solo muestra versiones parcheadas, `npm run check` pasa y
  `npm audit` da 0 vulnerabilidades.

- [x] **00.3. Supabase al día.** Subir `@supabase/ssr` a `^0.12` y `@supabase/supabase-js`
  a la última 2.x, adaptando `src/lib/supabase/` y el middleware si cambia la API.
  *Acepta si:* `npm run check` pasa, `npm audit` sigue en 0 y el login, el registro, el
  cierre de sesión y la protección de `/panel` siguen funcionando igual.

- [x] **00.4. Middleware y versión de Node.** (Detectado al revisar la 00.3; ya pasaba antes.)
  - En las redirecciones de `src/middleware.ts`, copiar a la respuesta de redirección las
    cookies renovadas por Supabase y las cabeceras anti-caché recibidas en `setAll`.
  - Conservar esas cabeceras aunque `setAll` se llame más de una vez en la misma petición
    (desde @supabase/ssr 0.12.6 solo llegan en la primera llamada).
  - Subir `engines.node` a `>=22` en `package.json` (`@supabase/supabase-js` lo exige).
  *Acepta si:* `npm run check` pasa, `npm audit` sigue en 0, una persona con sesión que
  entra en `/login` es redirigida a `/panel` y conserva las cookies renovadas, y sin sesión
  `/panel` sigue redirigiendo a `/login`.

## Bloque A · Mi información (sin IA)

- [x] **A1. Perfil.** Tabla `perfiles` (una fila por persona): nombre, titular, correo de
  contacto, teléfono, ubicación, resumen, enlaces (LinkedIn, GitHub, portfolio).
  Página `/informacion` con formulario para verlo y editarlo.
  *Acepta si:* guardo, recargo y los datos siguen ahí; otra cuenta no los ve.

- [x] **A1.1. Saltos de línea en el resumen.** (Detectado por Testing al revisar la A1.)
  El navegador cuenta cada salto de línea como 1 carácter para `maxLength`, pero llega al
  servidor como `\r\n` (2). Normalizar `\r\n` a `\n` en los textos del perfil antes de
  validar y guardar, para que un resumen que el formulario deja enviar no lo rechace el
  servidor por largo.
  *Acepta si:* un resumen de exactamente 2000 caracteres con varios párrafos se guarda sin
  error, se guarda con `\n`, y hay tests que lo cubren.

- [x] **A2. Elementos de la trayectoria.** Tabla `elementos` con tipo (experiencia,
  formación, curso, proyecto, aptitud), título, entidad, fecha de inicio y fin (fin vacía =
  actualidad), descripción, enlace y **etiquetas** (lista de textos libres).
  En `/informacion`: añadir, editar y borrar; listado agrupado por tipo y ordenado por fecha;
  filtro por etiqueta.
  *Acepta si:* puedo crear un curso con etiquetas "IA" y "Python" y filtrarlo por "IA".
  - [x] **A2a.** Tabla `elementos` con RLS, alta en `/informacion` y listado agrupado por tipo
    y ordenado por fecha, con sus etiquetas.
  - [x] **A2b.** Editar y borrar elementos y filtro por etiqueta. Incluye las notas de Testing
    en la A2a: actualizar `actualizado_en` al modificar (también en `perfiles`) y que el aviso
    de éxito lo anuncien los lectores de pantalla.

## Bloque B · Versiones del CV (sin IA)

- [x] **B1. Crear versión por etiquetas.** Tabla `versiones` con nombre, plantilla
  (clásica / moderna / ATS), etiquetas elegidas, resumen propio y lista ordenada de ids de
  elementos incluidos. Página `/versiones`: crear una versión eligiendo etiquetas (se
  preseleccionan los elementos que las tienen) y marcar o desmarcar elementos a mano.
  *Acepta si:* creo "Frontend junior" con la etiqueta "Web" y solo aparecen esos elementos.

- [x] **B2. Vista del CV y PDF.** `/versiones/[id]` muestra el CV con la plantilla elegida y
  un botón "Descargar PDF" que abre el diálogo de imprimir. Las tres plantillas caben en
  una página A4 con datos normales.
  Incluye las notas de Testing en la B1: si no hay resumen propio se usa el del perfil, y en
  `FormularioVersion` no perder lo escrito cuando un envío falla después de uno correcto
  (la `key` del editor vuelve a "nueva").
  *Acepta si:* al imprimir solo sale el CV, sin cabecera ni botones.

- [x] **B2.1. Imprimir sin fecha, título ni URL.** (Detectado por la persona al probar la B2.)
  El navegador añade en los márgenes la fecha, el título y la URL. Usar `@page { margin: 0 }`
  y poner los márgenes dentro del propio CV, para que no aparezcan nunca sin tocar nada en
  el diálogo de imprimir.
  *Acepta si:* al imprimir no salen fecha, título ni URL con las opciones por defecto del
  navegador, el CV conserva márgenes razonables y las tres plantillas caben en una A4.

- [x] **B3. Borrar versiones.** (Pedido por la persona tras probar la C2.6b.) En `/versiones`
  y en la vista de cada versión (`/versiones/[id]`), un botón «Borrar» con confirmación
  previa, como el de los elementos. Solo se pueden borrar las versiones propias (RLS). Tras
  borrar desde la vista, volver a `/versiones` con un aviso.
  *Acepta si:* puedo borrar una versión desde el listado y desde su vista, siempre con
  confirmación; una cuenta no puede borrar versiones de otra; hay tests de la acción.

## Interfaz

- [x] **UI1. Menú como pestañas de archivador.** (Pedido por la persona tras probar la C2.8.)
  La navegación de arriba (Panel, Mi información, Versiones y, cuando exista, Candidaturas)
  pasa a ser una fila de pestañas de archivador. La pestaña de la sección actual queda unida
  a la página, como en una carpeta de verdad: mismo fondo que el contenido, sin borde
  inferior y ligeramente más alta. Las demás quedan detrás, con un tono algo más oscuro.
  La sección activa se marca también en sus subpáginas (por ejemplo, `/versiones/nueva-con-ia`
  marca «Versiones») y lleva `aria-current="page"`. «Salir» no es una pestaña: queda como
  enlace aparte.
  *Acepta si:* la pestaña activa es la correcta en cada sección y sus subpáginas, con
  `aria-current="page"`; a 375 px se ve bien (si no caben, las pestañas se desplazan en
  horizontal); cumple las DIRECTRICES de accesibilidad y contraste (D7, D8); al imprimir el
  CV no salen las pestañas; hay tests de qué pestaña queda activa según la ruta.

## Bloque C · Inteligencia artificial

- [x] **C1. Base de IA.** `src/lib/ia/` (env, cliente, límite diario con tabla `usos_ia`,
  tratamiento de errores) siguiendo D10. Sin pantalla todavía.
  *Acepta si:* los tests cubren límite superado, respuesta no válida y error de cuota con
  la IA simulada.

- [x] **C1.1. Cliente de IA con la API de Interactions.** (Detectado por la persona al probar
  la C2: `generateContent` da 404 con los modelos actuales y hay 503 por alta demanda.)
  - `src/lib/ia/cliente.ts` usa `POST /v1beta/interactions` con el modelo de `GEMINI_MODEL`,
    pidiendo la respuesta en JSON.
  - Ante 503 y 429 reintenta como máximo 2 veces con una espera corta, sin pasar de 30 s en
    total; los reintentos cuentan como un solo uso del límite diario.
  - Si el modelo principal sigue fallando, prueba con `GEMINI_MODEL_RESPALDO`.
  - Solo en desarrollo, muestra en la terminal del servidor el código y el mensaje del
    error, nunca la clave.
  - Actualizar `.env.example` y los tests con la IA simulada.
  *Acepta si:* los tests cubren la petición a Interactions, la lectura de la respuesta,
  los reintentos, el respaldo, el tope de 30 s, un solo uso por petición y que el registro
  en desarrollo no incluye la clave.

- [x] **C2. Adaptar a una oferta.** En `/versiones/nueva-con-ia`: pego el texto de una
  oferta → la IA propone nombre de versión, resumen adaptado, elementos a incluir (por id) y
  orden, y una lista de palabras clave de la oferta que **no** aparecen en mi información
  (para que yo decida, nunca para añadirlas). Reviso, cambio lo que quiera y guardo como
  versión normal.
  *Acepta si:* la propuesta solo usa elementos que existen y puedo editarla antes de guardar.

- [x] **C2.1. No guardar dos veces la misma propuesta.** (Detectado por Testing al revisar la C2.)
  Tras guardar en `/versiones/nueva-con-ia`, el formulario vuelve a salir relleno con la
  propuesta y es fácil guardarla dos veces sin querer. Al guardar, mostrar el aviso con el
  enlace «Ver el CV» y ocultar la propuesta (o dejar claro que ya está guardada).
  *Acepta si:* después de guardar no se puede volver a guardar la misma propuesta con un clic.

- [x] **C2.2. Niveles en las palabras clave.** (Detectado por la persona al probar la C2.)
  La IA marcó «Inglés B1» como palabra clave que falta aunque la persona tiene «Inglés B2».
  Un nivel igual o superior al pedido cuenta como cubierto. Ajustar el prompt.
  *Acepta si:* el prompt lo indica expresamente y hay un test que lo cubre.

- [x] **C2.3. Separar etiquetas con claridad.** (Detectado por la persona al probar la C2.)
  No queda claro cómo se separan las etiquetas y se crearon etiquetas como «Datos y Web» o
  «Web y React». El campo explica cómo separarlas y muestra una vista previa de cada
  etiqueta antes de guardar.
  *Acepta si:* al escribir varias etiquetas veo cada una por separado antes de guardar y
  el texto de ayuda dice cómo separarlas.

- [x] **C2.4. Selección coherente y explicada.** (Detectado por la persona al probar la C2:
  con la misma oferta, una vez la IA eligió solo lo relevante y otra lo incluyó todo, también
  «Atención al cliente» y «Grado en Pedagogía».)
  - El prompt pide incluir solo los elementos relevantes para la oferta.
  - Para cada elemento propuesto, la IA devuelve una frase breve de por qué lo incluye; se
    valida en `respuestas.ts` y se muestra en la propuesta.
  - Configuración que dé respuestas más estables entre ejecuciones (por ejemplo,
    temperatura baja), confirmando en la documentación de Interactions qué campo usar.
  *Acepta si:* hay tests con la IA simulada que comprueban que los motivos se validan
  (se descartan los de ids inexistentes) y se muestran.

- [x] **C2.5. Esquema que acepten los dos modelos.** (Detectado por la persona al probar la
  C2.4: `gemini-3.8-flash` da 503 y `gemini-3.5-flash-lite` responde 400 «The specified schema
  produces a constraint that has too many states for serving»; ante un 400 no se prueba el
  respaldo.)
  - Esquema JSON más simple: sin enums de ids ni de textos largos, sin límites de longitud en
    arrays y con nombres de propiedades cortos. Los ids van como texto libre (`respuestas.ts`
    ya descarta los que no existen).
  - Ante un 400 de esquema: reintentar una vez el mismo modelo pidiendo JSON sin esquema; si
    falla, pasar al modelo de respaldo (también sin esquema si hace falta). Siempre se valida
    con `respuestas.ts` y todo cuenta como un solo uso del límite diario.
  - Notas de Testing en la C2.4: prefijo «Por qué lo propone la IA:» también en «Orden en el
    CV» y borrar `filtrarIdsExistentes`, que ya no se usa.
  *Acepta si:* hay tests con la IA simulada para 400 de esquema → reintento sin esquema,
  400 de esquema que persiste → respaldo, y 503 en el principal → respaldo.

- [x] **C2.6. Adaptación real a la oferta.** (Detectado por la persona al probar la C2.5 con
  Gemini real.)
  - [x] **C2.6a. Titular y resumen adaptados.** En los CV generados el «Perfil» era idéntico
    al resumen del perfil y el titular no cambiaba, incluso para una oferta de formadora. La
    IA propone un resumen y un titular adaptados a la oferta usando solo lo que existe en los
    datos de la persona (reordenar y destacar, sin inventar). Los dos se pueden editar antes
    de guardar. La versión guarda titular propio (columna nueva en `versiones`, `schema.sql`);
    si no lo hay, se usa el del perfil.
    *Acepta si:* con la IA simulada, la propuesta trae titular y resumen, se validan, se
    precargan en el formulario editable y el CV muestra los de la versión.
  - [x] **C2.6b. Selección y orden.** Con una oferta que pide «prototipos en Figma» quedó
    fuera el curso «Diseño de interfaces con Figma», y con otra que pide «uso práctico de
    herramientas de IA» quedó fuera «IA aplicada: agentes con Claude Code». Excluir lo que no
    tiene relación, pero incluir siempre lo que coincide con algo que la oferta nombra
    expresamente. En las aptitudes, primero las técnicas relacionadas con la oferta y los
    idiomas al final. Añadir el test del tope de 30 s en el camino «400 de esquema → sin
    esquema → respaldo» (nota de Testing en la C2.5).
    *Acepta si:* hay tests con la IA simulada para el criterio de selección y el orden de
    aptitudes, y el test del tope de 30 s.

- [x] **C2.7. Coincidencias solo con lo que cuenta.** (Detectado por la persona al probar la
  C2.6b con Gemini real y una oferta larga con «Ofrecemos» y cláusula de protección de datos.)
  - La comprobación fija (`completarConLaOferta`) mira solo los **títulos** de los elementos,
    no las etiquetas: entraron «Python para análisis de datos» y la aptitud «Python» por la
    etiqueta «IA» frente a «herramientas de IA generativa».
  - La IA y la comprobación fija ignoran los apartados de beneficios («Ofrecemos», «Qué
    ofrecemos», «Beneficios») y la cláusula de protección de datos / RGPD: en una ejecución
    entró «Formadora de competencias digitales», posiblemente por «Plan de formación».
  - El resumen solo afirma hechos de la información de la persona: puede orientarse a la
    oferta, pero no atribuirle sus funciones ni sus requisitos (dijo «me permite colaborar
    eficazmente para entender y resolver incidencias», que es una función del puesto).
  *Acepta si:* hay tests con la IA simulada en los que un elemento que solo coincide por
  etiqueta no se añade y el texto de «Ofrecemos» o de RGPD no provoca coincidencias, y el
  prompt incluye la regla del resumen.

- [x] **C2.8. Varios modelos de respaldo.** (Detectado por la persona al probar la C2.7 con
  Gemini real: `gemini-3.5-flash-lite` y `gemini-3.8-flash` dieron 503 por alta demanda en
  todos los reintentos, mientras `gemini-3.6-flash` y `gemini-3.1-flash-lite` respondían.)
  `GEMINI_MODEL_RESPALDO` admite varios modelos separados por comas (por ejemplo,
  `gemini-3.8-flash,gemini-3.6-flash,gemini-3.1-flash-lite`), que se prueban en orden tras el
  principal. Se mantiene el tope total de 30 s (con menos reintentos por modelo si hay varios)
  y todo cuenta como un solo uso del límite diario. Actualizar `.env.example`, la
  documentación y los tests con la IA simulada.
  *Acepta si:* hay tests con la IA simulada para: lista con espacios y comas sobrantes, un
  solo respaldo (como hasta ahora), varios respaldos probados en orden hasta que uno
  responde, todos fallan, tope de 30 s con varios respaldos y un solo uso por petición.

- [x] **C3. Importar un CV.** En `/informacion/importar`: pego el texto de un CV → la IA
  propone perfil y elementos con tipo, fechas y etiquetas sugeridas → marco cuáles guardo.
  *Acepta si:* nada se guarda hasta que pulso "Guardar seleccionados".

## Producción

- [x] **P1. IA en producción.** (Detectado por la persona tras publicar en Vercel con las
  5 variables: «Adaptar a una oferta con IA» muestra siempre «La IA no está disponible ahora
  mismo», aunque los cuatro modelos responden HTTP 200 con curl; en local tardan 10–25 s y
  los Runtime Logs no muestran nada porque los avisos solo salen en desarrollo.)
  - Fijar la duración máxima de las funciones que llaman a Gemini (`export const
    maxDuration = 60` en `/versiones/nueva-con-ia` y `/informacion/importar`), compatible
    con el plan Hobby y por encima del tope interno de 30 s.
  - Registrar también en producción, con `console.error`, los fallos de la IA (modelo,
    código HTTP y mensaje; nunca la clave ni el prompt), incluida la falta de variables y
    el fallo al contar o registrar usos. Ajustar `DIRECTRICES.md` para permitirlo.
  - Revisar otras diferencias entre local y producción (lectura de variables, región,
    tiempo de espera).
  *Acepta si:* las dos rutas exportan `maxDuration` válido para Hobby, hay tests de que el
  registro de fallos sale fuera de desarrollo sin la clave, y `npm run check` pasa.

- [x] **P2. Tiempos de la IA.** (Detectado por la persona tras desplegar la P1, en Vercel
  región París con la oferta de formadora: `[IA] Gemini (gemini-3.6-flash) falló: tiempo
  agotado` y `Se muestra «no disponible»: … (tiempo)`. El principal consumió los 30 s y no
  se probó ningún respaldo.)
  - Tiempo máximo por modelo (por ejemplo, 15 s para el principal y lo que quede, repartido,
    para los respaldos), para que un modelo lento no impida probar los siguientes.
  - Presupuesto total de unos 50 s (por debajo de `maxDuration = 60`). Actualizar D10.
  - Pedir a Gemini un nivel de razonamiento bajo con el parámetro actual de la API de
    Interactions, sin romper los modelos de respaldo.
  *Acepta si:* hay tests con la IA simulada en los que el principal lento agota su tope y el
  respaldo responde dentro del presupuesto total, y el cuerpo de la petición lleva el nivel
  de razonamiento bajo.

## Bloque D · Candidaturas (extra)

- [x] **D1. Registro de candidaturas.** Tabla `candidaturas`: empresa, puesto, enlace,
  fecha, estado (pendiente de enviar, enviada, entrevista, oferta, descartada), versión del
  CV usada (opcional) y notas. Página `/candidaturas` con alta, edición, borrado, filtro por
  estado y contador por estado.
  Si se borra una versión (B3), la candidatura vinculada se queda sin versión, sin borrarse
  (`on delete set null`).
  *Acepta si:* puedo vincular una candidatura a una versión y abrirla desde ahí.

## Identidad visual

- [x] **UI2. Identidad visual.** (Pedido por la persona.) Que la app no parezca una
  plantilla genérica, con la idea de «cuaderno de búsqueda de empleo»: el subrayado de
  rotulador amarillo de la portada en los títulos, tarjetas como fichas de papel con borde
  fino (sin degradados ni sombras difusas) y un panel con contadores reales (elementos,
  versiones y candidaturas).
  *Acepta si:* mantiene las pestañas de la UI1, cumple las DIRECTRICES de accesibilidad y
  contraste, los contadores del panel muestran datos reales de la cuenta y la impresión del
  CV no cambia.
  Partida en subtareas (la persona pidió además las notas de Testing de la UI1, etiquetas
  reutilizadas al importar y la nota de Testing de la D1):
  - [x] **UI2a. Estilo de cuaderno y pestañas.** Títulos de página con el subrayado de
    rotulador amarillo de la portada; tarjetas y bloques como fichas de papel con borde fino,
    sin degradados ni sombras difusas. Notas de la UI1: la barra de desplazamiento horizontal
    de las pestañas no debe quedar entre las pestañas y la raya (Windows, barras siempre
    visibles) y el borde de las pestañas de detrás debe verse (≥ 3:1 frente al fondo).
    *Acepta si:* las pestañas de la UI1 siguen igual de funcionales (activa, `aria-current`,
    desplazamiento a 375 px); contrastes de texto ≥ 4,5:1 y de bordes de pestaña ≥ 3:1; foco
    visible; la impresión del CV no cambia (ni el CSS de `@media print` ni `VistaCv`).
  - [x] **UI2b. Panel con contadores reales.** El panel muestra cuántos elementos, versiones
    y candidaturas tiene la cuenta, leídos de Supabase con la sesión (RLS), con estado vacío
    que explique qué hacer y aviso si falla la carga.
    *Acepta si:* los números son los de la cuenta; con 0 se explica el primer paso; hay tests
    de la lógica que no dependa de Supabase.
  - [x] **UI2c. Etiquetas reutilizadas al importar.** En «Importar desde un CV», las etiquetas
    sugeridas reutilizan las que ya tiene la persona cuando significan lo mismo (por ejemplo,
    «Web» en lugar de «Desarrollo Web» o «DAW»): se pasan sus etiquetas a la IA con la
    instrucción de reutilizarlas y, además, una normalización en el servidor que cambia una
    sugerida por la existente si solo difiere en mayúsculas, tildes o espacios.
    *Acepta si:* el prompt incluye las etiquetas existentes (sin datos de contacto) y la
    instrucción; la normalización tiene tests; no se inventan etiquetas nuevas por el cambio.
  - [x] **UI2d. Candidaturas desde la vista de una versión.** En `/versiones/[id]` se ve una
    línea con las candidaturas que usan esa versión (empresa y puesto, con enlace a cada una)
    o un texto si no la usa ninguna. No sale al imprimir.
    *Acepta si:* la línea muestra solo candidaturas propias vinculadas a esa versión; lleva
    `no-imprimir` y la impresión del CV no cambia.

## Bloque E · Entrega

- [x] **E1. Datos de demostración.** `supabase/demo.sql` con datos **inventados** para el
  usuario de prueba demo@cvamedida.app (perfil, 17 elementos con etiquetas, 2 versiones,
  4 candidaturas). Busca el id por correo en `auth.users` y se puede repetir (borra y vuelve
  a crear). Instrucciones en el README para ejecutarlo.
- [x] **E2. Revisión final.** Testing revisa TODO el proyecto contra `DIRECTRICES.md`.
- [ ] **E3. README final.** Enlace de producción, usuario de prueba y resumen de
  `docs/REGISTRO.md`.

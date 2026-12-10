# CV a Medida

**Tu trayectoria, una vez. Tu CV, a medida de cada oferta.**

App web para quien busca empleo: guardas toda tu experiencia, formación, cursos, proyectos y
aptitudes; generas versiones del CV (por etiquetas o adaptadas a una oferta con IA) y las
descargas en PDF; y llevas el registro de tus candidaturas.

- **App:** https://cv-a-medida.vercel.app
- **Usuario de prueba:** `demo@cvamedida.app` (la contraseña se facilita en la entrega). La
  cuenta tiene datos inventados: perfil, 17 elementos, dos versiones del CV y cuatro
  candidaturas.

## Qué se puede hacer

- **Mi información:** perfil y trayectoria (experiencia, formación, cursos, proyectos,
  aptitudes, idiomas incluidos) con etiquetas, filtro, edición y borrado. También se puede
  importar un CV pegado: la IA propone los elementos y tú marcas cuáles guardar.
- **Versiones del CV:** por etiquetas o adaptadas a una oferta con IA (nombre, titular,
  resumen, elementos con el motivo de cada uno y palabras clave que faltan). Tres plantillas
  (clásica, moderna y ATS) y descarga en PDF con el diálogo de imprimir del navegador.
- **Candidaturas:** empresa, puesto, fecha, estado, versión del CV usada y notas, con
  contador por estado que sirve de filtro.
- **Panel** con contadores reales de elementos, versiones y candidaturas.
- **Límite de la IA:** 10 usos diarios por persona; al llegar, se avisa y no se llama a la IA.

## Stack

Next.js 15 · Supabase (login + Postgres con RLS) · Gemini API (plan gratuito) · Vercel · Vitest

## Equipo de agentes

| Agente | Archivo | Rol |
|---|---|---|
| Orquestador | [`CLAUDE.md`](./CLAUDE.md) · [`AGENTS.md`](./AGENTS.md) | Sigue [`docs/PLAN.md`](./docs/PLAN.md), reparte y cierra tareas |
| Develop | [`.claude/agents/develop.md`](./.claude/agents/develop.md) | Programa |
| Testing | [`.claude/agents/testing.md`](./.claude/agents/testing.md) | Revisa contra [`DIRECTRICES.md`](./DIRECTRICES.md); no puede editar |

```
Persona ──► Orquestador ──tarea──► Develop ──entrega──► Testing
                ▲                     ▲                    │
                │                     └──── fallos ────────┤ RECHAZADO (máx. 5 rondas)
                └──────────── APROBADO ────────────────────┘
```

El historial real del equipo está en [`docs/REGISTRO.md`](./docs/REGISTRO.md).

### Cómo ha trabajado el equipo

Resumen de [`docs/REGISTRO.md`](./docs/REGISTRO.md) hasta la revisión final (E2), sin contar
este README:

- **35 tareas** cerradas con `APROBADO` de Testing, en **45 rondas** Develop ↔ Testing.
- **29 tareas** salieron a la primera. **6** necesitaron más de una ronda: la C2.6b (4
  rondas), la C2.2 y la C2.7 (3), y la C2.3, la C3 y la E2 (2). Ninguna llegó al máximo de 5.
- Muchas tareas nacieron al probar la app de verdad: errores de Gemini (404, 503, «too many
  states»), funciones cortadas por tiempo en Vercel o el CV impreso con fecha y URL.

Ejemplos de fallos que encontró Testing:

- **C2.2:** el filtro de idiomas daba por cubiertas palabras clave que faltaban, porque
  tomaba el nivel de otro idioma, de una meta («preparando el C1») o del campo siguiente
  («Profesora de inglés» + «B1 y B2…»).
- **C2.3:** tras guardar dos elementos seguidos, el campo se vaciaba pero la vista previa
  seguía mostrando las etiquetas anteriores.
- **C2.6b:** con ofertas realistas, la red de seguridad añadía elementos sin relación por
  palabras de «Ofrecemos», de las cláusulas de protección de datos o por mayúsculas de
  posición («Funciones:», «Calle»).
- **C2.7:** el recorte de «Ofrecemos» se comía requisitos reales y dejaba pasar beneficios
  que parecían encabezados («Puesto estable»).
- **C3:** al quitar teléfonos antes de enviar el CV a la IA, se borraban rangos de fechas
  como «09.2018-06.2020».
- **E2:** en la revisión de todo el proyecto, `npm audit` daba una vulnerabilidad baja y las
  normas de Develop describían un SDK de Gemini que no se usa.

## Puesta en marcha

### 1. Supabase
1. Crea un proyecto gratuito en supabase.com.
2. **Authentication › Sign In / Providers › Email**: desactiva **Confirm email**.
3. **Authentication › Users › Add user**: crea el usuario de prueba (*Auto Confirm User*).
4. **Project Settings › API**: copia la Project URL y la *publishable key*.
5. Cada vez que el equipo cambie `supabase/schema.sql`: **SQL Editor** › pega el archivo › **Run**.

#### Datos de demostración (opcional)
`supabase/demo.sql` llena la cuenta **demo@cvamedida.app** con datos inventados: perfil,
trayectoria, dos versiones del CV y cuatro candidaturas.
1. La cuenta tiene que existir antes: **Authentication › Users › Add user** con ese correo
   (*Auto Confirm User*). Si no existe, el script se para con un mensaje claro.
2. Ejecuta primero `supabase/schema.sql` (las tablas tienen que existir).
3. **SQL Editor** › pega `supabase/demo.sql` entero › **Run**.

Se puede repetir cuando quieras: borra los datos de la app de esa cuenta (también su contador
de usos de la IA) y los vuelve a crear. No toca otras cuentas.

### 2. Gemini
1. Entra en **Google AI Studio** con tu cuenta de Google › **Get API key** › crea una clave.
2. Copia el nombre exacto de un modelo **Flash** gratuito.
3. Opcional: en `GEMINI_MODEL_RESPALDO` pon uno o varios modelos más, **separados por comas**
   (por ejemplo `gemini-3.6-flash,gemini-3.1-flash-lite`). Si el principal falla o está
   saturado (o tarda demasiado) se prueban en orden hasta que uno responda, todo dentro de
   los 50 s de la petición (el principal tiene 15 s; los respaldos se reparten el resto) y
   como un solo uso del límite diario.

> En el plan gratuito, Google puede usar lo que envías para mejorar sus productos. Usa datos
> inventados en la cuenta de prueba.

### 3. En local
```bash
cp .env.example .env.local   # rellena las variables (GEMINI_MODEL_RESPALDO es opcional)
npm install
npm run dev                  # http://localhost:3000
npm run check                # lint + tipos + tests + build
```

### 4. Publicar
1. Sube el repositorio a GitHub (comprueba que `.env.local` no aparece en `git status`).
2. Vercel › **Add New › Project** › importa el repo › añade las variables de `.env.example` › **Deploy**.
3. **Settings › Deployment Protection** › desactiva **Vercel Authentication**.
4. Abre la dirección de **producción** en una ventana de incógnito.

## Siguientes mejoras

Notas que Testing dejó anotadas como no bloqueantes y que siguen pendientes:

- **Límite de la IA:** el 10 está repetido en `src/lib/ia/limite.ts` y en `schema.sql`, y dos
  peticiones a la vez podrían dejar pasar un uso de más.
- **Modelos de respaldo:** una respuesta 2xx que no es válida no pasa al siguiente modelo.
- **Ofertas:** «Requisitos del candidato» o «Perfil buscado» sin «:» después de «Ofrecemos»
  no cierran el recorte; niveles con palabras («inglés avanzado») o en otra línea
  («Inglés:» y «C1» debajo) solo los resuelve el prompt; «CV» en el título de un elemento
  casi siempre cuenta como coincidencia.
- **Importar un CV:** cifras largas («120.000.000 €») o un ISBN se tapan como si fueran un
  teléfono; los sinónimos de etiquetas («DAW» → «Web») solo los resuelve el prompt.
- **Seguridad del prompt:** `encerrar` (`src/lib/ia/prompts.ts`) solo quita el cierre exacto
  en minúsculas; se podría quitar sin distinguir mayúsculas.
- **Accesibilidad:** tras guardar una propuesta de la IA el foco cae al `<body>` y sigue
  visible el aviso «La IA ha preparado una propuesta…»; el aviso «Elemento borrado» puede no
  anunciarse.
- **Detalles de navegación:** en la confirmación de borrar una versión, «No, volver sin
  borrar» lleva a `/versiones` aunque se llegue desde la vista; con un `?etiqueta=` que no
  existe el filtro muestra «Todas las etiquetas».
- **Registros:** el `message` de Supabase que va al log de la IA podría incluir el `user_id`
  en casos raros.
- **Tests:** faltan casos inválidos en `hoyEnEspana`, `contarCandidaturas` y
  `valoresFormularioCandidatura`; el patrón de Vitest no incluye `*.test.tsx`.
- **Pruebas manuales:** la impresión solo se ha comprobado en Chrome (falta Safari y
  Firefox) y la RLS de los datos de demostración no se ha probado desde la app con otra
  cuenta.

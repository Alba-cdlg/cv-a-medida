# CV a Medida

**Tu trayectoria, una vez. Tu CV, a medida de cada oferta.**

App web para quien busca empleo: guardas toda tu experiencia, formación, cursos, proyectos y
aptitudes; generas versiones del CV (por etiquetas o adaptadas a una oferta con IA) y las
descargas en PDF; y llevas el registro de tus candidaturas.

- **App:** _https://TU-PROYECTO.vercel.app_ ← (dirección de producción)
- **Usuario de prueba:** _correo@ejemplo.com_ / _contraseña_ ← (con datos inventados)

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

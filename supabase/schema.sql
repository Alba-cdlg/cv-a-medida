-- CV a Medida · esquema de base de datos
-- Lo va completando el equipo de agentes (ver docs/PLAN.md). Cada tabla nueva:
--   · user_id uuid not null default auth.uid() references auth.users (id) on delete cascade
--   · checks de longitud iguales a los límites de src/lib/validation.ts
--   · enable row level security + una política por operación limitada a auth.uid()
-- Para aplicarlo: Supabase › SQL Editor › New query › pega el archivo entero › Run.
-- Escríbelo para que se pueda ejecutar varias veces (create ... if not exists,
-- drop policy if exists antes de cada create policy).

-- ---------------------------------------------------------------------------
-- A1 · Perfil: una fila por persona con sus datos de contacto y su resumen.
-- Los límites coinciden con LIMITES_PERFIL de src/lib/validation.ts.
-- Los campos opcionales vacíos se guardan como null.
-- ---------------------------------------------------------------------------
create table if not exists public.perfiles (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  nombre text not null check (char_length(nombre) between 1 and 100),
  titular text check (titular is null or char_length(titular) between 1 and 150),
  correo_contacto text check (
    correo_contacto is null
    or (char_length(correo_contacto) <= 254 and correo_contacto ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$')
  ),
  telefono text check (telefono is null or telefono ~ '^[0-9+() .-]{6,30}$'),
  ubicacion text check (ubicacion is null or char_length(ubicacion) between 1 and 100),
  resumen text check (resumen is null or char_length(resumen) between 1 and 2000),
  linkedin text check (linkedin is null or (char_length(linkedin) <= 300 and linkedin ~* '^https?://')),
  github text check (github is null or (char_length(github) <= 300 and github ~* '^https?://')),
  portfolio text check (portfolio is null or (char_length(portfolio) <= 300 and portfolio ~* '^https?://')),
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

alter table public.perfiles enable row level security;

drop policy if exists "perfiles: ver el propio" on public.perfiles;
create policy "perfiles: ver el propio" on public.perfiles
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "perfiles: crear el propio" on public.perfiles;
create policy "perfiles: crear el propio" on public.perfiles
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "perfiles: modificar el propio" on public.perfiles;
create policy "perfiles: modificar el propio" on public.perfiles
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "perfiles: borrar el propio" on public.perfiles;
create policy "perfiles: borrar el propio" on public.perfiles
  for delete to authenticated
  using ((select auth.uid()) = user_id);

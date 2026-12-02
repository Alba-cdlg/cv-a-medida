-- CV a Medida · esquema de base de datos
-- Lo va completando el equipo de agentes (ver docs/PLAN.md). Cada tabla nueva:
--   · user_id uuid not null default auth.uid() references auth.users (id) on delete cascade
--   · checks de longitud iguales a los límites de src/lib/validation.ts
--   · enable row level security + una política por operación limitada a auth.uid()
-- Para aplicarlo: Supabase › SQL Editor › New query › pega el archivo entero › Run.
-- Escríbelo para que se pueda ejecutar varias veces (create ... if not exists,
-- drop policy if exists antes de cada create policy).

-- ---------------------------------------------------------------------------
-- Común · `actualizado_en` se pone a la hora actual en cada update (trigger por tabla).
-- ---------------------------------------------------------------------------
create or replace function public.poner_actualizado_en()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.actualizado_en := now();
  return new;
end;
$$;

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

drop trigger if exists perfiles_actualizado_en on public.perfiles;
create trigger perfiles_actualizado_en
  before update on public.perfiles
  for each row execute function public.poner_actualizado_en();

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

-- ---------------------------------------------------------------------------
-- A2 · Elementos: cada pieza de la trayectoria (experiencia, formación, curso,
-- proyecto o aptitud). Los límites coinciden con LIMITES_ELEMENTO y TIPOS_ELEMENTO
-- de src/lib/validation.ts. Las fechas guardan mes y año (siempre el día 1);
-- fecha_fin null con fecha_inicio = "actualidad". Opcionales vacíos = null.
-- ---------------------------------------------------------------------------

-- Comprueba la lista de etiquetas: como mucho 15; cada una de 1 a 40 caracteres, sin
-- espacios en los extremos, sin comas y sin repetir. (Las duplicadas sin distinguir
-- mayúsculas las quita ya la validación de la app.)
create or replace function public.etiquetas_validas(etiquetas text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select etiquetas is not null
    and cardinality(etiquetas) <= 15
    and not exists (
      select 1 from unnest(etiquetas) as e
      where e is null
        or char_length(e) not between 1 and 40
        or e <> btrim(e)
        or strpos(e, ',') > 0
    )
    and (select count(distinct e) from unnest(etiquetas) as e) = cardinality(etiquetas);
$$;

create table if not exists public.elementos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tipo text not null check (tipo in ('experiencia', 'formacion', 'curso', 'proyecto', 'aptitud')),
  titulo text not null check (char_length(titulo) between 1 and 150),
  entidad text check (entidad is null or char_length(entidad) between 1 and 150),
  fecha_inicio date check (
    fecha_inicio is null
    or (extract(day from fecha_inicio) = 1 and fecha_inicio between '1900-01-01' and '2100-12-01')
  ),
  fecha_fin date check (
    fecha_fin is null
    or (extract(day from fecha_fin) = 1 and fecha_fin between '1900-01-01' and '2100-12-01')
  ),
  descripcion text check (descripcion is null or char_length(descripcion) between 1 and 2000),
  enlace text check (enlace is null or (char_length(enlace) <= 300 and enlace ~* '^https?://')),
  etiquetas text[] not null default '{}' check (public.etiquetas_validas(etiquetas)),
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  constraint elementos_fechas_coherentes check (
    fecha_fin is null or (fecha_inicio is not null and fecha_fin >= fecha_inicio)
  )
);

-- Listado de cada persona y filtro por etiqueta (etiquetas @> array['IA']).
create index if not exists elementos_user_id_idx on public.elementos (user_id);
create index if not exists elementos_etiquetas_idx on public.elementos using gin (etiquetas);

drop trigger if exists elementos_actualizado_en on public.elementos;
create trigger elementos_actualizado_en
  before update on public.elementos
  for each row execute function public.poner_actualizado_en();

alter table public.elementos enable row level security;

drop policy if exists "elementos: ver los propios" on public.elementos;
create policy "elementos: ver los propios" on public.elementos
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "elementos: crear los propios" on public.elementos;
create policy "elementos: crear los propios" on public.elementos
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "elementos: modificar los propios" on public.elementos;
create policy "elementos: modificar los propios" on public.elementos
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "elementos: borrar los propios" on public.elementos;
create policy "elementos: borrar los propios" on public.elementos
  for delete to authenticated
  using ((select auth.uid()) = user_id);

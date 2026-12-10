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

-- ---------------------------------------------------------------------------
-- B1 · Versiones del CV: nombre, plantilla, etiquetas elegidas, resumen y titular propios
-- (C2.6a) y la lista ORDENADA de ids de elementos incluidos. Los límites coinciden con
-- LIMITES_VERSION y PLANTILLAS de src/lib/validation.ts. Opcionales vacíos = null.
-- ---------------------------------------------------------------------------

-- Comprueba la lista de ids de elementos: como mucho 200, sin nulos y sin repetir.
-- Admite la lista vacía porque al borrar un elemento se quita de las versiones (ver el
-- trigger `elementos_quitar_de_versiones`); la app exige al menos uno al crear la versión.
create or replace function public.ids_elementos_validos(ids uuid[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select ids is not null
    and cardinality(ids) <= 200
    and array_position(ids, null) is null
    and (select count(distinct x) from unnest(ids) as x) = cardinality(ids);
$$;

-- Comprueba que todos los ids son elementos de la persona con sesión (relación
-- versión → elementos solo hacia filas propias). Se usa en las políticas de insert/update.
create or replace function public.elementos_son_propios(ids uuid[])
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select not exists (
    select 1 from unnest(ids) as x(id)
    where not exists (
      select 1 from public.elementos e
      where e.id = x.id and e.user_id = (select auth.uid())
    )
  );
$$;

create table if not exists public.versiones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nombre text not null check (char_length(nombre) between 1 and 100),
  plantilla text not null default 'clasica' check (plantilla in ('clasica', 'moderna', 'ats')),
  etiquetas text[] not null default '{}' check (public.etiquetas_validas(etiquetas)),
  resumen text check (resumen is null or char_length(resumen) between 1 and 2000),
  elementos uuid[] not null default '{}' check (public.ids_elementos_validos(elementos)),
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

-- C2.6a · Titular propio de la versión (opcional; vacío = se usa el del perfil). Mismo límite
-- que el titular de `perfiles` (LIMITES_VERSION.titular = LIMITES_PERFIL.titular = 150).
-- Se añade con `alter table` para que también llegue a bases ya creadas.
alter table public.versiones add column if not exists titular text;
alter table public.versiones drop constraint if exists versiones_titular_check;
alter table public.versiones add constraint versiones_titular_check
  check (titular is null or char_length(titular) between 1 and 150);

create index if not exists versiones_user_id_idx on public.versiones (user_id);

drop trigger if exists versiones_actualizado_en on public.versiones;
create trigger versiones_actualizado_en
  before update on public.versiones
  for each row execute function public.poner_actualizado_en();

alter table public.versiones enable row level security;

drop policy if exists "versiones: ver las propias" on public.versiones;
create policy "versiones: ver las propias" on public.versiones
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "versiones: crear las propias" on public.versiones;
create policy "versiones: crear las propias" on public.versiones
  for insert to authenticated
  with check ((select auth.uid()) = user_id and public.elementos_son_propios(elementos));

drop policy if exists "versiones: modificar las propias" on public.versiones;
create policy "versiones: modificar las propias" on public.versiones
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id and public.elementos_son_propios(elementos));

drop policy if exists "versiones: borrar las propias" on public.versiones;
create policy "versiones: borrar las propias" on public.versiones
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Al borrar un elemento, se quita su id de las versiones de la misma persona (así ninguna
-- versión apunta a elementos que ya no existen). `security definer` para que funcione
-- también cuando el borrado viene en cascada al eliminar la cuenta; solo toca filas con el
-- mismo user_id que el elemento borrado.
create or replace function public.quitar_elemento_de_versiones()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.versiones
    set elementos = array_remove(elementos, old.id)
    where user_id = old.user_id and old.id = any (elementos);
  return old;
end;
$$;

revoke execute on function public.quitar_elemento_de_versiones() from public, anon, authenticated;

drop trigger if exists elementos_quitar_de_versiones on public.elementos;
create trigger elementos_quitar_de_versiones
  after delete on public.elementos
  for each row execute function public.quitar_elemento_de_versiones();

-- ---------------------------------------------------------------------------
-- C1 · Usos de la IA: una fila por cada intento que llega a llamar a Gemini (salga bien
-- o mal). Sirve para el límite diario por persona: LIMITE_DIARIO_IA = 10 en
-- src/lib/ia/limite.ts. El día es el día natural en UTC.
-- ---------------------------------------------------------------------------
create table if not exists public.usos_ia (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  creado_en timestamptz not null default now()
);

create index if not exists usos_ia_user_id_creado_en_idx on public.usos_ia (user_id, creado_en);

-- Usos de hoy (UTC) de la persona con sesión (solo cuenta filas de auth.uid()).
create or replace function public.usos_ia_de_hoy()
returns integer
language sql
stable
security invoker
set search_path = ''
as $$
  select count(*)::integer from public.usos_ia
  where user_id = (select auth.uid())
    and creado_en >= date_trunc('day', now() at time zone 'utc') at time zone 'utc';
$$;

alter table public.usos_ia enable row level security;

drop policy if exists "usos_ia: ver los propios" on public.usos_ia;
create policy "usos_ia: ver los propios" on public.usos_ia
  for select to authenticated
  using ((select auth.uid()) = user_id);

-- Solo se puede apuntar un uso propio, y solo si aún no se ha llegado al límite de hoy
-- (10, igual que LIMITE_DIARIO_IA): el límite se cumple aunque se salte la app.
drop policy if exists "usos_ia: crear los propios" on public.usos_ia;
create policy "usos_ia: crear los propios" on public.usos_ia
  for insert to authenticated
  with check ((select auth.uid()) = user_id and public.usos_ia_de_hoy() < 10);

-- Los usos no se modifican ni se borran (si no, se podría saltar el límite). Las filas se
-- borran solas, en cascada, al eliminar la cuenta.
drop policy if exists "usos_ia: modificar los propios" on public.usos_ia;
create policy "usos_ia: modificar los propios" on public.usos_ia
  for update to authenticated
  using ((select auth.uid()) = user_id and false)
  with check ((select auth.uid()) = user_id and false);

drop policy if exists "usos_ia: borrar los propios" on public.usos_ia;
create policy "usos_ia: borrar los propios" on public.usos_ia
  for delete to authenticated
  using ((select auth.uid()) = user_id and false);

-- ---------------------------------------------------------------------------
-- D1 · Candidaturas: empresa, puesto, enlace a la oferta, fecha, estado, versión del CV
-- usada (opcional) y notas. Los límites coinciden con LIMITES_CANDIDATURA y
-- ESTADOS_CANDIDATURA de src/lib/validation.ts. Opcionales vacíos = null.
-- Si se borra la versión vinculada, la candidatura se queda sin versión (on delete set null).
-- ---------------------------------------------------------------------------

-- Comprueba que la versión vinculada (si la hay) es de la persona con sesión (relación
-- candidatura → versión solo hacia filas propias). Se usa en las políticas de insert/update.
create or replace function public.version_es_propia(version uuid)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select version is null or exists (
    select 1 from public.versiones v
    where v.id = version and v.user_id = (select auth.uid())
  );
$$;

create table if not exists public.candidaturas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  empresa text not null check (char_length(empresa) between 1 and 150),
  puesto text not null check (char_length(puesto) between 1 and 150),
  enlace text check (enlace is null or (char_length(enlace) <= 300 and enlace ~* '^https?://')),
  fecha date not null default current_date check (fecha between '1900-01-01' and '2100-12-31'),
  estado text not null default 'pendiente'
    check (estado in ('pendiente', 'enviada', 'entrevista', 'oferta', 'descartada')),
  version_id uuid references public.versiones (id) on delete set null,
  notas text check (notas is null or char_length(notas) between 1 and 2000),
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

create index if not exists candidaturas_user_id_idx on public.candidaturas (user_id);
create index if not exists candidaturas_version_id_idx on public.candidaturas (version_id);

drop trigger if exists candidaturas_actualizado_en on public.candidaturas;
create trigger candidaturas_actualizado_en
  before update on public.candidaturas
  for each row execute function public.poner_actualizado_en();

alter table public.candidaturas enable row level security;

drop policy if exists "candidaturas: ver las propias" on public.candidaturas;
create policy "candidaturas: ver las propias" on public.candidaturas
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "candidaturas: crear las propias" on public.candidaturas;
create policy "candidaturas: crear las propias" on public.candidaturas
  for insert to authenticated
  with check ((select auth.uid()) = user_id and public.version_es_propia(version_id));

drop policy if exists "candidaturas: modificar las propias" on public.candidaturas;
create policy "candidaturas: modificar las propias" on public.candidaturas
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id and public.version_es_propia(version_id));

drop policy if exists "candidaturas: borrar las propias" on public.candidaturas;
create policy "candidaturas: borrar las propias" on public.candidaturas
  for delete to authenticated
  using ((select auth.uid()) = user_id);

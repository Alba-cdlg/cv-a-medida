-- CV a Medida · datos de demostración para la cuenta demo@cvamedida.app (todos inventados, salvo el enlace al repositorio de este proyecto)
--
-- Cómo usarlo: Supabase › SQL Editor › New query › pega el archivo entero › Run.
--   · Ejecuta antes `supabase/schema.sql` (las tablas tienen que existir).
--   · La cuenta demo@cvamedida.app tiene que existir ya en Authentication › Users.
--   · Se puede repetir: borra los datos de la app de esa cuenta y los vuelve a crear.
--     No toca `auth.users` ni los datos de otras personas.
--
-- Los datos siguen los mismos formatos que guarda la app:
--   · fechas de los elementos con día 1 (mes y año); fecha_fin null = "actualidad";
--   · enlaces con https:// (la app lo añade si falta);
--   · tipos de elemento: experiencia, formacion, curso, proyecto, aptitud;
--   · plantillas: clasica, moderna, ats;
--   · estados de candidatura: pendiente, enviada, entrevista, oferta, descartada;
--   · cada versión guarda sus etiquetas elegidas y la lista de ids de elementos en el orden
--     del CV (por tipo y, dentro de cada tipo, del más reciente al más antiguo).

do $$
declare
  correo_demo constant text := 'demo@cvamedida.app';
  uid uuid;
  -- `creado_en` escalonado: los listados ordenan por fecha de creación (descendente) para
  -- deshacer empates, así los elementos sin fechas salen en el orden de este archivo.
  ahora constant timestamptz := now();

  e_faro uuid;
  e_ribeira uuid;
  e_libreria uuid;
  f_daw uuid;
  f_pedagogia uuid;
  c_python uuid;
  c_agentes uuid;
  c_figma uuid;
  c_git uuid;
  p_cv uuid;
  p_recetario uuid;
  a_js uuid;
  a_react uuid;
  a_sql uuid;
  a_python uuid;
  a_formacion uuid;
  a_ingles uuid;

  v_frontend uuid;
  v_formadora uuid;
  sel_frontend uuid[];
  sel_formadora uuid[];
begin
  select id into uid from auth.users where lower(email) = correo_demo;
  if uid is null then
    raise exception 'No existe la cuenta % en Supabase Auth. Créala en Authentication › Users (Auto Confirm User) y vuelve a ejecutar este archivo.', correo_demo;
  end if;

  -- 1 · Borrar los datos de la app de esta cuenta (respetando las claves ajenas).
  delete from public.candidaturas where user_id = uid;
  delete from public.versiones where user_id = uid;
  delete from public.elementos where user_id = uid;
  delete from public.usos_ia where user_id = uid;
  delete from public.perfiles where user_id = uid;

  -- 2 · Perfil.
  insert into public.perfiles
    (user_id, nombre, titular, correo_contacto, telefono, ubicacion, resumen,
     linkedin, github, portfolio)
  values (
    uid,
    'Sofía García González',
    'Desarrolladora web junior · React, Next.js e IA aplicada',
    'demo@cvamedida.app',
    '600 000 000',
    'Lugo (disponible en remoto)',
    'Desarrolladora web junior con formación en pedagogía. Construyo aplicaciones con React, Next.js y Supabase, y uso IA y agentes para trabajar más rápido sin perder calidad. Tengo experiencia formando a grupos y explicando la tecnología de forma sencilla.',
    'https://linkedin.com/in/sofia-ejemplo',
    'https://github.com/sofia-ejemplo',
    'https://sofia-ejemplo.dev'
  );

  -- 3 · Elementos de la trayectoria.

  -- Experiencia
  insert into public.elementos
    (user_id, tipo, titulo, entidad, fecha_inicio, fecha_fin, descripcion, enlace, etiquetas, creado_en, actualizado_en)
  values (uid, 'experiencia', 'Desarrolladora web (prácticas)', 'Estudio Faro Digital',
    '2026-03-01', '2026-06-01',
    'Maqueté 6 páginas de aterrizaje en React y Next.js a partir de diseños en Figma. Mejoré la accesibilidad de la web principal de 72 a 95 en Lighthouse.',
    null, array['Web', 'React', 'Prácticas'], ahora - interval '1 minute', ahora - interval '1 minute')
  returning id into e_faro;

  insert into public.elementos
    (user_id, tipo, titulo, entidad, fecha_inicio, fecha_fin, descripcion, enlace, etiquetas, creado_en, actualizado_en)
  values (uid, 'experiencia', 'Formadora de competencias digitales', 'Academia Ribeira',
    '2023-09-01', '2026-02-01',
    'Impartí cursos de ofimática e internet a grupos de unas 15 personas adultas.',
    null, array['Docencia', 'Comunicación'], ahora - interval '2 minutes', ahora - interval '2 minutes')
  returning id into e_ribeira;

  insert into public.elementos
    (user_id, tipo, titulo, entidad, fecha_inicio, fecha_fin, descripcion, enlace, etiquetas, creado_en, actualizado_en)
  values (uid, 'experiencia', 'Atención al cliente y tienda online', 'Librería Os Cantóns',
    '2021-06-01', '2023-08-01',
    'Gestioné los pedidos de la tienda online en WooCommerce.',
    null, array['Atención al cliente', 'Web'], ahora - interval '3 minutes', ahora - interval '3 minutes')
  returning id into e_libreria;

  -- Formación
  insert into public.elementos
    (user_id, tipo, titulo, entidad, fecha_inicio, fecha_fin, descripcion, enlace, etiquetas, creado_en, actualizado_en)
  values (uid, 'formacion', 'CFGS Desarrollo de Aplicaciones Web', 'IES Ejemplo (Lugo)',
    '2024-09-01', '2026-06-01', null, null,
    array['Web', 'Formación reglada'], ahora - interval '4 minutes', ahora - interval '4 minutes')
  returning id into f_daw;

  insert into public.elementos
    (user_id, tipo, titulo, entidad, fecha_inicio, fecha_fin, descripcion, enlace, etiquetas, creado_en, actualizado_en)
  values (uid, 'formacion', 'Grado en Pedagogía', 'Universidad de Ejemplo',
    '2017-09-01', '2021-06-01', null, null,
    array['Docencia', 'Formación reglada'], ahora - interval '5 minutes', ahora - interval '5 minutes')
  returning id into f_pedagogia;

  -- Cursos (las horas van en la descripción)
  insert into public.elementos
    (user_id, tipo, titulo, entidad, fecha_inicio, fecha_fin, descripcion, enlace, etiquetas, creado_en, actualizado_en)
  values (uid, 'curso', 'Python para análisis de datos', 'Plataforma Aprende+',
    '2026-01-01', '2026-05-01', 'Curso de 120 horas.', null,
    array['Python', 'Datos', 'IA'], ahora - interval '6 minutes', ahora - interval '6 minutes')
  returning id into c_python;

  insert into public.elementos
    (user_id, tipo, titulo, entidad, fecha_inicio, fecha_fin, descripcion, enlace, etiquetas, creado_en, actualizado_en)
  values (uid, 'curso', 'IA aplicada: agentes con Claude Code', 'Escuela Ejemplo',
    '2026-10-01', '2026-11-01', 'Curso de 40 horas.', null,
    array['IA', 'Agentes'], ahora - interval '7 minutes', ahora - interval '7 minutes')
  returning id into c_agentes;

  insert into public.elementos
    (user_id, tipo, titulo, entidad, fecha_inicio, fecha_fin, descripcion, enlace, etiquetas, creado_en, actualizado_en)
  values (uid, 'curso', 'Diseño de interfaces con Figma', 'Plataforma Aprende+',
    '2025-02-01', '2025-03-01', 'Curso de 30 horas.', null,
    array['Diseño', 'Web'], ahora - interval '8 minutes', ahora - interval '8 minutes')
  returning id into c_figma;

  insert into public.elementos
    (user_id, tipo, titulo, entidad, fecha_inicio, fecha_fin, descripcion, enlace, etiquetas, creado_en, actualizado_en)
  values (uid, 'curso', 'Git y GitHub', 'Plataforma Aprende+',
    '2026-01-01', '2026-01-01', 'Curso de 20 horas.', null,
    array['Git', 'Web'], ahora - interval '9 minutes', ahora - interval '9 minutes')
  returning id into c_git;

  -- Proyectos
  insert into public.elementos
    (user_id, tipo, titulo, entidad, fecha_inicio, fecha_fin, descripcion, enlace, etiquetas, creado_en, actualizado_en)
  values (uid, 'proyecto', 'CV a Medida', 'Proyecto personal',
    '2026-11-01', null,
    'App web para guardar la trayectoria una sola vez y generar versiones del CV, por etiquetas o adaptadas a una oferta con IA. Hecha con Next.js, Supabase y Gemini, con un equipo de agentes de IA.',
    'https://github.com/Alba-cdlg/cv-a-medida',
    array['Web', 'IA', 'Agentes'], ahora - interval '10 minutes', ahora - interval '10 minutes')
  returning id into p_cv;

  insert into public.elementos
    (user_id, tipo, titulo, entidad, fecha_inicio, fecha_fin, descripcion, enlace, etiquetas, creado_en, actualizado_en)
  values (uid, 'proyecto', 'Recetario colaborativo', 'Proyecto del ciclo',
    '2025-03-01', '2025-05-01', 'App en React y Firebase para compartir recetas.', null,
    array['Web', 'React'], ahora - interval '11 minutes', ahora - interval '11 minutes')
  returning id into p_recetario;

  -- Aptitudes (sin fechas)
  insert into public.elementos
    (user_id, tipo, titulo, etiquetas, creado_en, actualizado_en)
  values (uid, 'aptitud', 'JavaScript y TypeScript', array['Web'],
    ahora - interval '12 minutes', ahora - interval '12 minutes')
  returning id into a_js;

  insert into public.elementos
    (user_id, tipo, titulo, etiquetas, creado_en, actualizado_en)
  values (uid, 'aptitud', 'React y Next.js', array['Web', 'React'],
    ahora - interval '13 minutes', ahora - interval '13 minutes')
  returning id into a_react;

  insert into public.elementos
    (user_id, tipo, titulo, etiquetas, creado_en, actualizado_en)
  values (uid, 'aptitud', 'SQL y Supabase', array['Datos', 'Web'],
    ahora - interval '14 minutes', ahora - interval '14 minutes')
  returning id into a_sql;

  insert into public.elementos
    (user_id, tipo, titulo, etiquetas, creado_en, actualizado_en)
  values (uid, 'aptitud', 'Python', array['Python', 'Datos', 'IA'],
    ahora - interval '15 minutes', ahora - interval '15 minutes')
  returning id into a_python;

  insert into public.elementos
    (user_id, tipo, titulo, etiquetas, creado_en, actualizado_en)
  values (uid, 'aptitud', 'Formación de grupos y comunicación', array['Docencia', 'Comunicación'],
    ahora - interval '16 minutes', ahora - interval '16 minutes')
  returning id into a_formacion;

  insert into public.elementos
    (user_id, tipo, titulo, etiquetas, creado_en, actualizado_en)
  values (uid, 'aptitud', 'Inglés B2', array['Idiomas'],
    ahora - interval '17 minutes', ahora - interval '17 minutes')
  returning id into a_ingles;

  -- 4 · Versiones del CV. Los elementos se guardan en el orden del CV, igual que la app
  -- (ordenarIncluidos): por tipo (experiencia, formación, curso, proyecto, aptitud) y, dentro
  -- de cada tipo, primero los que siguen en curso, luego del más reciente al más antiguo.

  select array_agg(e.id order by
      array_position(array['experiencia', 'formacion', 'curso', 'proyecto', 'aptitud'], e.tipo),
      case when e.fecha_inicio is null then 2 when e.fecha_fin is null then 0 else 1 end,
      coalesce(e.fecha_fin, e.fecha_inicio) desc nulls last,
      e.fecha_inicio desc nulls last,
      e.creado_en desc)
    into sel_frontend
    from public.elementos e
    where e.user_id = uid
      and e.id = any (array[
        e_faro, e_libreria, f_daw, c_python, c_agentes, c_figma, c_git,
        p_cv, p_recetario, a_js, a_react, a_sql, a_python, a_ingles]);

  select array_agg(e.id order by
      array_position(array['experiencia', 'formacion', 'curso', 'proyecto', 'aptitud'], e.tipo),
      case when e.fecha_inicio is null then 2 when e.fecha_fin is null then 0 else 1 end,
      coalesce(e.fecha_fin, e.fecha_inicio) desc nulls last,
      e.fecha_inicio desc nulls last,
      e.creado_en desc)
    into sel_formadora
    from public.elementos e
    where e.user_id = uid
      and e.id = any (array[
        e_ribeira, e_libreria, f_daw, f_pedagogia, c_agentes, a_formacion, a_ingles]);

  -- «Formadora digital»: etiquetas Docencia, Comunicación, Atención al cliente y Formación
  -- reglada, más dos elementos marcados a mano (curso de IA aplicada e Inglés B2).
  insert into public.versiones
    (user_id, nombre, plantilla, etiquetas, titular, resumen, elementos, creado_en, actualizado_en)
  values (
    uid,
    'Formadora digital',
    'clasica',
    array['Docencia', 'Comunicación', 'Atención al cliente', 'Formación reglada'],
    'Formadora de competencias digitales · Pedagogía y desarrollo web',
    'Pedagoga y desarrolladora web junior. En Academia Ribeira impartí cursos de ofimática e internet a grupos de unas 15 personas adultas, y tengo experiencia formando a grupos y explicando la tecnología de forma sencilla. He completado el CFGS de Desarrollo de Aplicaciones Web y un curso de IA aplicada con agentes.',
    sel_formadora,
    ahora - interval '1 hour',
    ahora - interval '1 hour'
  )
  returning id into v_formadora;

  -- «Frontend junior»: etiquetas Web, React e IA, más Inglés B2 marcado a mano.
  insert into public.versiones
    (user_id, nombre, plantilla, etiquetas, titular, resumen, elementos, creado_en, actualizado_en)
  values (
    uid,
    'Frontend junior',
    'moderna',
    array['Web', 'React', 'IA'],
    'Desarrolladora frontend junior · React, Next.js y TypeScript',
    'Desarrolladora web junior con el CFGS de Desarrollo de Aplicaciones Web. En mis prácticas en Estudio Faro Digital maqueté 6 páginas de aterrizaje en React y Next.js a partir de diseños en Figma y mejoré la accesibilidad de la web principal de 72 a 95 en Lighthouse. Trabajo con TypeScript, Supabase y Git, y uso IA y agentes para trabajar más rápido sin perder calidad.',
    sel_frontend,
    ahora - interval '30 minutes',
    ahora - interval '30 minutes'
  )
  returning id into v_frontend;

  -- 5 · Candidaturas (empresas ficticias; hoy es 2026-12-10 en la historia de la demo).
  insert into public.candidaturas
    (user_id, empresa, puesto, enlace, fecha, estado, version_id, notas)
  values
    (uid, 'Estudio Pixel Ejemplo', 'Desarrolladora frontend junior',
     'https://example.com/ofertas/frontend-junior', '2026-12-02', 'enviada', v_frontend,
     'Oferta en remoto. Enviada con la versión «Frontend junior».'),
    (uid, 'Fundación Aprende Ejemplo', 'Formadora de competencias digitales',
     'https://example.com/empleo/formadora-digital', '2026-11-20', 'entrevista', v_formadora,
     'Primera entrevista por videollamada el 15 de diciembre.'),
    (uid, 'Ondaverde Ejemplo Tech', 'Desarrolladora web junior (React)',
     'https://example.org/trabajo/react-junior', '2026-12-09', 'pendiente', null,
     'Revisar los requisitos y adaptar el CV antes de enviarla.'),
    (uid, 'Comercio Imaginario S. L.', 'Técnica de soporte web',
     null, '2026-10-28', 'descartada', null,
     'Pedían tres años de experiencia en soporte.');
end
$$;

// Formas de las filas que devuelve Supabase (ver supabase/schema.sql).
// El equipo añade aquí un tipo por cada tabla nueva.

/** Estado que devuelven las Server Actions de formularios. */
export type EstadoFormulario = {
  ok?: boolean;
  error?: string;
  mensaje?: string;
  errores?: Record<string, string>;
  valores?: Record<string, string>;
};

/** Fila de la tabla `perfiles` (una por persona). Opcionales vacíos = null. */
export type Perfil = {
  user_id: string;
  nombre: string;
  titular: string | null;
  correo_contacto: string | null;
  telefono: string | null;
  ubicacion: string | null;
  resumen: string | null;
  linkedin: string | null;
  github: string | null;
  portfolio: string | null;
  creado_en: string;
  actualizado_en: string;
};

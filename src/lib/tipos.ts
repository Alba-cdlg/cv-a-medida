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

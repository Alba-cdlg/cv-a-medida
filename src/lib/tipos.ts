// Formas de las filas que devuelve Supabase (ver supabase/schema.sql).
// El equipo añade aquí un tipo por cada tabla nueva.

import type { PropuestaVersion } from "@/lib/ia/respuestas";
import type { RevisionImportacion } from "@/lib/importar";
import type { EstadoCandidatura, Plantilla, TipoElemento } from "@/lib/validation";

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

/**
 * Fila de la tabla `elementos`. Las fechas son `AAAA-MM-01` (mes y año);
 * `fecha_fin` null con `fecha_inicio` = "actualidad". Opcionales vacíos = null.
 */
export type Elemento = {
  id: string;
  user_id: string;
  tipo: TipoElemento;
  titulo: string;
  entidad: string | null;
  fecha_inicio: string | null;
  fecha_fin: string | null;
  descripcion: string | null;
  enlace: string | null;
  etiquetas: string[];
  creado_en: string;
  actualizado_en: string;
};

/**
 * Fila de la tabla `versiones`. `elementos` es la lista ordenada de ids de los elementos
 * incluidos (todos de la misma persona). `resumen` y `titular` vacíos = null (en el CV se
 * usan los del perfil).
 */
export type Version = {
  id: string;
  user_id: string;
  nombre: string;
  plantilla: Plantilla;
  etiquetas: string[];
  titular: string | null;
  resumen: string | null;
  elementos: string[];
  creado_en: string;
  actualizado_en: string;
};

/**
 * Fila de la tabla `candidaturas`. `fecha` es `AAAA-MM-DD`. `version_id` es la versión del CV
 * usada (de la misma persona) o null si no hay o se ha borrado. Opcionales vacíos = null.
 */
export type Candidatura = {
  id: string;
  user_id: string;
  empresa: string;
  puesto: string;
  enlace: string | null;
  fecha: string;
  estado: EstadoCandidatura;
  version_id: string | null;
  notas: string | null;
  creado_en: string;
  actualizado_en: string;
};

/** Fila de la tabla `usos_ia`: un intento de usar la IA (cuenta para el límite diario). */
export type UsoIA = {
  id: number;
  user_id: string;
  creado_en: string;
};

/**
 * Estado de la acción que pide a la IA una versión adaptada a una oferta (C2). La
 * propuesta no se guarda: la persona la revisa en el formulario de versión. `n` cuenta las
 * propuestas recibidas, para volver a montar el formulario con cada una nueva.
 */
export type EstadoPropuestaOferta = {
  error?: string;
  errores?: Record<string, string>;
  mensaje?: string;
  propuesta?: PropuestaVersion;
  n?: number;
};

/**
 * Estado de la acción que pide a la IA la propuesta de importar un CV (C3). La propuesta no
 * se guarda: la persona marca qué guarda y pulsa «Guardar seleccionados». `n` cuenta las
 * propuestas recibidas, para volver a montar la revisión con cada una nueva.
 */
export type EstadoImportacion = {
  error?: string;
  errores?: Record<string, string>;
  mensaje?: string;
  revision?: RevisionImportacion;
  n?: number;
};

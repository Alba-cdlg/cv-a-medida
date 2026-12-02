// Lógica de las versiones del CV. Funciones puras: sin Supabase ni Next.

import { agruparElementos } from "@/lib/elementos";
import type { Elemento, EstadoFormulario } from "@/lib/tipos";
import type { Plantilla } from "@/lib/validation";

/** Nombre visible de cada plantilla. */
export const NOMBRES_PLANTILLA: Record<Plantilla, string> = {
  clasica: "Clásica",
  moderna: "Moderna",
  ats: "ATS (texto sencillo)",
};

type ConEtiquetas = Pick<Elemento, "id" | "etiquetas">;

/**
 * Ids de los elementos que tienen alguna de las etiquetas elegidas (sin distinguir
 * mayúsculas), en el mismo orden en que llegan. Sin etiquetas elegidas no devuelve ninguno.
 */
export function preseleccionarElementos(elementos: ConEtiquetas[], etiquetas: string[]): string[] {
  const buscadas = new Set(etiquetas.map((e) => e.toLowerCase()));
  if (buscadas.size === 0) return [];
  return elementos
    .filter((e) => e.etiquetas.some((x) => buscadas.has(x.toLowerCase())))
    .map((e) => e.id);
}

/**
 * Cambios hechos a mano sobre la preselección por etiquetas: elementos marcados que no
 * tienen las etiquetas y elementos con las etiquetas que se han desmarcado.
 */
export type AjustesSeleccion = { marcados: string[]; desmarcados: string[] };

export const SIN_AJUSTES: AjustesSeleccion = { marcados: [], desmarcados: [] };

/**
 * Elementos incluidos en la versión: los preseleccionados por las etiquetas, más los
 * marcados a mano, menos los desmarcados a mano. Devuelve los ids en el orden de entrada.
 */
export function calcularSeleccion(
  elementos: ConEtiquetas[],
  etiquetas: string[],
  ajustes: AjustesSeleccion,
): string[] {
  const preseleccion = new Set(preseleccionarElementos(elementos, etiquetas));
  const marcados = new Set(ajustes.marcados);
  const desmarcados = new Set(ajustes.desmarcados);
  return elementos
    .map((e) => e.id)
    .filter((id) => (preseleccion.has(id) || marcados.has(id)) && !desmarcados.has(id));
}

/**
 * Apunta que la persona ha marcado (`incluido` = true) o desmarcado un elemento a mano.
 * Devuelve unos ajustes nuevos, sin modificar los recibidos.
 */
export function alternarElemento(
  ajustes: AjustesSeleccion,
  id: string,
  incluido: boolean,
): AjustesSeleccion {
  const marcados = ajustes.marcados.filter((x) => x !== id);
  const desmarcados = ajustes.desmarcados.filter((x) => x !== id);
  return incluido
    ? { marcados: [...marcados, id], desmarcados }
    : { marcados, desmarcados: [...desmarcados, id] };
}

type Ordenable = Pick<Elemento, "id" | "tipo" | "fecha_inicio" | "fecha_fin" | "creado_en">;

export type ResultadoIncluidos = { ok: true; ids: string[] } | { ok: false; ajenos: string[] };

/**
 * Comprueba que todos los ids elegidos son elementos de la persona (`propios`, leídos de la
 * base de datos, nunca del formulario) y los devuelve en el orden del CV: por tipo y, dentro
 * de cada tipo, del más reciente al más antiguo. Si alguno no es suyo (o ya no existe),
 * devuelve la lista de esos ids.
 */
export function ordenarIncluidos(propios: Ordenable[], ids: string[]): ResultadoIncluidos {
  const existentes = new Set(propios.map((e) => e.id.toLowerCase()));
  const elegidos = new Set(ids.map((id) => id.toLowerCase()));
  const ajenos = [...elegidos].filter((id) => !existentes.has(id));
  if (ajenos.length > 0) return { ok: false, ajenos };
  const orden = agruparElementos(propios.filter((e) => elegidos.has(e.id.toLowerCase())))
    .flatMap((g) => g.elementos)
    .map((e) => e.id);
  return { ok: true, ids: orden };
}

/** "1 elemento", "3 elementos", "0 elementos". */
export function contarElementos(n: number): string {
  return n === 1 ? "1 elemento" : `${n} elementos`;
}

/**
 * Clave con la que se monta el editor de `FormularioVersion`. Solo cambia (y vacía el
 * formulario) cuando un envío crea una versión; si un envío falla, se mantiene la clave
 * anterior para no perder lo escrito, aunque antes hubiera un envío correcto.
 */
export function claveEditorVersion(claveAnterior: string, estado: EstadoFormulario): string {
  const id = estado.valores?.id;
  return estado.ok && id ? id : claveAnterior;
}

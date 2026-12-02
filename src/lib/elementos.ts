// Presentación de los elementos de la trayectoria. Funciones puras: sin Supabase ni Next.

import type { Elemento } from "@/lib/tipos";
import { TIPOS_ELEMENTO, type TipoElemento } from "@/lib/validation";

/** Nombre de cada tipo en singular (para el formulario) y en plural (para los grupos). */
export const NOMBRES_TIPO: Record<TipoElemento, { singular: string; plural: string }> = {
  experiencia: { singular: "Experiencia", plural: "Experiencia" },
  formacion: { singular: "Formación", plural: "Formación" },
  curso: { singular: "Curso", plural: "Cursos" },
  proyecto: { singular: "Proyecto", plural: "Proyectos" },
  aptitud: { singular: "Aptitud", plural: "Aptitudes" },
};

type ConFechas = Pick<Elemento, "fecha_inicio" | "fecha_fin" | "creado_en">;

/**
 * Orden de un listado de CV: primero los que siguen en curso ("actualidad"), luego por la
 * fecha más reciente (fin, o inicio si no hay fin) y, al final, los que no tienen fechas.
 * Los empates se deshacen por fecha de inicio y después por fecha de creación (descendente).
 */
export function compararElementos(a: ConFechas, b: ConFechas): number {
  const rango = (e: ConFechas) => (e.fecha_inicio === null ? 2 : e.fecha_fin === null ? 0 : 1);
  const desc = (x: string | null, y: string | null) => (y ?? "").localeCompare(x ?? "");
  return (
    rango(a) - rango(b) ||
    desc(a.fecha_fin ?? a.fecha_inicio, b.fecha_fin ?? b.fecha_inicio) ||
    desc(a.fecha_inicio, b.fecha_inicio) ||
    desc(a.creado_en, b.creado_en)
  );
}

export type GrupoElementos<T> = { tipo: TipoElemento; nombre: string; elementos: T[] };

/**
 * Agrupa los elementos por tipo, en el orden de TIPOS_ELEMENTO, y ordena cada grupo con
 * `compararElementos`. Solo devuelve los grupos que tienen algún elemento.
 */
export function agruparElementos<T extends ConFechas & Pick<Elemento, "tipo">>(
  elementos: T[],
): GrupoElementos<T>[] {
  return TIPOS_ELEMENTO.map((tipo) => ({
    tipo,
    nombre: NOMBRES_TIPO[tipo].plural,
    elementos: elementos.filter((e) => e.tipo === tipo).sort(compararElementos),
  })).filter((g) => g.elementos.length > 0);
}

const MESES = [
  "ene.", "feb.", "mar.", "abr.", "mayo", "jun.",
  "jul.", "ago.", "sept.", "oct.", "nov.", "dic.",
];

/** "2023-09-01" → "sept. 2023". Devuelve "" si la fecha no tiene el formato esperado. */
export function formatearMes(fecha: string): string {
  const partes = /^(\d{4})-(\d{2})/.exec(fecha);
  if (!partes) return "";
  const mes = MESES[Number(partes[2]) - 1];
  return mes ? `${mes} ${partes[1]}` : "";
}

/**
 * Texto del periodo de un elemento: "sept. 2023 – actualidad", "ene. 2020 – jun. 2022",
 * "mayo 2021" (si empieza y acaba el mismo mes) o "" si no tiene fechas.
 */
export function formatearPeriodo(inicio: string | null, fin: string | null): string {
  if (inicio === null) return "";
  const desde = formatearMes(inicio);
  if (fin === null) return `${desde} – actualidad`;
  const hasta = formatearMes(fin);
  return desde === hasta ? desde : `${desde} – ${hasta}`;
}

// Presentación de los elementos de la trayectoria. Funciones puras: sin Supabase ni Next.

import type { Elemento } from "@/lib/tipos";
import { TIPOS_ELEMENTO, type DatosElemento, type TipoElemento } from "@/lib/validation";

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

/** Clave para comparar etiquetas sin distinguir mayúsculas (igual que `parsearEtiquetas`). */
const claveEtiqueta = (etiqueta: string) => etiqueta.toLowerCase();

/**
 * Etiquetas que usa la persona, sin repetir (sin distinguir mayúsculas) y en orden
 * alfabético. Si una etiqueta aparece escrita de varias formas ("IA" e "ia"), se queda con
 * la que lleva mayúsculas, para que el resultado no dependa del orden de entrada.
 */
export function etiquetasDisponibles(elementos: Pick<Elemento, "etiquetas">[]): string[] {
  const ordenadas = elementos
    .flatMap((e) => e.etiquetas)
    .sort((a, b) => a.localeCompare(b, "es", { sensitivity: "base" }) || b.localeCompare(a, "es"));
  const vistas = new Set<string>();
  return ordenadas.filter((etiqueta) => {
    const clave = claveEtiqueta(etiqueta);
    if (vistas.has(clave)) return false;
    vistas.add(clave);
    return true;
  });
}

/**
 * Deja solo los elementos que tienen la etiqueta indicada (sin distinguir mayúsculas),
 * en el mismo orden en que llegan. Sin etiqueta (`null` o vacía) devuelve todos.
 */
export function filtrarPorEtiqueta<T extends Pick<Elemento, "etiquetas">>(
  elementos: T[],
  etiqueta: string | null,
): T[] {
  if (etiqueta === null || etiqueta === "") return [...elementos];
  const buscada = claveEtiqueta(etiqueta);
  return elementos.filter((e) => e.etiquetas.some((x) => claveEtiqueta(x) === buscada));
}

/**
 * Valores de texto para rellenar el formulario de un elemento a partir de sus datos
 * guardados: fechas como `AAAA-MM` (lo que espera `<input type="month">`), etiquetas
 * separadas por comas y los campos vacíos (`null`) como "".
 */
export function valoresFormularioElemento(datos: DatosElemento): Record<keyof DatosElemento, string> {
  const mes = (fecha: string | null) => (fecha === null ? "" : fecha.slice(0, 7));
  return {
    tipo: datos.tipo,
    titulo: datos.titulo,
    entidad: datos.entidad ?? "",
    fecha_inicio: mes(datos.fecha_inicio),
    fecha_fin: mes(datos.fecha_fin),
    descripcion: datos.descripcion ?? "",
    enlace: datos.enlace ?? "",
    etiquetas: datos.etiquetas.join(", "),
  };
}

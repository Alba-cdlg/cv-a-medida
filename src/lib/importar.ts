// Importar un CV (C3): preparar la revisión de la propuesta de la IA y leer lo marcado.
// Funciones puras: sin Supabase, sin IA y sin Next.

import { NOMBRES_TIPO, formatearPeriodo, valoresFormularioElemento } from "@/lib/elementos";
import type { PropuestaImportacion } from "@/lib/ia/respuestas";
import type { Elemento, Perfil } from "@/lib/tipos";
import {
  CAMPOS_PERFIL_IMPORTABLES,
  TIPOS_ELEMENTO,
  type CampoPerfilImportable,
  type DatosElemento,
  type EntradaImportacion,
  type TipoElemento,
} from "@/lib/validation";

/** Nombre visible de cada campo del perfil que se puede importar. */
export const NOMBRES_CAMPO_PERFIL: Record<CampoPerfilImportable, string> = {
  nombre: "Nombre",
  titular: "Titular",
  resumen: "Resumen",
  linkedin: "LinkedIn",
  github: "GitHub",
  portfolio: "Portfolio",
};

/** Nota que acompaña a un elemento propuesto que ya parece estar guardado. */
export const NOTA_PARECIDO = "Ya tienes uno parecido";

type ParaComparar = Pick<Elemento, "tipo" | "titulo" | "entidad">;

/** Texto sin mayúsculas ni espacios (ni en los extremos ni entre palabras). */
function sinMayusculasNiEspacios(valor: string | null): string {
  return (valor ?? "").toLocaleLowerCase("es").replace(/\s+/g, "");
}

/**
 * true si `propuesto` coincide con alguno de `existentes`: mismo tipo y mismo título y
 * entidad sin distinguir mayúsculas ni espacios (sin entidad = entidad vacía).
 */
export function esParecido(propuesto: ParaComparar, existentes: readonly ParaComparar[]): boolean {
  const titulo = sinMayusculasNiEspacios(propuesto.titulo);
  const entidad = sinMayusculasNiEspacios(propuesto.entidad);
  return existentes.some(
    (e) =>
      e.tipo === propuesto.tipo &&
      sinMayusculasNiEspacios(e.titulo) === titulo &&
      sinMayusculasNiEspacios(e.entidad) === entidad,
  );
}

/** Un elemento propuesto, listo para mostrarlo con su casilla. */
export type ElementoRevision = {
  /** Lo que se envía al marcarlo: JSON con los valores del formulario de elemento. */
  valor: string;
  titulo: string;
  /** Entidad y periodo («Acme · sept. 2021 – actualidad»), o "". */
  meta: string;
  descripcion: string | null;
  etiquetas: string[];
  /** Coincide con uno ya guardado: sale desmarcado y con `NOTA_PARECIDO`. */
  parecido: boolean;
  marcado: boolean;
};

export type GrupoRevision = { tipo: TipoElemento; nombre: string; elementos: ElementoRevision[] };

/** Un campo del perfil propuesto, con el valor que tiene ahora la persona. */
export type CampoPerfilRevision = {
  campo: CampoPerfilImportable;
  nombre: string;
  propuesto: string;
  /** Valor guardado ahora (null si está vacío). */
  actual: string | null;
  /** Marcado si ahora está vacío; desmarcado si ya tiene valor. */
  marcado: boolean;
};

export type RevisionImportacion = { perfil: CampoPerfilRevision[]; grupos: GrupoRevision[] };

/** Perfil guardado, solo con los campos que se pueden importar. */
export type PerfilActual = Pick<Perfil, CampoPerfilImportable> | null;

/** Valor de un campo del perfil guardado (null si no hay perfil o está vacío). */
function valorActual(perfil: PerfilActual, campo: CampoPerfilImportable): string | null {
  const valor = perfil?.[campo] ?? null;
  return valor === null || valor.trim() === "" ? null : valor;
}

/**
 * Campos del perfil propuestos (solo los que trae la IA), con su valor actual al lado: los
 * que ya tienen valor salen desmarcados y los vacíos, marcados.
 */
export function revisionPerfil(
  propuesto: PropuestaImportacion["perfil"],
  actual: PerfilActual,
): CampoPerfilRevision[] {
  return CAMPOS_PERFIL_IMPORTABLES.flatMap((campo) => {
    const valor = propuesto[campo];
    if (valor === null) return [];
    const ahora = valorActual(actual, campo);
    return [
      { campo, nombre: NOMBRES_CAMPO_PERFIL[campo], propuesto: valor, actual: ahora, marcado: ahora === null },
    ];
  });
}

/** Elemento propuesto listo para la revisión (marcado salvo que se parezca a uno guardado). */
export function elementoRevision(
  elemento: DatosElemento,
  existentes: readonly ParaComparar[],
): ElementoRevision {
  const parecido = esParecido(elemento, existentes);
  const periodo = formatearPeriodo(elemento.fecha_inicio, elemento.fecha_fin);
  return {
    valor: JSON.stringify(valoresFormularioElemento(elemento)),
    titulo: elemento.titulo,
    meta: [elemento.entidad, periodo].filter(Boolean).join(" · "),
    descripcion: elemento.descripcion,
    etiquetas: elemento.etiquetas,
    parecido,
    marcado: !parecido,
  };
}

/**
 * Prepara la revisión de una propuesta: campos del perfil con su valor actual y elementos
 * agrupados por tipo (en el orden de `TIPOS_ELEMENTO` y, dentro, en el de la IA), cada uno
 * marcado o no según `revisionPerfil` y `elementoRevision`. Solo grupos con elementos.
 */
export function prepararRevision(
  propuesta: PropuestaImportacion,
  existentes: readonly ParaComparar[],
  perfilActual: PerfilActual,
): RevisionImportacion {
  return {
    perfil: revisionPerfil(propuesta.perfil, perfilActual),
    grupos: TIPOS_ELEMENTO.map((tipo) => ({
      tipo,
      nombre: NOMBRES_TIPO[tipo].plural,
      elementos: propuesta.elementos
        .filter((e) => e.tipo === tipo)
        .map((e) => elementoRevision(e, existentes)),
    })).filter((g) => g.elementos.length > 0),
  };
}

/** Nombre del campo del formulario de revisión para cada campo del perfil. */
export function nombreCampoPerfil(campo: CampoPerfilImportable): string {
  return `perfil_${campo}`;
}

/** Lo mínimo de `FormData` que hace falta para leer la revisión (fácil de simular en tests). */
type LectorFormulario = {
  get: (nombre: string) => unknown;
  getAll: (nombre: string) => unknown[];
};

/**
 * Lee del formulario de revisión lo marcado: los elementos (`elemento`, uno por casilla
 * marcada) y los campos del perfil (`perfil_<campo>`, solo llegan los marcados). No valida:
 * eso lo hace `validarImportacion`.
 */
export function leerSeleccionImportacion(formulario: LectorFormulario): EntradaImportacion {
  const perfil: EntradaImportacion["perfil"] = {};
  for (const campo of CAMPOS_PERFIL_IMPORTABLES) {
    const valor = formulario.get(nombreCampoPerfil(campo));
    if (valor !== null && valor !== undefined) perfil[campo] = valor;
  }
  return { elementos: formulario.getAll("elemento"), perfil };
}

/** Mensaje tras guardar una importación: cuántos elementos y si se ha actualizado el perfil. */
export function mensajeImportacionGuardada(elementos: number, perfil: boolean): string {
  if (elementos === 0)
    return perfil ? "Se han guardado los datos marcados de tu perfil." : "No se ha guardado nada.";
  const cuantos = elementos === 1 ? "Se ha guardado 1 elemento" : `Se han guardado ${elementos} elementos`;
  return perfil
    ? `${cuantos} en tu trayectoria y los datos marcados de tu perfil.`
    : `${cuantos} en tu trayectoria.`;
}

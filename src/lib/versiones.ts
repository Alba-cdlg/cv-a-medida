// Lógica de las versiones del CV. Funciones puras: sin Supabase ni Next.

import { agruparElementos, formatearPeriodo } from "@/lib/elementos";
import type { PropuestaVersion } from "@/lib/ia/respuestas";
import type { Elemento, EstadoFormulario } from "@/lib/tipos";
import type { Plantilla, TipoElemento } from "@/lib/validation";

/** Nombre visible de cada plantilla. */
export const NOMBRES_PLANTILLA: Record<Plantilla, string> = {
  clasica: "Clásica",
  moderna: "Moderna",
  ats: "ATS (texto sencillo)",
};

/** Mensaje fijo al borrar cuando el id no es válido o no hay ninguna versión propia con ese id. */
export const VERSION_NO_ENCONTRADA =
  "No hemos encontrado esa versión entre las tuyas. Puede que ya se haya borrado.";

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

/**
 * Ordena `ids` según `orden` (por ejemplo, el orden que propone la IA), sin distinguir
 * mayúsculas. Los ids que no están en `orden` van al final, en el orden en que llegan. No
 * añade ni quita ids: solo los reordena.
 */
export function ordenarSegun(ids: string[], orden: string[]): string[] {
  const posicion = new Map<string, number>();
  orden.forEach((id, i) => {
    const clave = id.toLowerCase();
    if (!posicion.has(clave)) posicion.set(clave, i);
  });
  const fuera = orden.length;
  return ids
    .map((id, i) => ({ id, i, p: posicion.get(id.toLowerCase()) ?? fuera }))
    .sort((a, b) => a.p - b.p || a.i - b.i)
    .map((x) => x.id);
}

/**
 * Sube (`-1`) o baja (`1`) un elemento en la lista `ids`, cambiándolo de sitio con el
 * elemento más cercano del mismo tipo (en el CV cada tipo es una sección aparte). Si no
 * hay a dónde moverlo, o el id no está, devuelve la lista igual. No modifica la recibida.
 */
export function moverDentroDelTipo(
  ids: string[],
  tipoDe: ReadonlyMap<string, string>,
  id: string,
  direccion: -1 | 1,
): string[] {
  const lista = [...ids];
  const desde = lista.indexOf(id);
  if (desde === -1) return lista;
  const tipo = tipoDe.get(id);
  for (let j = desde + direccion; j >= 0 && j < lista.length; j += direccion) {
    if (tipoDe.get(lista[j]) !== tipo) continue;
    [lista[desde], lista[j]] = [lista[j], lista[desde]];
    break;
  }
  return lista;
}

/** Elemento de la trayectoria tal como se muestra para elegirlo en una versión. */
export type ElementoParaElegir = {
  id: string;
  titulo: string;
  meta: string;
  etiquetas: string[];
};

/** Elementos de un mismo tipo, ya ordenados como en el CV. */
export type GrupoParaElegir = { tipo: TipoElemento; nombre: string; elementos: ElementoParaElegir[] };

type ParaElegir = Pick<
  Elemento,
  "id" | "tipo" | "titulo" | "entidad" | "fecha_inicio" | "fecha_fin" | "etiquetas" | "creado_en"
>;

/**
 * Agrupa la trayectoria por tipo (en el orden del CV) y prepara cada elemento para el
 * formulario de versión: título, una línea con entidad y periodo, y sus etiquetas.
 */
export function gruposParaElegir(elementos: ParaElegir[]): GrupoParaElegir[] {
  return agruparElementos(elementos).map((g) => ({
    tipo: g.tipo,
    nombre: g.nombre,
    elementos: g.elementos.map((e) => ({
      id: e.id,
      titulo: e.titulo,
      meta: [e.entidad, formatearPeriodo(e.fecha_inicio, e.fecha_fin)].filter(Boolean).join(" · "),
      etiquetas: e.etiquetas,
    })),
  }));
}

/**
 * Motivo que dio la IA para incluir el elemento `id` en la propuesta (C2.4), o null si no lo
 * propuso ella (por ejemplo, si la persona lo ha marcado a mano) o no trae motivo. Solo lee
 * claves propias de `motivos` (nunca de su prototipo) y no devuelve textos vacíos.
 */
export function motivoDeElemento(
  motivos: Readonly<Record<string, string>> | undefined,
  id: string,
): string | null {
  if (!motivos || !Object.hasOwn(motivos, id)) return null;
  const motivo = motivos[id].trim();
  return motivo === "" ? null : motivo;
}

/**
 * Valores con los que empieza el formulario de versión cuando viene de una propuesta de la
 * IA. `motivos` (id → por qué lo propone la IA) solo se muestra: no se envía ni se guarda.
 */
export type PropuestaFormulario = {
  nombre: string;
  titular: string;
  resumen: string;
  elementos: string[];
  motivos?: Record<string, string>;
};

/**
 * Pasa una propuesta de la IA ya validada al formulario de versión (C2.6a): nombre, titular
 * y resumen adaptados (editables) y los elementos en el orden propuesto, con sus motivos.
 * Las palabras clave que faltan no van al formulario: solo se muestran como información.
 */
export function propuestaParaFormulario(propuesta: PropuestaVersion): PropuestaFormulario {
  return {
    nombre: propuesta.nombre,
    titular: propuesta.titular,
    resumen: propuesta.resumen,
    elementos: [...propuesta.elementos],
    motivos: { ...propuesta.motivos },
  };
}

/** Estado inicial de los campos del editor de versión. */
export type ValoresInicialesVersion = {
  nombre: string;
  titular: string;
  resumen: string;
  ajustes: AjustesSeleccion;
  orden: string[];
};

/**
 * Valores iniciales del editor de versión. Sin propuesta, todo vacío. Con propuesta, los
 * textos se precargan (la persona puede cambiarlos antes de guardar) y sus elementos entran
 * como marcados a mano, en el orden propuesto, para que se puedan desmarcar como cualquiera.
 */
export function valoresInicialesVersion(propuesta?: PropuestaFormulario): ValoresInicialesVersion {
  if (!propuesta) return { nombre: "", titular: "", resumen: "", ajustes: SIN_AJUSTES, orden: [] };
  return {
    nombre: propuesta.nombre,
    titular: propuesta.titular,
    resumen: propuesta.resumen,
    ajustes: { marcados: [...propuesta.elementos], desmarcados: [] },
    orden: [...propuesta.elementos],
  };
}

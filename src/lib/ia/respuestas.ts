// Validación de lo que devuelve la IA (funciones puras). Nada de la IA se usa sin pasar
// por aquí; si no es válido, se muestra un error amable y no se guarda nada.

import { LIMITES_VERSION } from "@/lib/validation";
import type { DatosPersonaIA } from "./prompts";

/** Convierte el texto de la IA en JSON. Acepta que venga dentro de ```json ... ```. null si no es JSON. */
export function extraerJson(texto: string): unknown {
  let limpio = texto.trim();
  const bloque = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(limpio);
  if (bloque) limpio = bloque[1];
  if (limpio === "") return null;
  try {
    return JSON.parse(limpio) as unknown;
  } catch {
    return null;
  }
}

/** true si es un objeto JSON (no null ni array). */
export function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

/**
 * Lee un texto opcional de la respuesta: recorta espacios; vacío o que no sea texto = null.
 * Si pasa de `maximo` caracteres se corta (la persona lo revisa antes de guardar).
 */
export function leerTexto(valor: unknown, maximo: number): string | null {
  if (typeof valor !== "string") return null;
  const limpio = valor.trim();
  if (limpio === "") return null;
  return Array.from(limpio).slice(0, maximo).join("");
}

/**
 * Lee una lista de textos: ignora lo que no sea texto, vacíos y repetidos (sin distinguir
 * mayúsculas) y se queda con los `maximo` primeros, cada uno de `maximoLongitud` como mucho.
 */
export function leerListaTextos(valor: unknown, maximo: number, maximoLongitud: number): string[] {
  if (!Array.isArray(valor)) return [];
  const vistos = new Set<string>();
  const lista: string[] = [];
  for (const item of valor) {
    if (lista.length >= maximo) break;
    const texto = leerTexto(item, maximoLongitud);
    if (texto === null) continue;
    const clave = texto.toLocaleLowerCase("es");
    if (vistos.has(clave)) continue;
    vistos.add(clave);
    lista.push(texto);
  }
  return lista;
}

/**
 * Comprobación de no-invención: de los ids que propone la IA se queda solo con los que
 * existen de verdad en `existentes` (los elementos de la persona), sin repetir y en el
 * orden propuesto. Lo que no sea texto o no exista se descarta.
 */
export function filtrarIdsExistentes(ids: unknown, existentes: Iterable<string>): string[] {
  if (!Array.isArray(ids)) return [];
  const validos = new Set(existentes);
  const resultado: string[] = [];
  for (const id of ids) {
    if (typeof id !== "string") continue;
    const limpio = id.trim();
    if (validos.has(limpio) && !resultado.includes(limpio)) resultado.push(limpio);
  }
  return resultado;
}

/**
 * Interpreta el texto de la IA con el validador concreto de cada tarea (C2, C3...).
 * Devuelve null si no es JSON o si el validador lo rechaza.
 */
export function validarRespuesta<T>(texto: string, validar: (json: unknown) => T | null): T | null {
  const json = extraerJson(texto);
  if (json === null) return null;
  return validar(json);
}

/** Texto en minúsculas y sin tildes, para buscar palabras sin que importen esos detalles. */
function normalizarParaBuscar(valor: string): string {
  return valor.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("es");
}

/**
 * true si `palabra` aparece en `texto` como palabra o expresión completa, sin distinguir
 * mayúsculas ni tildes ("Java" no aparece en "JavaScript"; "node.js" sí en "Node.js").
 */
export function apareceEn(palabra: string, texto: string): boolean {
  const buscada = normalizarParaBuscar(palabra.trim());
  if (buscada === "") return false;
  const escapada = buscada.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^\\p{L}\\p{N}])${escapada}(?=$|[^\\p{L}\\p{N}])`, "u").test(
    normalizarParaBuscar(texto),
  );
}

/** Todo el texto de los datos de la persona enviados a la IA, para buscar palabras en él. */
export function textoDeLaPersona(datos: DatosPersonaIA): string {
  const partes: string[] = [];
  if (datos.perfil) partes.push(datos.perfil.titular ?? "", datos.perfil.resumen ?? "");
  for (const e of datos.elementos)
    partes.push(e.titulo, e.entidad ?? "", e.descripcion ?? "", ...e.etiquetas);
  return partes.filter((p) => p !== "").join("\n");
}

/** Máximos de la lista de palabras clave que faltan (C2). */
export const LIMITES_PALABRAS_CLAVE = { cantidad: 30, longitud: 60 } as const;

/** Propuesta de versión adaptada a una oferta (C2), ya validada. La persona la revisa. */
export type PropuestaVersion = {
  nombre: string;
  resumen: string;
  /** Ids de elementos que existen, sin repetir, en el orden propuesto. */
  elementos: string[];
  /** Palabras clave de la oferta que no están en la información de la persona. Solo informativas. */
  palabrasQueFaltan: string[];
};

/**
 * Valida la respuesta de la IA para la C2. Devuelve null si no tiene la forma pedida
 * (sin nombre o sin lista de elementos). Además:
 * - descarta los ids de elementos que no existen en los datos enviados (no-invención);
 * - recorta nombre y resumen a los límites de una versión;
 * - de las palabras clave, se queda solo con las que aparecen en la oferta y no aparecen
 *   en la información de la persona.
 */
export function validarPropuestaVersion(
  json: unknown,
  contexto: { datosPersona: DatosPersonaIA; oferta: string },
): PropuestaVersion | null {
  if (!esObjeto(json)) return null;
  const nombre = leerTexto(json.nombre, LIMITES_VERSION.nombre);
  if (nombre === null || !Array.isArray(json.elementos)) return null;

  const existentes = contexto.datosPersona.elementos.map((e) => e.id);
  const elementos = filtrarIdsExistentes(json.elementos, existentes).slice(
    0,
    LIMITES_VERSION.elementos,
  );

  const textoPersona = textoDeLaPersona(contexto.datosPersona);
  const palabrasQueFaltan = leerListaTextos(
    json.palabras_clave_que_faltan,
    LIMITES_PALABRAS_CLAVE.cantidad,
    LIMITES_PALABRAS_CLAVE.longitud,
  ).filter((p) => apareceEn(p, contexto.oferta) && !apareceEn(p, textoPersona));

  return {
    nombre,
    resumen: leerTexto(json.resumen, LIMITES_VERSION.resumen) ?? "",
    elementos,
    palabrasQueFaltan,
  };
}

// Validación de lo que devuelve la IA (funciones puras). Nada de la IA se usa sin pasar
// por aquí; si no es válido, se muestra un error amable y no se guarda nada.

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

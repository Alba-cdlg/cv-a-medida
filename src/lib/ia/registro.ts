// Registro de los fallos de la IA en los logs del servidor (terminal en local, Runtime Logs
// en Vercel). Siempre con el prefijo [IA] y en cualquier entorno, para poder saber en
// producción por qué se ha mostrado «La IA no está disponible ahora mismo».
// Nunca se registra la clave, el prompt ni datos de la persona: solo modelo, código y un
// mensaje corto ya limpio.

export const PREFIJO_REGISTRO = "[IA]";

/** Largo máximo de un mensaje externo (de Gemini o de Supabase) en el log. */
export const LARGO_MAXIMO_REGISTRO = 300;

/**
 * Deja un mensaje externo listo para el log: tapa cada secreto no vacío (por ejemplo, la
 * clave) con «[clave oculta]», junta los saltos de línea en espacios y lo recorta a
 * `maximo` caracteres.
 */
export function textoSeguro(
  mensaje: string,
  secretos: readonly string[] = [],
  maximo: number = LARGO_MAXIMO_REGISTRO,
): string {
  let limpio = mensaje;
  for (const secreto of secretos) {
    if (secreto !== "") limpio = limpio.split(secreto).join("[clave oculta]");
  }
  limpio = limpio.replace(/\s+/g, " ").trim();
  return Array.from(limpio).slice(0, Math.max(0, maximo)).join("");
}

/**
 * Describe un error de Supabase para el log: solo su código y su mensaje (recortado), nunca
 * `details` ni `hint`, que pueden traer la fila con datos de la persona.
 */
export function describirErrorBd(error: unknown): string {
  if (error instanceof Error) return textoSeguro(error.message, [], 200) || "error sin mensaje";
  if (typeof error !== "object" || error === null) return "error desconocido";
  const { code, message } = error as { code?: unknown; message?: unknown };
  const partes = [code, message]
    .filter((parte): parte is string => typeof parte === "string" && parte.trim() !== "")
    .map((parte) => textoSeguro(parte, [], 200));
  return partes.length > 0 ? partes.join(" · ") : "error sin código";
}

/** Fallo que acaba (o puede acabar) en un mensaje de error para la persona. */
export function registrarErrorIA(texto: string): void {
  console.error(`${PREFIJO_REGISTRO} ${texto}`);
}

/** Aviso que no impide seguir (cambio de modelo, reintento sin esquema). */
export function registrarAvisoIA(texto: string): void {
  console.warn(`${PREFIJO_REGISTRO} ${texto}`);
}

// Único sitio donde se leen las variables de entorno de la IA (solo servidor).
// GEMINI_API_KEY nunca lleva el prefijo NEXT_PUBLIC_.

export type ConfigIA = {
  clave: string;
  modelo: string;
  /**
   * Modelos que se prueban en orden si el principal falla. Vacío si no hay respaldo.
   * Sin entradas vacías, sin repetidos y sin el modelo principal.
   */
  modelosRespaldo: readonly string[];
};

/** Quita espacios y el prefijo `models/` (la API de Interactions usa el id sin él). */
export function normalizarModelo(valor: string | undefined): string {
  const limpio = valor?.trim() ?? "";
  return limpio.startsWith("models/") ? limpio.slice("models/".length).trim() : limpio;
}

/**
 * Interpreta `GEMINI_MODEL_RESPALDO`: uno o varios ids separados por comas. Normaliza cada
 * uno (espacios y `models/`), ignora las entradas vacías, los repetidos y el que coincida con
 * el modelo principal, y conserva el orden en que se escribieron.
 */
export function leerModelosRespaldo(valor: string | undefined, principal: string): string[] {
  const modelos: string[] = [];
  for (const trozo of (valor ?? "").split(",")) {
    const modelo = normalizarModelo(trozo);
    if (modelo === "" || modelo === principal || modelos.includes(modelo)) continue;
    modelos.push(modelo);
  }
  return modelos;
}

/**
 * Devuelve la clave, el modelo y los modelos de respaldo de Gemini, o null si falta la clave
 * o el modelo principal. No lanza: sin clave la app sigue funcionando y solo la IA muestra
 * "La IA no está disponible ahora mismo, prueba más tarde".
 */
export function iaEnv(): ConfigIA | null {
  const clave = process.env.GEMINI_API_KEY?.trim() ?? "";
  const modelo = normalizarModelo(process.env.GEMINI_MODEL);
  if (clave === "" || modelo === "") return null;
  return {
    clave,
    modelo,
    modelosRespaldo: leerModelosRespaldo(process.env.GEMINI_MODEL_RESPALDO, modelo),
  };
}

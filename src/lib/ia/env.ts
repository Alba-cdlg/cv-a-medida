// Único sitio donde se leen las variables de entorno de la IA (solo servidor).
// GEMINI_API_KEY nunca lleva el prefijo NEXT_PUBLIC_.

export type ConfigIA = {
  clave: string;
  modelo: string;
  /** Modelo que se prueba si el principal falla; null si no hay (vacío o igual al principal). */
  modeloRespaldo: string | null;
};

/** Quita espacios y el prefijo `models/` (la API de Interactions usa el id sin él). */
export function normalizarModelo(valor: string | undefined): string {
  const limpio = valor?.trim() ?? "";
  return limpio.startsWith("models/") ? limpio.slice("models/".length).trim() : limpio;
}

/**
 * Devuelve la clave, el modelo y el modelo de respaldo de Gemini, o null si falta la clave
 * o el modelo principal. No lanza: sin clave la app sigue funcionando y solo la IA muestra
 * "La IA no está disponible ahora mismo, prueba más tarde".
 */
export function iaEnv(): ConfigIA | null {
  const clave = process.env.GEMINI_API_KEY?.trim() ?? "";
  const modelo = normalizarModelo(process.env.GEMINI_MODEL);
  if (clave === "" || modelo === "") return null;
  const respaldo = normalizarModelo(process.env.GEMINI_MODEL_RESPALDO);
  return { clave, modelo, modeloRespaldo: respaldo === "" || respaldo === modelo ? null : respaldo };
}

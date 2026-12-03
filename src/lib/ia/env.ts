// Único sitio donde se leen las variables de entorno de la IA (solo servidor).
// GEMINI_API_KEY nunca lleva el prefijo NEXT_PUBLIC_.

export type ConfigIA = { clave: string; modelo: string };

/**
 * Devuelve la clave y el modelo de Gemini, o null si falta alguno.
 * No lanza: sin clave la app sigue funcionando y solo la IA muestra
 * "La IA no está disponible ahora mismo, prueba más tarde".
 */
export function iaEnv(): ConfigIA | null {
  const clave = process.env.GEMINI_API_KEY?.trim() ?? "";
  const modelo = process.env.GEMINI_MODEL?.trim() ?? "";
  if (clave === "" || modelo === "") return null;
  return { clave, modelo };
}

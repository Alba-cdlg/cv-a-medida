// Mensajes de la IA que ve la persona (en español; nunca el error de Gemini).

import { LIMITE_DIARIO_IA } from "./limite";

export const MENSAJE_IA_NO_DISPONIBLE = "La IA no está disponible ahora mismo, prueba más tarde.";

export const MENSAJE_LIMITE_SUPERADO =
  `Has usado la IA ${LIMITE_DIARIO_IA} veces hoy, que es el máximo diario. ` +
  "Vuelve a intentarlo mañana; mientras tanto puedes seguir usando el resto de la app.";

export const MENSAJE_RESPUESTA_NO_VALIDA =
  "La IA ha devuelto una respuesta que no se puede usar. No se ha guardado nada; prueba otra vez.";

/** Resultado de pedir algo a la IA: los datos ya validados o un mensaje para la persona. */
export type ResultadoIA<T> = { ok: true; datos: T } | { ok: false; error: string };

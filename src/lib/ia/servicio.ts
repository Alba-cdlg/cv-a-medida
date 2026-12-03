// Flujo común de cualquier uso de la IA (C2, C3...):
// límite diario → clave → apuntar uso → llamar a Gemini → validar respuesta.
// Las dependencias se pasan desde fuera para poder probarlo con la IA simulada.

import type { ResultadoLlamada } from "./cliente";
import {
  MENSAJE_IA_NO_DISPONIBLE,
  MENSAJE_LIMITE_SUPERADO,
  MENSAJE_RESPUESTA_NO_VALIDA,
  type ResultadoIA,
} from "./errores";
import { limiteSuperado } from "./limite";
import type { PromptIA } from "./prompts";
import { validarRespuesta } from "./respuestas";

export type DependenciasIA = {
  /** Usos de hoy de la persona (null si no se pueden contar). */
  contarUsosHoy: () => Promise<number | null>;
  /** Apunta un uso; false si no se ha podido. */
  registrarUso: () => Promise<boolean>;
  /** true si hay clave y modelo configurados. */
  iaConfigurada: () => boolean;
  /** Llamada a Gemini (en la app, `llamarGemini` de `cliente.ts`). */
  llamar: (prompt: PromptIA) => Promise<ResultadoLlamada>;
};

/**
 * Pide una propuesta a la IA y la devuelve ya validada, o un mensaje en español.
 * Nunca guarda nada: la persona revisa la propuesta y pulsa "Guardar".
 */
export async function pedirPropuestaIA<T>(
  prompt: PromptIA,
  validar: (json: unknown) => T | null,
  dependencias: DependenciasIA,
): Promise<ResultadoIA<T>> {
  const usos = await dependencias.contarUsosHoy();
  if (usos === null) return { ok: false, error: MENSAJE_IA_NO_DISPONIBLE };
  if (limiteSuperado(usos)) return { ok: false, error: MENSAJE_LIMITE_SUPERADO };

  if (!dependencias.iaConfigurada()) return { ok: false, error: MENSAJE_IA_NO_DISPONIBLE };
  if (!(await dependencias.registrarUso())) return { ok: false, error: MENSAJE_IA_NO_DISPONIBLE };

  const respuesta = await dependencias.llamar(prompt);
  if (!respuesta.ok) return { ok: false, error: MENSAJE_IA_NO_DISPONIBLE };

  const datos = validarRespuesta(respuesta.texto, validar);
  if (datos === null) return { ok: false, error: MENSAJE_RESPUESTA_NO_VALIDA };
  return { ok: true, datos };
}

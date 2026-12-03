// Único sitio que llama a Gemini (API REST con fetch, sin SDK). Solo servidor.
import "server-only";

import { iaEnv } from "./env";
import { contarUsosHoy, registrarUsoIA, type ClienteUsos } from "./limite";
import type { PromptIA } from "./prompts";
import type { DependenciasIA } from "./servicio";

/** Tiempo máximo de espera de una respuesta de Gemini. */
export const TIEMPO_MAXIMO_MS = 30_000;

const URL_API = "https://generativelanguage.googleapis.com/v1beta/models";

/** Por qué no hay respuesta. Nunca se enseña a la persona: se traduce a un mensaje en español. */
export type MotivoFalloIA = "sin_clave" | "cuota" | "tiempo" | "error";

export type ResultadoLlamada = { ok: true; texto: string } | { ok: false; motivo: MotivoFalloIA };

type RespuestaGemini = {
  candidates?: { content?: { parts?: { text?: unknown }[] } }[];
};

function esErrorDeTiempo(error: unknown): boolean {
  return (
    error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")
  );
}

/**
 * Envía el prompt a Gemini pidiendo la respuesta en JSON y devuelve el texto tal cual
 * (se valida después en `respuestas.ts`). Sin clave no hace ninguna petición.
 */
export async function llamarGemini(
  prompt: PromptIA,
  tiempoMaximoMs: number = TIEMPO_MAXIMO_MS,
): Promise<ResultadoLlamada> {
  const config = iaEnv();
  if (!config) return { ok: false, motivo: "sin_clave" };

  try {
    const respuesta = await fetch(
      `${URL_API}/${encodeURIComponent(config.modelo)}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": config.clave },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: prompt.sistema }] },
          contents: [{ role: "user", parts: [{ text: prompt.usuario }] }],
          generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
        }),
        signal: AbortSignal.timeout(tiempoMaximoMs),
        cache: "no-store",
      },
    );

    if (respuesta.status === 429) return { ok: false, motivo: "cuota" };
    if (!respuesta.ok) return { ok: false, motivo: "error" };

    const json = (await respuesta.json()) as RespuestaGemini;
    const texto = (json.candidates?.[0]?.content?.parts ?? [])
      .map((parte) => (typeof parte.text === "string" ? parte.text : ""))
      .join("");
    return { ok: true, texto };
  } catch (error) {
    return { ok: false, motivo: esErrorDeTiempo(error) ? "tiempo" : "error" };
  }
}

/**
 * Dependencias reales para `pedirPropuestaIA`: usos en Supabase (con la sesión de la
 * persona, bajo RLS) y llamada a Gemini. Uso: `pedirPropuestaIA(prompt, validar,
 * dependenciasIA(supabase, user.id))`.
 */
export function dependenciasIA(supabase: ClienteUsos, userId: string): DependenciasIA {
  return {
    contarUsosHoy: () => contarUsosHoy(supabase, userId),
    registrarUso: () => registrarUsoIA(supabase, userId),
    iaConfigurada: () => iaEnv() !== null,
    llamar: (prompt) => llamarGemini(prompt),
  };
}

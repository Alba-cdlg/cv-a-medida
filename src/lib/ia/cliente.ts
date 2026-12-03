// Único sitio que llama a Gemini (API REST de Interactions con fetch, sin SDK). Solo servidor.
import "server-only";

import { iaEnv } from "./env";
import { contarUsosHoy, registrarUsoIA, type ClienteUsos } from "./limite";
import type { PromptIA } from "./prompts";
import type { DependenciasIA } from "./servicio";

/** Tiempo máximo total de una llamada (reintentos y modelo de respaldo incluidos). */
export const TIEMPO_MAXIMO_MS = 30_000;

/** Reintentos como máximo ante 429/503 con cada modelo. */
export const REINTENTOS_MAXIMOS = 2;

/** Espera antes de cada reintento (corta: 1 s y luego 2 s). */
export const ESPERAS_REINTENTO_MS: readonly number[] = [1_000, 2_000];

/**
 * Semilla fija para que la misma petición dé respuestas lo más parecidas posible entre
 * ejecuciones (Gemini no garantiza determinismo). No se envían `temperature`, `top_p` ni
 * `top_k` (los modelos actuales los ignoran) ni `thinking_level` (no todos los modelos
 * admiten los mismos valores y podría romper el modelo de respaldo).
 */
export const SEMILLA_IA = 20_240_601;

const URL_API = "https://generativelanguage.googleapis.com/v1beta/interactions";

/** Por qué no hay respuesta. Nunca se enseña a la persona: se traduce a un mensaje en español. */
export type MotivoFalloIA = "sin_clave" | "cuota" | "tiempo" | "error";

export type ResultadoLlamada = { ok: true; texto: string } | { ok: false; motivo: MotivoFalloIA };

/** Resultado de probar un modelo: si falla, indica si tiene sentido pasar al de respaldo. */
type ResultadoModelo =
  | { ok: true; texto: string }
  | { ok: false; motivo: MotivoFalloIA; respaldo: boolean };

type Intento =
  | { tipo: "respuesta"; codigo: number; json: unknown }
  | { tipo: "tiempo" }
  | { tipo: "red"; mensaje: string };

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

function esperar(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Solo en desarrollo: muestra en la terminal del servidor el código, el modelo y el mensaje
 * del error. Nunca la clave (se tapa si apareciera) ni el contenido del prompt.
 */
function registrarFallo(modelo: string, codigo: string, mensaje: string, clave: string): void {
  if (process.env.NODE_ENV !== "development") return;
  const seguro = mensaje.split(clave).join("[clave oculta]").slice(0, 300);
  console.warn(`[IA] Gemini (${modelo}) falló: ${codigo}${seguro ? ` · ${seguro}` : ""}`);
}

/** Lee de forma defensiva el mensaje del cuerpo de error (sin depender de su forma). */
function mensajeDeError(json: unknown): string {
  const error = esObjeto(json) && esObjeto(json.error) ? json.error : null;
  if (!error) return "";
  return [error.status, error.code, error.message]
    .filter((parte) => typeof parte === "string" || typeof parte === "number")
    .join(" · ");
}

function leerJson(texto: string): unknown {
  try {
    return JSON.parse(texto);
  } catch {
    return null;
  }
}

/**
 * Saca el texto de una `Interaction`: une los `content` de tipo `text` de los steps
 * `model_output` (los `thought` se ignoran); si no hay, usa `output_text`.
 * Devuelve null si la interacción no está completada o no trae texto.
 */
function textoDeInteraccion(json: unknown): string | null {
  if (!esObjeto(json)) return null;
  if (typeof json.status === "string" && json.status !== "completed") return null;

  const pasos = Array.isArray(json.steps) ? json.steps : [];
  const texto = pasos
    .filter((paso) => esObjeto(paso) && paso.type === "model_output")
    .flatMap((paso) => (esObjeto(paso) && Array.isArray(paso.content) ? paso.content : []))
    .map((parte) =>
      esObjeto(parte) && parte.type === "text" && typeof parte.text === "string" ? parte.text : "",
    )
    .join("");
  if (texto.trim() !== "") return texto;
  if (typeof json.output_text === "string" && json.output_text.trim() !== "") {
    return json.output_text;
  }
  return null;
}

/** Una petición a Interactions (cuerpo incluido) con el tiempo que queda como tope. */
async function hacerPeticion(
  modelo: string,
  prompt: PromptIA,
  clave: string,
  topeMs: number,
): Promise<Intento> {
  const controlador = new AbortController();
  let agotado = false;
  const temporizador = setTimeout(() => {
    agotado = true;
    controlador.abort();
  }, topeMs);
  try {
    const respuesta = await fetch(URL_API, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": clave },
      body: JSON.stringify({
        model: modelo,
        system_instruction: prompt.sistema,
        input: prompt.usuario,
        response_format: {
          type: "text",
          mime_type: "application/json",
          ...(prompt.esquema ? { schema: prompt.esquema } : {}),
        },
        generation_config: { seed: SEMILLA_IA },
        // No dejar guardados en Google los datos del CV.
        store: false,
      }),
      signal: controlador.signal,
      cache: "no-store",
    });
    const cuerpo = await respuesta.text();
    return { tipo: "respuesta", codigo: respuesta.status, json: leerJson(cuerpo) };
  } catch (error) {
    if (agotado) return { tipo: "tiempo" };
    return { tipo: "red", mensaje: error instanceof Error ? error.message : "" };
  } finally {
    clearTimeout(temporizador);
  }
}

/** Prueba un modelo, con reintentos ante 429/503 mientras quede tiempo. */
async function probarModelo(
  modelo: string,
  prompt: PromptIA,
  clave: string,
  restanteMs: () => number,
): Promise<ResultadoModelo> {
  for (let intento = 0; ; intento++) {
    const tope = restanteMs();
    if (tope <= 0) return { ok: false, motivo: "tiempo", respaldo: false };

    const resultado = await hacerPeticion(modelo, prompt, clave, tope);
    if (resultado.tipo === "tiempo") {
      registrarFallo(modelo, "tiempo agotado", "", clave);
      return { ok: false, motivo: "tiempo", respaldo: true };
    }
    if (resultado.tipo === "red") {
      registrarFallo(modelo, "error de red", resultado.mensaje, clave);
      return { ok: false, motivo: "error", respaldo: true };
    }

    const { codigo, json } = resultado;
    if (codigo >= 200 && codigo < 300) {
      const texto = textoDeInteraccion(json);
      if (texto !== null) return { ok: true, texto };
      // Interacción no completada o sin texto: respuesta no válida, sin reintentar.
      const estado = esObjeto(json) && typeof json.status === "string" ? json.status : "?";
      registrarFallo(modelo, `HTTP ${codigo}`, `respuesta sin texto (status ${estado})`, clave);
      return { ok: false, motivo: "error", respaldo: false };
    }

    registrarFallo(modelo, `HTTP ${codigo}`, mensajeDeError(json), clave);

    if (codigo === 429 || codigo === 503) {
      const espera = ESPERAS_REINTENTO_MS[intento] ?? 0;
      // Solo se reintenta si, tras la espera, aún queda tiempo para otra petición.
      if (intento < REINTENTOS_MAXIMOS && restanteMs() > espera) {
        await esperar(espera);
        continue;
      }
      return { ok: false, motivo: codigo === 429 ? "cuota" : "error", respaldo: true };
    }
    // 400/401/403 (petición o clave mal): el respaldo fallaría igual.
    if (codigo === 400 || codigo === 401 || codigo === 403) {
      return { ok: false, motivo: "error", respaldo: false };
    }
    // 404 (modelo no disponible) y otros 5xx: se puede probar con el respaldo.
    return { ok: false, motivo: "error", respaldo: codigo === 404 || codigo >= 500 };
  }
}

/**
 * Envía el prompt a Gemini (API de Interactions) pidiendo la respuesta en JSON y devuelve el
 * texto tal cual (se valida después en `respuestas.ts`). Ante 429/503 reintenta; si el modelo
 * principal sigue fallando prueba con `GEMINI_MODEL_RESPALDO`. Todo dentro de un único
 * presupuesto de `tiempoMaximoMs`. Sin clave no hace ninguna petición.
 */
export async function llamarGemini(
  prompt: PromptIA,
  tiempoMaximoMs: number = TIEMPO_MAXIMO_MS,
): Promise<ResultadoLlamada> {
  const config = iaEnv();
  if (!config) return { ok: false, motivo: "sin_clave" };

  const inicio = Date.now();
  const restanteMs = () => tiempoMaximoMs - (Date.now() - inicio);

  let resultado = await probarModelo(config.modelo, prompt, config.clave, restanteMs);
  if (
    !resultado.ok &&
    resultado.respaldo &&
    config.modeloRespaldo !== null &&
    restanteMs() > 0
  ) {
    resultado = await probarModelo(config.modeloRespaldo, prompt, config.clave, restanteMs);
  }
  return resultado.ok ? resultado : { ok: false, motivo: resultado.motivo };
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

// Único sitio que llama a Gemini (API REST de Interactions con fetch, sin SDK). Solo servidor.
import "server-only";

import { iaEnv, variablesIAQueFaltan } from "./env";
import { contarUsosHoy, registrarUsoIA, type ClienteUsos } from "./limite";
import type { PromptIA } from "./prompts";
import { registrarAvisoIA, registrarErrorIA, textoSeguro } from "./registro";
import type { DependenciasIA } from "./servicio";

/**
 * Presupuesto total de una llamada (reintentos y modelos de respaldo incluidos). Queda por
 * debajo del `maxDuration = 60` (s) de las rutas que llaman a Gemini, con margen para leer
 * de Supabase antes y validar después.
 */
export const TIEMPO_MAXIMO_MS = 50_000;

/** Tope del modelo principal cuando hay respaldos (con un solo modelo, todo el presupuesto). */
export const TOPE_PRINCIPAL_MS = 15_000;

/** Tiempo mínimo para que merezca la pena lanzar un respaldo; con menos, no se prueba. */
export const TOPE_MINIMO_RESPALDO_MS = 8_000;

/**
 * Tope (en ms) del modelo en la posición `indice` (0 = principal) de una cadena de
 * `totalModelos`, con `restanteMs` del presupuesto total por gastar. Dentro de ese tope van
 * todas sus peticiones (reintentos ante 429/503 y repeticiones sin esquema o sin
 * `thinking_level` incluidos), de modo que un modelo lento no impide probar los siguientes:
 * - Con un solo modelo: todo lo que queda.
 * - Principal con respaldos: `TOPE_PRINCIPAL_MS` (o lo que quede, si es menos).
 * - Respaldo: lo que queda repartido a partes iguales entre él y los que faltan, como mínimo
 *   `TOPE_MINIMO_RESPALDO_MS` (aunque deje sin tiempo a los últimos) y nunca más de lo que
 *   queda. Si quedan menos de `TOPE_MINIMO_RESPALDO_MS`, devuelve 0: no se lanza.
 * Ejemplo con el presupuesto de 50 s, 1 principal y 3 respaldos que no responden: principal
 * 0-15 s; quedan 35 s entre 3 → 11,7 s cada uno (15-26,7 s, 26,7-38,3 s y 38,3-50 s). Si un
 * modelo falla antes de su tope, lo que sobra se reparte entre los siguientes.
 */
export function topeDelModelo(indice: number, totalModelos: number, restanteMs: number): number {
  if (restanteMs <= 0) return 0;
  if (indice === 0) {
    return totalModelos <= 1 ? restanteMs : Math.min(TOPE_PRINCIPAL_MS, restanteMs);
  }
  if (restanteMs < TOPE_MINIMO_RESPALDO_MS) return 0;
  const faltan = Math.max(1, totalModelos - indice);
  const reparto = Math.floor(restanteMs / faltan);
  return Math.min(restanteMs, Math.max(reparto, TOPE_MINIMO_RESPALDO_MS));
}

/** Reintentos como máximo ante 429/503 con cada modelo (con uno o dos modelos en total). */
export const REINTENTOS_MAXIMOS = 2;

/**
 * Cuántas veces se reintenta ante 429/503 el modelo en la posición `indice` (0 = principal)
 * de una cadena de `totalModelos`. Con uno o dos modelos, como siempre: `REINTENTOS_MAXIMOS`
 * cada uno. Con tres o más, para que quepan todos en el presupuesto: el principal se reintenta
 * una vez (un 503 suelto se pasa con una espera corta) y los respaldos ninguna (si un respaldo
 * está saturado se salta al siguiente sin esperar). Los reintentos solo se hacen si caben en
 * el tope de ese modelo (ver `topeDelModelo`).
 */
export function reintentosPorModelo(indice: number, totalModelos: number): number {
  if (totalModelos <= 2) return REINTENTOS_MAXIMOS;
  return indice === 0 ? 1 : 0;
}

/** Espera antes de cada reintento (corta: 1 s y luego 2 s). */
export const ESPERAS_REINTENTO_MS: readonly number[] = [1_000, 2_000];

/**
 * Semilla fija para que la misma petición dé respuestas lo más parecidas posible entre
 * ejecuciones (Gemini no garantiza determinismo). No se envían `temperature`, `top_p` ni
 * `top_k` (los modelos actuales los ignoran). Junto a la semilla va `NIVEL_RAZONAMIENTO`.
 */
export const SEMILLA_IA = 20_240_601;

/**
 * Nivel de razonamiento (`generation_config.thinking_level`) que se pide: bajo, para que la
 * respuesta llegue antes. «low» es el único valor que admiten todos los modelos que se usan
 * («minimal» no lo admiten algunos). Si aun así un modelo responde 400 hablando de
 * «thinking», se repite esa petición sin `thinking_level` (dentro del tope de ese modelo).
 */
export const NIVEL_RAZONAMIENTO = "low";

const URL_API = "https://generativelanguage.googleapis.com/v1beta/interactions";

/** Por qué no hay respuesta. Nunca se enseña a la persona: se traduce a un mensaje en español. */
export type MotivoFalloIA = "sin_clave" | "cuota" | "tiempo" | "error";

export type ResultadoLlamada = { ok: true; texto: string } | { ok: false; motivo: MotivoFalloIA };

/** Qué parte de la petición rechazó Gemini con un 400 (y se puede quitar para repetirla). */
type Rechazo = "esquema" | "razonamiento" | null;

/**
 * Resultado de probar un modelo. Si falla indica si tiene sentido pasar al de respaldo, el
 * código HTTP (null si no lo hay: tiempo, red) y qué rechazó Gemini con un 400, si acaso.
 */
type ResultadoModelo =
  | { ok: true; texto: string }
  | {
      ok: false;
      motivo: MotivoFalloIA;
      respaldo: boolean;
      codigo: number | null;
      rechazo: Rechazo;
    };

/** Fallo de un modelo (por defecto sin código HTTP y sin nada rechazado). */
function fallo(
  motivo: MotivoFalloIA,
  respaldo: boolean,
  codigo: number | null = null,
  rechazo: Rechazo = null,
): ResultadoModelo {
  return { ok: false, motivo, respaldo, codigo, rechazo };
}

/** Segundos para el log, con un decimal como mucho (15 000 → «15», 11 666 → «11.7»). */
function segundos(ms: number): string {
  return (Math.max(0, ms) / 1000).toFixed(1).replace(/\.0$/, "");
}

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
 * Registra (en cualquier entorno, con `console.error`) el modelo, el código y el mensaje del
 * error. Nunca la clave (se tapa si apareciera) ni el contenido del prompt.
 */
function registrarFallo(modelo: string, codigo: string, mensaje: string, clave: string): void {
  const seguro = textoSeguro(mensaje, [clave]);
  registrarErrorIA(`Gemini (${modelo}) falló: ${codigo}${seguro ? ` · ${seguro}` : ""}`);
}

/** Avisa (en cualquier entorno) de que se pasa al siguiente modelo de la cadena. */
function registrarCambioDeModelo(anterior: string, siguiente: string): void {
  registrarAvisoIA(`Gemini (${anterior}) no respondió: se prueba el respaldo ${siguiente}`);
}

/** Avisa (en cualquier entorno) de que se repite la petición sin esquema (sin clave ni prompt). */
function registrarReintentoSinEsquema(modelo: string): void {
  registrarAvisoIA(`Gemini (${modelo}) rechazó el esquema (HTTP 400): se reintenta sin esquema`);
}

/** Avisa (en cualquier entorno) de que se repite la petición sin `thinking_level`. */
function registrarReintentoSinRazonamiento(modelo: string): void {
  registrarAvisoIA(
    `Gemini (${modelo}) rechazó thinking_level (HTTP 400): se reintenta sin thinking_level`,
  );
}

/** Avisa (en cualquier entorno) de que un respaldo no se prueba por falta de tiempo. */
function registrarSinTiempoParaRespaldo(modelo: string, restanteMs: number): void {
  registrarAvisoIA(
    `Gemini (${modelo}) no se prueba: quedan ${segundos(restanteMs)} s y el mínimo es ${segundos(TOPE_MINIMO_RESPALDO_MS)} s`,
  );
}

/** Registra qué variables obligatorias faltan (solo sus nombres, nunca sus valores). */
function registrarFaltaDeVariables(): void {
  const faltan = variablesIAQueFaltan();
  registrarErrorIA(
    `IA sin configurar: falta ${faltan.length > 0 ? faltan.join(" y ") : "GEMINI_API_KEY o GEMINI_MODEL"}`,
  );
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

/**
 * Mensaje de un error de red para el log: el de `fetch` («fetch failed») y, si lo trae, el de
 * su causa (por ejemplo, `ENOTFOUND` o `ECONNRESET`), que es lo que de verdad explica el fallo.
 */
function mensajeDeRed(error: unknown): string {
  if (!(error instanceof Error)) return "";
  const causa = error.cause instanceof Error ? error.cause.message : "";
  return causa && causa !== error.message ? `${error.message} (${causa})` : error.message;
}

/**
 * Una petición a Interactions (cuerpo incluido) con el tiempo que queda como tope. Con
 * `conRazonamiento` pide `thinking_level` bajo junto a la semilla.
 */
async function hacerPeticion(
  modelo: string,
  prompt: PromptIA,
  clave: string,
  topeMs: number,
  conRazonamiento: boolean,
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
        generation_config: {
          seed: SEMILLA_IA,
          ...(conRazonamiento ? { thinking_level: NIVEL_RAZONAMIENTO } : {}),
        },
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
    return { tipo: "red", mensaje: mensajeDeRed(error) };
  } finally {
    clearTimeout(temporizador);
  }
}

/** Opciones con las que se prueba un modelo. */
type OpcionesModelo = {
  /** Tiempo que queda del tope de este modelo (nunca más que el del presupuesto total). */
  restanteMs: () => number;
  /** Tope de este modelo, solo para el log. */
  topeMs: number;
  reintentos: number;
  conRazonamiento: boolean;
};

/**
 * Prueba un modelo, con hasta `reintentos` reintentos ante 429/503 mientras quede tiempo de
 * su tope. Agotar el tope permite pasar al respaldo (si queda presupuesto total).
 */
async function probarModelo(
  modelo: string,
  prompt: PromptIA,
  clave: string,
  opciones: OpcionesModelo,
): Promise<ResultadoModelo> {
  const { restanteMs, topeMs, reintentos, conRazonamiento } = opciones;
  const tiempoAgotado = `tiempo agotado (tope ${segundos(topeMs)} s)`;
  for (let intento = 0; ; intento++) {
    const tope = restanteMs();
    if (tope <= 0) {
      registrarFallo(modelo, tiempoAgotado, "sin tiempo para otra petición", clave);
      return fallo("tiempo", true);
    }

    const resultado = await hacerPeticion(modelo, prompt, clave, tope, conRazonamiento);
    if (resultado.tipo === "tiempo") {
      registrarFallo(modelo, tiempoAgotado, "", clave);
      return fallo("tiempo", true);
    }
    if (resultado.tipo === "red") {
      registrarFallo(modelo, "error de red", resultado.mensaje, clave);
      return fallo("error", true);
    }

    const { codigo, json } = resultado;
    if (codigo >= 200 && codigo < 300) {
      const texto = textoDeInteraccion(json);
      if (texto !== null) return { ok: true, texto };
      // Interacción no completada o sin texto: respuesta no válida, sin reintentar.
      const estado = esObjeto(json) && typeof json.status === "string" ? json.status : "?";
      registrarFallo(modelo, `HTTP ${codigo}`, `respuesta sin texto (status ${estado})`, clave);
      return fallo("error", false, codigo);
    }

    const mensaje = mensajeDeError(json);
    registrarFallo(modelo, `HTTP ${codigo}`, mensaje, clave);

    if (codigo === 429 || codigo === 503) {
      const espera = ESPERAS_REINTENTO_MS[intento] ?? 0;
      // Solo se reintenta si, tras la espera, aún queda tiempo para otra petición.
      if (intento < reintentos && restanteMs() > espera) {
        await esperar(espera);
        continue;
      }
      return fallo(codigo === 429 ? "cuota" : "error", true, codigo);
    }
    // 400 que habla de «thinking» habiendo enviado `thinking_level`: el modelo no admite ese
    // nivel. 400 con esquema: lo más probable es que el modelo no admita ese esquema (por
    // ejemplo, «too many states for serving»). En los dos casos quien llama repite la
    // petición sin esa parte (ver `probarConAjustes`).
    if (codigo === 400) {
      if (conRazonamiento && /thinking/i.test(mensaje)) {
        return fallo("error", false, codigo, "razonamiento");
      }
      return fallo("error", false, codigo, prompt.esquema !== undefined ? "esquema" : null);
    }
    // 401/403 (clave mal o sin permiso): el respaldo fallaría igual.
    if (codigo === 401 || codigo === 403) return fallo("error", false, codigo);
    // 404 (modelo no disponible) y otros 5xx: se puede probar con el respaldo.
    return fallo("error", codigo === 404 || codigo >= 500, codigo);
  }
}

/** El mismo prompt sin esquema: se sigue pidiendo JSON (`mime_type`), pero sin forma fija. */
function sinEsquema(prompt: PromptIA): PromptIA {
  return { sistema: prompt.sistema, usuario: prompt.usuario };
}

/** Resultado de un modelo y si llegó a rechazar el esquema (para no enviarlo a los siguientes). */
type ResultadoConAjustes = { resultado: ResultadoModelo; esquemaRechazado: boolean };

/**
 * Prueba un modelo con el esquema (si `usarEsquema` y el prompt lo trae) y con
 * `thinking_level`. Si Gemini rechaza `thinking_level` (400 que habla de «thinking»), repite
 * sin él; si rechaza el esquema (HTTP 400 habiéndolo enviado), repite sin esquema. Cada
 * ajuste se hace como mucho una vez y todo cuenta dentro del tope del modelo. Si tras algún
 * ajuste vuelve a fallar (otro 400, 429/503 tras sus reintentos, 404, 5xx, red o tiempo), se
 * permite pasar al respaldo; 401/403 siguen sin pasar. La respuesta se valida después igual
 * en `respuestas.ts`, con esquema o sin él.
 */
async function probarConAjustes(
  modelo: string,
  prompt: PromptIA,
  clave: string,
  usarEsquema: boolean,
  opciones: Omit<OpcionesModelo, "conRazonamiento">,
): Promise<ResultadoConAjustes> {
  let peticion = usarEsquema ? prompt : sinEsquema(prompt);
  let conRazonamiento = true;
  let esquemaRechazado = false;
  let ajustado = false;
  for (;;) {
    const resultado = await probarModelo(modelo, peticion, clave, { ...opciones, conRazonamiento });
    if (resultado.ok) return { resultado, esquemaRechazado };

    if (resultado.rechazo === "razonamiento" && conRazonamiento) {
      registrarReintentoSinRazonamiento(modelo);
      conRazonamiento = false;
      ajustado = true;
      continue;
    }
    if (resultado.rechazo === "esquema" && peticion.esquema !== undefined) {
      registrarReintentoSinEsquema(modelo);
      peticion = sinEsquema(peticion);
      esquemaRechazado = true;
      ajustado = true;
      continue;
    }
    // Un 400 tras quitar el esquema o `thinking_level`: puede que sea cosa de este modelo.
    const respaldo = resultado.respaldo || (ajustado && resultado.codigo === 400);
    return { resultado: { ...resultado, respaldo }, esquemaRechazado };
  }
}

/**
 * Envía el prompt a Gemini (API de Interactions) pidiendo la respuesta en JSON y devuelve el
 * texto tal cual (se valida después en `respuestas.ts`). Ante 429/503 reintenta (ver
 * `reintentosPorModelo`); ante un 400 con esquema repite sin esquema (y ante un 400 por
 * `thinking_level`, sin él); si el modelo principal sigue fallando o agota su tope (ver
 * `topeDelModelo`) prueba, en orden, los modelos de `GEMINI_MODEL_RESPALDO` hasta que uno
 * responda. En cuanto un modelo rechaza el esquema, los siguientes van directamente sin
 * esquema (es el mismo y lo más probable es que lo rechacen también; así se ahorran
 * peticiones dentro del presupuesto). Se deja de probar si el fallo no se arregla cambiando
 * de modelo (401/403, 400 sin esquema, respuesta no válida) o si no queda tiempo; se
 * devuelve el motivo del último fallo. Todo dentro de un único presupuesto de
 * `tiempoMaximoMs` y como una sola llamada (un solo uso del límite diario). Sin clave no
 * hace ninguna petición.
 */
export async function llamarGemini(
  prompt: PromptIA,
  tiempoMaximoMs: number = TIEMPO_MAXIMO_MS,
): Promise<ResultadoLlamada> {
  // Se lee en cada petición (nunca se congela en el build).
  const config = iaEnv();
  if (!config) {
    registrarFaltaDeVariables();
    return { ok: false, motivo: "sin_clave" };
  }

  const inicio = Date.now();
  const restanteTotal = () => tiempoMaximoMs - (Date.now() - inicio);
  const modelos = [config.modelo, ...config.modelosRespaldo];

  let resultado: ResultadoModelo | null = null;
  let usarEsquema = true;
  for (const [indice, modelo] of modelos.entries()) {
    if (resultado !== null && (resultado.ok || !resultado.respaldo)) break;

    const topeMs = topeDelModelo(indice, modelos.length, restanteTotal());
    if (topeMs <= 0) {
      registrarSinTiempoParaRespaldo(modelo, restanteTotal());
      break;
    }
    if (resultado !== null) registrarCambioDeModelo(modelos[indice - 1], modelo);

    const inicioModelo = Date.now();
    const probado = await probarConAjustes(modelo, prompt, config.clave, usarEsquema, {
      restanteMs: () => Math.min(topeMs - (Date.now() - inicioModelo), restanteTotal()),
      topeMs,
      reintentos: reintentosPorModelo(indice, modelos.length),
    });
    resultado = probado.resultado;
    if (probado.esquemaRechazado) usarEsquema = false;
  }
  if (resultado === null) {
    registrarErrorIA("Gemini: no hay ningún modelo que probar");
    return { ok: false, motivo: "error" };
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
    iaConfigurada: () => {
      if (iaEnv() !== null) return true;
      registrarFaltaDeVariables();
      return false;
    },
    llamar: (prompt) => llamarGemini(prompt),
  };
}

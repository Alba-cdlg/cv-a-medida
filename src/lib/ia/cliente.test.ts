// Pruebas de la llamada a Gemini (API de Interactions) con `fetch` simulado: nunca sale a la red.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  dependenciasIA,
  ESPERAS_REINTENTO_MS,
  llamarGemini,
  NIVEL_RAZONAMIENTO,
  REINTENTOS_MAXIMOS,
  reintentosPorModelo,
  SEMILLA_IA,
  TIEMPO_MAXIMO_MS,
  TOPE_MINIMO_RESPALDO_MS,
  TOPE_PRINCIPAL_MS,
  topeDelModelo,
} from "./cliente";
import type { ClienteUsos } from "./limite";
import type { PromptIA } from "./prompts";
import { MENSAJE_IA_NO_DISPONIBLE } from "./errores";
import { pedirPropuestaIA } from "./servicio";

const CLAVE = "clave-secreta-de-prueba";
const prompt = { sistema: "reglas del sistema", usuario: "Datos personales de Ana" };
/** `generation_config` que se envía siempre: semilla y razonamiento bajo (P2). */
const CONFIG_GENERACION = { seed: SEMILLA_IA, thinking_level: "low" };

/** Interacción completada con un paso de pensamiento y la salida del modelo en dos trozos. */
function interaccion(texto: string, status = "completed"): Response {
  return new Response(
    JSON.stringify({
      id: "interaccion-1",
      status,
      steps: [
        { type: "thought", content: [{ type: "text", text: "pensando…" }] },
        {
          type: "model_output",
          content: [
            { type: "text", text: texto.slice(0, 3) },
            { type: "text", text: texto.slice(3) },
          ],
        },
      ],
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
}

function errorHttp(status: number, mensaje = "fallo"): Response {
  return new Response(JSON.stringify({ error: { code: status, message: mensaje } }), { status });
}

type Llamada = [string, RequestInit];

function cuerpoEnviado(fetchFalso: ReturnType<typeof vi.fn>, n = 0): Record<string, unknown> {
  const [, init] = fetchFalso.mock.calls[n] as unknown as Llamada;
  return JSON.parse(String(init.body)) as Record<string, unknown>;
}

/** Simula una secuencia de respuestas (una por petición). */
function fetchConRespuestas(...respuestas: (() => Response | Promise<Response>)[]) {
  let i = 0;
  return vi.fn(async () => {
    const siguiente = respuestas[Math.min(i, respuestas.length - 1)];
    i++;
    return siguiente();
  });
}

/** Gemini simulado que no responde nunca: solo termina cuando se aborta la petición. */
function fetchColgado() {
  return vi.fn(
    (_url: string, init: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init.signal?.addEventListener("abort", () => reject(new DOMException("abort", "AbortError")));
      }),
  );
}

/** Gemini simulado que tarda `ms` en dar `respuesta()`, salvo que antes se aborte la petición. */
function fetchLento(ms: number, respuesta: () => Response) {
  return vi.fn(
    (_url: string, init: RequestInit) =>
      new Promise<Response>((resolve, reject) => {
        const temporizador = setTimeout(() => resolve(respuesta()), ms);
        init.signal?.addEventListener("abort", () => {
          clearTimeout(temporizador);
          reject(new DOMException("abort", "AbortError"));
        });
      }),
  );
}

function modelosPedidos(fetchFalso: ReturnType<typeof vi.fn>): unknown[] {
  return fetchFalso.mock.calls.map((_, n) => cuerpoEnviado(fetchFalso, n).model);
}

beforeEach(() => {
  vi.stubEnv("GEMINI_API_KEY", CLAVE);
  vi.stubEnv("GEMINI_MODEL", "modelo-principal");
  vi.stubEnv("GEMINI_MODEL_RESPALDO", "");
  vi.stubEnv("NODE_ENV", "test");
  // El registro [IA] sale en cualquier entorno: se silencia (y se puede consultar) en las pruebas.
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("llamarGemini: petición y lectura de la respuesta", () => {
  it("llama a Interactions pidiendo JSON, sin guardar y con la clave solo en la cabecera", async () => {
    const fetchFalso = fetchConRespuestas(() => interaccion('{"a": 1}'));
    vi.stubGlobal("fetch", fetchFalso);
    expect(await llamarGemini(prompt)).toEqual({ ok: true, texto: '{"a": 1}' });

    const [url, init] = fetchFalso.mock.calls[0] as unknown as Llamada;
    expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/interactions");
    expect(init.method).toBe("POST");
    expect(init.headers).toEqual({ "Content-Type": "application/json", "x-goog-api-key": CLAVE });
    expect(String(init.body)).not.toContain(CLAVE);
    expect(cuerpoEnviado(fetchFalso)).toEqual({
      model: "modelo-principal",
      system_instruction: "reglas del sistema",
      input: "Datos personales de Ana",
      response_format: { type: "text", mime_type: "application/json" },
      generation_config: CONFIG_GENERACION,
      store: false,
    });
  });

  it("con esquema lo manda en response_format.schema; con thinking_level bajo y sin temperatura (C2.4, P2)", async () => {
    const esquema = {
      type: "object" as const,
      properties: { nombre: { type: "string" as const } },
      required: ["nombre"],
    };
    const fetchFalso = fetchConRespuestas(() => interaccion('{"nombre": "x"}'));
    vi.stubGlobal("fetch", fetchFalso);
    await llamarGemini({ ...prompt, esquema });
    expect(cuerpoEnviado(fetchFalso)).toEqual({
      model: "modelo-principal",
      system_instruction: "reglas del sistema",
      input: "Datos personales de Ana",
      response_format: { type: "text", mime_type: "application/json", schema: esquema },
      generation_config: CONFIG_GENERACION,
      store: false,
    });
    const texto = String((fetchFalso.mock.calls[0] as unknown as Llamada)[1].body);
    for (const prohibido of ["temperature", "top_p", "top_k"]) {
      expect(texto).not.toContain(prohibido);
    }
  });

  it("límite: la semilla es un entero fijo y es la misma en cada petición y en el respaldo", async () => {
    expect(Number.isInteger(SEMILLA_IA)).toBe(true);
    vi.stubEnv("GEMINI_MODEL_RESPALDO", "modelo-respaldo");
    const fetchFalso = fetchConRespuestas(
      () => errorHttp(404),
      () => interaccion("{}"),
    );
    vi.stubGlobal("fetch", fetchFalso);
    await llamarGemini(prompt);
    expect(fetchFalso).toHaveBeenCalledTimes(2);
    expect(cuerpoEnviado(fetchFalso, 0).generation_config).toEqual(CONFIG_GENERACION);
    expect(cuerpoEnviado(fetchFalso, 1).generation_config).toEqual(CONFIG_GENERACION);
    expect(cuerpoEnviado(fetchFalso, 1).model).toBe("modelo-respaldo");
  });

  it("envía el id del modelo sin el prefijo models/", async () => {
    vi.stubEnv("GEMINI_MODEL", "models/modelo-principal");
    const fetchFalso = fetchConRespuestas(() => interaccion("{}"));
    vi.stubGlobal("fetch", fetchFalso);
    await llamarGemini(prompt);
    expect(cuerpoEnviado(fetchFalso).model).toBe("modelo-principal");
  });

  it("usa output_text si no hay steps model_output", async () => {
    vi.stubGlobal(
      "fetch",
      fetchConRespuestas(
        () => new Response(JSON.stringify({ status: "completed", output_text: '{"b": 2}' })),
      ),
    );
    expect(await llamarGemini(prompt)).toEqual({ ok: true, texto: '{"b": 2}' });
  });

  it("interacción no completada → motivo «error» sin reintentar", async () => {
    const fetchFalso = fetchConRespuestas(() => interaccion('{"a": 1}', "failed"));
    vi.stubGlobal("fetch", fetchFalso);
    expect(await llamarGemini(prompt)).toEqual({ ok: false, motivo: "error" });
    expect(fetchFalso).toHaveBeenCalledTimes(1);
  });

  it("límite: respuesta vacía o que no es JSON → motivo «error» sin romper", async () => {
    vi.stubGlobal("fetch", fetchConRespuestas(() => new Response("{}", { status: 200 })));
    expect(await llamarGemini(prompt)).toEqual({ ok: false, motivo: "error" });
    vi.stubGlobal("fetch", fetchConRespuestas(() => new Response("<html>", { status: 200 })));
    expect(await llamarGemini(prompt)).toEqual({ ok: false, motivo: "error" });
  });

  it("falta de clave → motivo «sin_clave» sin hacer ninguna petición", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    const fetchFalso = fetchConRespuestas(() => interaccion("{}"));
    vi.stubGlobal("fetch", fetchFalso);
    expect(await llamarGemini(prompt)).toEqual({ ok: false, motivo: "sin_clave" });
    expect(fetchFalso).not.toHaveBeenCalled();
  });
});

describe("llamarGemini: reintentos", () => {
  it("reintenta ante 503 y 429 con una espera corta y devuelve la respuesta", async () => {
    vi.useFakeTimers();
    const fetchFalso = fetchConRespuestas(
      () => errorHttp(503),
      () => errorHttp(429),
      () => interaccion('{"ok": true}'),
    );
    vi.stubGlobal("fetch", fetchFalso);
    const promesa = llamarGemini(prompt);
    await vi.advanceTimersByTimeAsync(ESPERAS_REINTENTO_MS[0] - 1);
    expect(fetchFalso).toHaveBeenCalledTimes(1);
    await vi.runAllTimersAsync();
    expect(await promesa).toEqual({ ok: true, texto: '{"ok": true}' });
    expect(fetchFalso).toHaveBeenCalledTimes(3);
  });

  it("como máximo 2 reintentos: 429 persistente → motivo «cuota»", async () => {
    vi.useFakeTimers();
    const fetchFalso = fetchConRespuestas(() => errorHttp(429));
    vi.stubGlobal("fetch", fetchFalso);
    const promesa = llamarGemini(prompt);
    await vi.runAllTimersAsync();
    expect(await promesa).toEqual({ ok: false, motivo: "cuota" });
    expect(REINTENTOS_MAXIMOS).toBe(2);
    expect(fetchFalso).toHaveBeenCalledTimes(1 + REINTENTOS_MAXIMOS);
  });

  it("503 persistente → motivo «error»", async () => {
    vi.useFakeTimers();
    const fetchFalso = fetchConRespuestas(() => errorHttp(503));
    vi.stubGlobal("fetch", fetchFalso);
    const promesa = llamarGemini(prompt);
    await vi.runAllTimersAsync();
    expect(await promesa).toEqual({ ok: false, motivo: "error" });
    expect(fetchFalso).toHaveBeenCalledTimes(3);
  });

  it("no reintenta otros errores (400, 404, 500) ni errores de red", async () => {
    for (const status of [400, 404, 500]) {
      const fetchFalso = fetchConRespuestas(() => errorHttp(status));
      vi.stubGlobal("fetch", fetchFalso);
      expect(await llamarGemini(prompt)).toEqual({ ok: false, motivo: "error" });
      expect(fetchFalso).toHaveBeenCalledTimes(1);
    }
    const sinRed = vi.fn(async () => Promise.reject(new TypeError("fetch failed")));
    vi.stubGlobal("fetch", sinRed);
    expect(await llamarGemini(prompt)).toEqual({ ok: false, motivo: "error" });
    expect(sinRed).toHaveBeenCalledTimes(1);
  });

  it("los reintentos cuentan como un solo uso del límite diario", async () => {
    vi.useFakeTimers();
    const fetchFalso = fetchConRespuestas(
      () => errorHttp(503),
      () => errorHttp(503),
      () => interaccion('{"resumen": "Hola"}'),
    );
    vi.stubGlobal("fetch", fetchFalso);
    const registrarUso = vi.fn(async () => true);
    const promesa = pedirPropuestaIA(
      prompt,
      (json) => json,
      {
        contarUsosHoy: async () => 0,
        registrarUso,
        iaConfigurada: () => true,
        llamar: (p) => llamarGemini(p),
      },
    );
    await vi.runAllTimersAsync();
    expect(await promesa).toEqual({ ok: true, datos: { resumen: "Hola" } });
    expect(fetchFalso).toHaveBeenCalledTimes(3);
    expect(registrarUso).toHaveBeenCalledTimes(1);
  });
});

describe("llamarGemini: modelo de respaldo", () => {
  beforeEach(() => {
    vi.stubEnv("GEMINI_MODEL_RESPALDO", "modelo-respaldo");
  });

  it("tras agotar los reintentos por 503 prueba con el respaldo", async () => {
    vi.useFakeTimers();
    const fetchFalso = fetchConRespuestas(
      () => errorHttp(503),
      () => errorHttp(503),
      () => errorHttp(503),
      () => interaccion('{"r": 1}'),
    );
    vi.stubGlobal("fetch", fetchFalso);
    const promesa = llamarGemini(prompt);
    await vi.runAllTimersAsync();
    expect(await promesa).toEqual({ ok: true, texto: '{"r": 1}' });
    expect(fetchFalso).toHaveBeenCalledTimes(4);
    expect(cuerpoEnviado(fetchFalso, 2).model).toBe("modelo-principal");
    expect(cuerpoEnviado(fetchFalso, 3).model).toBe("modelo-respaldo");
  });

  it.each([404, 500, 502])("con %i del principal pasa directamente al respaldo", async (status) => {
    const fetchFalso = fetchConRespuestas(() => errorHttp(status), () => interaccion('{"r": 1}'));
    vi.stubGlobal("fetch", fetchFalso);
    expect(await llamarGemini(prompt)).toEqual({ ok: true, texto: '{"r": 1}' });
    expect(fetchFalso).toHaveBeenCalledTimes(2);
    expect(cuerpoEnviado(fetchFalso, 1).model).toBe("modelo-respaldo");
  });

  it("con error de red del principal prueba el respaldo", async () => {
    let i = 0;
    const fetchFalso = vi.fn(async () => {
      i++;
      if (i === 1) throw new TypeError("fetch failed");
      return interaccion('{"r": 1}');
    });
    vi.stubGlobal("fetch", fetchFalso);
    expect(await llamarGemini(prompt)).toEqual({ ok: true, texto: '{"r": 1}' });
    expect(fetchFalso).toHaveBeenCalledTimes(2);
  });

  it.each([400, 401, 403])("con %i no usa el respaldo", async (status) => {
    const fetchFalso = fetchConRespuestas(() => errorHttp(status), () => interaccion("{}"));
    vi.stubGlobal("fetch", fetchFalso);
    expect(await llamarGemini(prompt)).toEqual({ ok: false, motivo: "error" });
    expect(fetchFalso).toHaveBeenCalledTimes(1);
  });

  it("si el respaldo también falla, devuelve su motivo", async () => {
    vi.useFakeTimers();
    const fetchFalso = fetchConRespuestas(() => errorHttp(404), () => errorHttp(429));
    vi.stubGlobal("fetch", fetchFalso);
    const promesa = llamarGemini(prompt);
    await vi.runAllTimersAsync();
    expect(await promesa).toEqual({ ok: false, motivo: "cuota" });
    expect(fetchFalso).toHaveBeenCalledTimes(1 + 1 + REINTENTOS_MAXIMOS);
  });

  it("límite: respaldo igual al principal → no se repite la petición", async () => {
    vi.stubEnv("GEMINI_MODEL_RESPALDO", "models/modelo-principal");
    const fetchFalso = fetchConRespuestas(() => errorHttp(404));
    vi.stubGlobal("fetch", fetchFalso);
    expect(await llamarGemini(prompt)).toEqual({ ok: false, motivo: "error" });
    expect(fetchFalso).toHaveBeenCalledTimes(1);
  });
});

describe("reintentosPorModelo", () => {
  it("con uno o dos modelos, todos con los reintentos de siempre", () => {
    expect(reintentosPorModelo(0, 1)).toBe(REINTENTOS_MAXIMOS);
    expect(reintentosPorModelo(0, 2)).toBe(REINTENTOS_MAXIMOS);
    expect(reintentosPorModelo(1, 2)).toBe(REINTENTOS_MAXIMOS);
  });

  it("con tres o más, el principal 1 y los respaldos ninguno", () => {
    expect(reintentosPorModelo(0, 3)).toBe(1);
    expect(reintentosPorModelo(1, 3)).toBe(0);
    expect(reintentosPorModelo(2, 3)).toBe(0);
    expect(reintentosPorModelo(4, 5)).toBe(0);
  });

  it("límite: exactamente tres modelos ya reduce los reintentos", () => {
    expect(reintentosPorModelo(0, 3)).toBeLessThan(REINTENTOS_MAXIMOS);
  });
});

describe("llamarGemini: varios modelos de respaldo (C2.8)", () => {
  beforeEach(() => {
    vi.stubEnv("GEMINI_MODEL_RESPALDO", "respaldo-a,respaldo-b,respaldo-c");
  });

  it("límite: lista con espacios, comas sobrantes, repetidos y el principal → cada modelo una vez y en orden", async () => {
    vi.stubEnv(
      "GEMINI_MODEL_RESPALDO",
      " respaldo-a ,, models/respaldo-b , modelo-principal,respaldo-a, ,",
    );
    const fetchFalso = fetchConRespuestas(() => errorHttp(404));
    vi.stubGlobal("fetch", fetchFalso);
    expect(await llamarGemini(prompt)).toEqual({ ok: false, motivo: "error" });
    expect(modelosPedidos(fetchFalso)).toEqual(["modelo-principal", "respaldo-a", "respaldo-b"]);
  });

  it("un solo respaldo funciona como hasta ahora (2 reintentos en cada modelo)", async () => {
    vi.stubEnv("GEMINI_MODEL_RESPALDO", "respaldo-a");
    vi.useFakeTimers();
    const fetchFalso = fetchConRespuestas(() => errorHttp(503));
    vi.stubGlobal("fetch", fetchFalso);
    const promesa = llamarGemini(prompt);
    await vi.runAllTimersAsync();
    expect(await promesa).toEqual({ ok: false, motivo: "error" });
    expect(modelosPedidos(fetchFalso)).toEqual([
      "modelo-principal",
      "modelo-principal",
      "modelo-principal",
      "respaldo-a",
      "respaldo-a",
      "respaldo-a",
    ]);
  });

  it("prueba los respaldos en orden hasta que uno responde y no sigue después", async () => {
    vi.useFakeTimers();
    const fetchFalso = fetchConRespuestas(
      () => errorHttp(503, "high demand"),
      () => errorHttp(503, "high demand"),
      () => errorHttp(503, "high demand"),
      () => interaccion('{"r": "b"}'),
      () => interaccion('{"r": "c"}'),
    );
    vi.stubGlobal("fetch", fetchFalso);
    const promesa = llamarGemini(prompt);
    await vi.runAllTimersAsync();
    expect(await promesa).toEqual({ ok: true, texto: '{"r": "b"}' });
    // Principal: petición + 1 reintento; respaldo-a sin reintentos; respaldo-b responde;
    // respaldo-c no se llega a probar.
    expect(modelosPedidos(fetchFalso)).toEqual([
      "modelo-principal",
      "modelo-principal",
      "respaldo-a",
      "respaldo-b",
    ]);
  });

  it("con 404 o error de red pasa al siguiente sin esperar", async () => {
    let i = 0;
    const fetchFalso = vi.fn(async () => {
      i++;
      if (i === 1) return errorHttp(404);
      if (i === 2) throw new TypeError("fetch failed");
      return interaccion('{"r": 1}');
    });
    vi.stubGlobal("fetch", fetchFalso);
    expect(await llamarGemini(prompt)).toEqual({ ok: true, texto: '{"r": 1}' });
    expect(fetchFalso).toHaveBeenCalledTimes(3);
  });

  it("si todos fallan devuelve el motivo del último", async () => {
    vi.useFakeTimers();
    const fetchFalso = fetchConRespuestas(
      () => errorHttp(503),
      () => errorHttp(503),
      () => errorHttp(500),
      () => errorHttp(404),
      () => errorHttp(429),
    );
    vi.stubGlobal("fetch", fetchFalso);
    const promesa = llamarGemini(prompt);
    await vi.runAllTimersAsync();
    expect(await promesa).toEqual({ ok: false, motivo: "cuota" });
    expect(modelosPedidos(fetchFalso)).toEqual([
      "modelo-principal",
      "modelo-principal",
      "respaldo-a",
      "respaldo-b",
      "respaldo-c",
    ]);
  });

  it("todos dan 503 → «error» con una sola espera corta en total", async () => {
    vi.useFakeTimers();
    const fetchFalso = fetchConRespuestas(() => errorHttp(503));
    vi.stubGlobal("fetch", fetchFalso);
    let resultado: unknown = null;
    void llamarGemini(prompt).then((r) => (resultado = r));
    await vi.advanceTimersByTimeAsync(ESPERAS_REINTENTO_MS[0]);
    expect(resultado).toEqual({ ok: false, motivo: "error" });
    expect(fetchFalso).toHaveBeenCalledTimes(5);
  });

  it.each([401, 403])("con %i en el principal no prueba ningún respaldo", async (status) => {
    const fetchFalso = fetchConRespuestas(() => errorHttp(status), () => interaccion("{}"));
    vi.stubGlobal("fetch", fetchFalso);
    expect(await llamarGemini(prompt)).toEqual({ ok: false, motivo: "error" });
    expect(fetchFalso).toHaveBeenCalledTimes(1);
  });

  it("varios respaldos lentos (P2): cada uno cortado a su tope, total de 50 s y «tiempo»", async () => {
    vi.useFakeTimers();
    const r = { avisos: vi.spyOn(console, "warn"), errores: vi.spyOn(console, "error") };
    // Cada petición tarda 12 s en dar 503. Principal: 0-12 s (503), espera de 1 s y reintento
    // cortado a los 15 s (su tope). Quedan 35 s entre 3 respaldos: 11,7 s cada uno, todos
    // cortados (15-26,7 s, 26,7-38,3 s y 38,3-50 s).
    const fetchFalso = fetchLento(12_000, () => errorHttp(503));
    vi.stubGlobal("fetch", fetchFalso);
    let resultado: unknown = null;
    void llamarGemini(prompt).then((res) => (resultado = res));
    await vi.advanceTimersByTimeAsync(TOPE_PRINCIPAL_MS);
    expect(modelosPedidos(fetchFalso)).toEqual(["modelo-principal", "modelo-principal", "respaldo-a"]);
    await vi.advanceTimersByTimeAsync(TIEMPO_MAXIMO_MS - TOPE_PRINCIPAL_MS - 1);
    expect(resultado).toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    expect(resultado).toEqual({ ok: false, motivo: "tiempo" });
    expect(modelosPedidos(fetchFalso)).toEqual([
      "modelo-principal",
      "modelo-principal",
      "respaldo-a",
      "respaldo-b",
      "respaldo-c",
    ]);
    const errores = r.errores.mock.calls.flat().map(String);
    expect(errores).toContain("[IA] Gemini (modelo-principal) falló: tiempo agotado (tope 15 s)");
    expect(errores).toContain("[IA] Gemini (respaldo-a) falló: tiempo agotado (tope 11.7 s)");
    expect(errores).toContain("[IA] Gemini (respaldo-c) falló: tiempo agotado (tope 11.7 s)");
    // Nada sigue pendiente después de los 50 s.
    await vi.advanceTimersByTimeAsync(60_000);
    expect(fetchFalso).toHaveBeenCalledTimes(5);
  });

  it("límite (P2): si al respaldo le queda menos del mínimo no se lanza", async () => {
    vi.useFakeTimers();
    // Presupuesto de 20 s: principal 15 s colgado; quedan 5 s (< mínimo) para respaldo-a.
    const fetchFalso = fetchColgado();
    vi.stubGlobal("fetch", fetchFalso);
    const aviso = vi.spyOn(console, "warn");
    let resultado: unknown = null;
    void llamarGemini(prompt, 20_000).then((res) => (resultado = res));
    await vi.advanceTimersByTimeAsync(TOPE_PRINCIPAL_MS);
    expect(resultado).toEqual({ ok: false, motivo: "tiempo" });
    expect(modelosPedidos(fetchFalso)).toEqual(["modelo-principal"]);
    expect(aviso.mock.calls.flat().map(String)).toContain(
      "[IA] Gemini (respaldo-a) no se prueba: quedan 5 s y el mínimo es 8 s",
    );
  });

  it("esquema rechazado en el principal → todos los respaldos van sin esquema", async () => {
    const conEsquema: PromptIA = {
      ...prompt,
      esquema: { type: "object", properties: { n: { type: "string" } }, required: ["n"] },
    };
    const fetchFalso = fetchConRespuestas(
      () => errorHttp(400, "too many states for serving"),
      () => errorHttp(400, "Bad request"),
      () => errorHttp(404),
      () => interaccion('{"n": "b"}'),
    );
    vi.stubGlobal("fetch", fetchFalso);
    expect(await llamarGemini(conEsquema)).toEqual({ ok: true, texto: '{"n": "b"}' });
    expect(modelosPedidos(fetchFalso)).toEqual([
      "modelo-principal",
      "modelo-principal",
      "respaldo-a",
      "respaldo-b",
    ]);
    for (const n of [1, 2, 3]) {
      expect(cuerpoEnviado(fetchFalso, n).response_format).toEqual({
        type: "text",
        mime_type: "application/json",
      });
    }
  });

  it("varios respaldos cuentan como un solo uso del límite diario", async () => {
    vi.useFakeTimers();
    const fetchFalso = fetchConRespuestas(
      () => errorHttp(503),
      () => errorHttp(503),
      () => errorHttp(503),
      () => errorHttp(503),
      () => interaccion('{"resumen": "Hola"}'),
    );
    vi.stubGlobal("fetch", fetchFalso);
    const registrarUso = vi.fn(async () => true);
    const promesa = pedirPropuestaIA(prompt, (json) => json, {
      contarUsosHoy: async () => 0,
      registrarUso,
      iaConfigurada: () => true,
      llamar: (p) => llamarGemini(p),
    });
    await vi.runAllTimersAsync();
    expect(await promesa).toEqual({ ok: true, datos: { resumen: "Hola" } });
    expect(fetchFalso).toHaveBeenCalledTimes(5);
    expect(cuerpoEnviado(fetchFalso, 4).model).toBe("respaldo-c");
    expect(registrarUso).toHaveBeenCalledTimes(1);
  });

  it("indica qué modelo falló y a cuál pasa, sin clave ni prompt", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const aviso = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubGlobal(
      "fetch",
      fetchConRespuestas(
        () => errorHttp(404, `Model not found (key ${CLAVE})`),
        () => errorHttp(500, "Internal"),
        () => interaccion("{}"),
      ),
    );
    expect(await llamarGemini(prompt)).toEqual({ ok: true, texto: "{}" });
    const registro = [...error.mock.calls, ...aviso.mock.calls].flat().map(String).join("\n");
    expect(registro).toContain("Gemini (modelo-principal) falló: HTTP 404");
    expect(registro).toContain("se prueba el respaldo respaldo-a");
    expect(registro).toContain("Gemini (respaldo-a) falló: HTTP 500");
    expect(registro).toContain("se prueba el respaldo respaldo-b");
    expect(registro).not.toContain(CLAVE);
    expect(registro).not.toContain(prompt.usuario);
    expect(registro).not.toContain(prompt.sistema);
  });
});

describe("llamarGemini: esquema rechazado (C2.5)", () => {
  const esquema = {
    type: "object" as const,
    properties: { n: { type: "string" as const } },
    required: ["n"],
  };
  const conEsquema: PromptIA = { ...prompt, esquema };
  const FORMATO_CON_ESQUEMA = { type: "text", mime_type: "application/json", schema: esquema };
  const FORMATO_SIN_ESQUEMA = { type: "text", mime_type: "application/json" };
  const MENSAJE_ESQUEMA =
    "The specified schema produces a constraint that has too many states for serving";

  function deps(registrarUso: () => Promise<boolean>) {
    return {
      contarUsosHoy: async () => 0,
      registrarUso,
      iaConfigurada: () => true,
      llamar: (p: PromptIA) => llamarGemini(p),
    };
  }

  it("400 de esquema → reintenta una vez el mismo modelo sin esquema y funciona", async () => {
    const fetchFalso = fetchConRespuestas(
      () => errorHttp(400, MENSAJE_ESQUEMA),
      () => interaccion('{"n": "x"}'),
    );
    vi.stubGlobal("fetch", fetchFalso);
    const registrarUso = vi.fn(async () => true);
    expect(await pedirPropuestaIA(conEsquema, (json) => json, deps(registrarUso))).toEqual({
      ok: true,
      datos: { n: "x" },
    });
    expect(fetchFalso).toHaveBeenCalledTimes(2);
    expect(cuerpoEnviado(fetchFalso, 0).response_format).toEqual(FORMATO_CON_ESQUEMA);
    const segundo = cuerpoEnviado(fetchFalso, 1);
    expect(segundo.model).toBe("modelo-principal");
    expect(segundo.response_format).toEqual(FORMATO_SIN_ESQUEMA);
    expect(String((fetchFalso.mock.calls[1] as unknown as Llamada)[1].body)).not.toContain('"schema"');
    expect(segundo.generation_config).toEqual(CONFIG_GENERACION);
    expect(registrarUso).toHaveBeenCalledTimes(1);
  });

  it("límite: el 400 de esquema se detecta aunque el mensaje no hable de «schema»", async () => {
    const fetchFalso = fetchConRespuestas(() => errorHttp(400, "Bad request"), () => interaccion("{}"));
    vi.stubGlobal("fetch", fetchFalso);
    expect(await llamarGemini(conEsquema)).toEqual({ ok: true, texto: "{}" });
    expect(cuerpoEnviado(fetchFalso, 1).response_format).toEqual(FORMATO_SIN_ESQUEMA);
  });

  it("sin respaldo: si el reintento sin esquema también da 400, «error» tras 2 peticiones", async () => {
    const fetchFalso = fetchConRespuestas(() => errorHttp(400, MENSAJE_ESQUEMA));
    vi.stubGlobal("fetch", fetchFalso);
    expect(await llamarGemini(conEsquema)).toEqual({ ok: false, motivo: "error" });
    expect(fetchFalso).toHaveBeenCalledTimes(2);
  });

  it.each([401, 403])("con %i y esquema no reintenta sin esquema", async (status) => {
    vi.stubEnv("GEMINI_MODEL_RESPALDO", "modelo-respaldo");
    const fetchFalso = fetchConRespuestas(() => errorHttp(status), () => interaccion("{}"));
    vi.stubGlobal("fetch", fetchFalso);
    expect(await llamarGemini(conEsquema)).toEqual({ ok: false, motivo: "error" });
    expect(fetchFalso).toHaveBeenCalledTimes(1);
  });

  describe("con modelo de respaldo", () => {
    beforeEach(() => {
      vi.stubEnv("GEMINI_MODEL_RESPALDO", "modelo-respaldo");
    });

    it("400 de esquema que persiste sin esquema → pasa al respaldo (ya sin esquema), un solo uso", async () => {
      const fetchFalso = fetchConRespuestas(
        () => errorHttp(400, MENSAJE_ESQUEMA),
        () => errorHttp(400, "Bad request"),
        () => interaccion('{"n": "r"}'),
      );
      vi.stubGlobal("fetch", fetchFalso);
      const registrarUso = vi.fn(async () => true);
      expect(await pedirPropuestaIA(conEsquema, (json) => json, deps(registrarUso))).toEqual({
        ok: true,
        datos: { n: "r" },
      });
      expect(fetchFalso).toHaveBeenCalledTimes(3);
      expect(cuerpoEnviado(fetchFalso, 1).model).toBe("modelo-principal");
      expect(cuerpoEnviado(fetchFalso, 1).response_format).toEqual(FORMATO_SIN_ESQUEMA);
      expect(cuerpoEnviado(fetchFalso, 2).model).toBe("modelo-respaldo");
      expect(cuerpoEnviado(fetchFalso, 2).response_format).toEqual(FORMATO_SIN_ESQUEMA);
      expect(registrarUso).toHaveBeenCalledTimes(1);
    });

    it("400 de esquema y luego 503 sin esquema (tras sus reintentos) → pasa al respaldo", async () => {
      vi.useFakeTimers();
      const fetchFalso = fetchConRespuestas(
        () => errorHttp(400, MENSAJE_ESQUEMA),
        () => errorHttp(503),
        () => errorHttp(503),
        () => errorHttp(503),
        () => interaccion('{"n": "r"}'),
      );
      vi.stubGlobal("fetch", fetchFalso);
      const promesa = llamarGemini(conEsquema);
      await vi.runAllTimersAsync();
      expect(await promesa).toEqual({ ok: true, texto: '{"n": "r"}' });
      expect(fetchFalso).toHaveBeenCalledTimes(5);
      expect(cuerpoEnviado(fetchFalso, 4).model).toBe("modelo-respaldo");
    });

    it("503 tres veces en el principal → respaldo con esquema, un solo uso", async () => {
      vi.useFakeTimers();
      const fetchFalso = fetchConRespuestas(
        () => errorHttp(503),
        () => errorHttp(503),
        () => errorHttp(503),
        () => interaccion('{"n": "r"}'),
      );
      vi.stubGlobal("fetch", fetchFalso);
      const registrarUso = vi.fn(async () => true);
      const promesa = pedirPropuestaIA(conEsquema, (json) => json, deps(registrarUso));
      await vi.runAllTimersAsync();
      expect(await promesa).toEqual({ ok: true, datos: { n: "r" } });
      expect(fetchFalso).toHaveBeenCalledTimes(4);
      for (const n of [0, 1, 2]) {
        expect(cuerpoEnviado(fetchFalso, n).model).toBe("modelo-principal");
        expect(cuerpoEnviado(fetchFalso, n).response_format).toEqual(FORMATO_CON_ESQUEMA);
      }
      expect(cuerpoEnviado(fetchFalso, 3).model).toBe("modelo-respaldo");
      expect(cuerpoEnviado(fetchFalso, 3).response_format).toEqual(FORMATO_CON_ESQUEMA);
      expect(registrarUso).toHaveBeenCalledTimes(1);
    });

    it("caso real: 503×3 en el principal y 400 de esquema en el respaldo → respaldo sin esquema", async () => {
      vi.useFakeTimers();
      const fetchFalso = fetchConRespuestas(
        () => errorHttp(503, "high demand"),
        () => errorHttp(503, "high demand"),
        () => errorHttp(503, "high demand"),
        () => errorHttp(400, MENSAJE_ESQUEMA),
        () => interaccion('{"n": "r"}'),
      );
      vi.stubGlobal("fetch", fetchFalso);
      const registrarUso = vi.fn(async () => true);
      const promesa = pedirPropuestaIA(conEsquema, (json) => json, deps(registrarUso));
      await vi.runAllTimersAsync();
      expect(await promesa).toEqual({ ok: true, datos: { n: "r" } });
      expect(fetchFalso).toHaveBeenCalledTimes(5);
      expect(cuerpoEnviado(fetchFalso, 3).model).toBe("modelo-respaldo");
      expect(cuerpoEnviado(fetchFalso, 3).response_format).toEqual(FORMATO_CON_ESQUEMA);
      expect(cuerpoEnviado(fetchFalso, 4).model).toBe("modelo-respaldo");
      expect(cuerpoEnviado(fetchFalso, 4).response_format).toEqual(FORMATO_SIN_ESQUEMA);
      expect(registrarUso).toHaveBeenCalledTimes(1);
    });

    it("límite: si todo da 400, «error» sin pasar de 3 peticiones", async () => {
      const fetchFalso = fetchConRespuestas(() => errorHttp(400, MENSAJE_ESQUEMA));
      vi.stubGlobal("fetch", fetchFalso);
      expect(await llamarGemini(conEsquema)).toEqual({ ok: false, motivo: "error" });
      expect(fetchFalso).toHaveBeenCalledTimes(3);
    });
  });

  it("avisa del reintento sin esquema (también en producción), sin clave ni prompt", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const aviso = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.stubGlobal(
      "fetch",
      fetchConRespuestas(() => errorHttp(400, `${MENSAJE_ESQUEMA} (key ${CLAVE})`), () => interaccion("{}")),
    );
    expect(await llamarGemini(conEsquema)).toEqual({ ok: true, texto: "{}" });
    const registro = aviso.mock.calls.flat().map(String).join("\n");
    expect(registro).toContain("400");
    expect(registro).toContain("se reintenta sin esquema");
    expect(registro).toContain("modelo-principal");
    expect(registro).not.toContain(CLAVE);
    expect(registro).not.toContain(prompt.usuario);
    expect(registro).not.toContain(prompt.sistema);
  });
});

describe("topeDelModelo (P2)", () => {
  it("presupuesto de 50 s y tope del principal de 15 s", () => {
    expect(TIEMPO_MAXIMO_MS).toBe(50_000);
    expect(TOPE_PRINCIPAL_MS).toBe(15_000);
    expect(TIEMPO_MAXIMO_MS).toBeLessThan(60_000);
  });

  it("un solo modelo: todo lo que queda", () => {
    expect(topeDelModelo(0, 1, TIEMPO_MAXIMO_MS)).toBe(TIEMPO_MAXIMO_MS);
  });

  it("1 principal + 3 respaldos que no responden: 15 s y luego 35 s a partes iguales", () => {
    expect(topeDelModelo(0, 4, 50_000)).toBe(15_000);
    expect(topeDelModelo(1, 4, 35_000)).toBe(11_666);
    expect(topeDelModelo(2, 4, 23_334)).toBe(11_667);
    expect(topeDelModelo(3, 4, 11_667)).toBe(11_667);
  });

  it("un respaldo que queda solo se lleva todo lo que queda", () => {
    expect(topeDelModelo(1, 2, 35_000)).toBe(35_000);
  });

  it("límite: el reparto nunca baja del mínimo ni pasa de lo que queda", () => {
    expect(topeDelModelo(1, 5, 20_000)).toBe(TOPE_MINIMO_RESPALDO_MS);
    expect(topeDelModelo(1, 3, TOPE_MINIMO_RESPALDO_MS)).toBe(TOPE_MINIMO_RESPALDO_MS);
    expect(topeDelModelo(0, 3, 10_000)).toBe(10_000);
  });

  it("límite: sin tiempo para el mínimo, el respaldo no se lanza (0)", () => {
    expect(topeDelModelo(1, 2, TOPE_MINIMO_RESPALDO_MS - 1)).toBe(0);
    expect(topeDelModelo(0, 1, 0)).toBe(0);
    expect(topeDelModelo(2, 3, -5)).toBe(0);
  });
});

describe("llamarGemini: presupuesto total y tope por modelo (P2)", () => {
  it("un solo modelo colgado → motivo «tiempo» al llegar a los 50 s", async () => {
    vi.useFakeTimers();
    const fetchFalso = fetchColgado();
    vi.stubGlobal("fetch", fetchFalso);
    let resultado: unknown = null;
    void llamarGemini(prompt).then((r) => (resultado = r));
    await vi.advanceTimersByTimeAsync(TIEMPO_MAXIMO_MS - 1);
    expect(resultado).toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    expect(resultado).toEqual({ ok: false, motivo: "tiempo" });
    expect(fetchFalso).toHaveBeenCalledTimes(1);
  });

  it("principal lento → se corta a los 15 s y el respaldo responde dentro del presupuesto, un solo uso", async () => {
    vi.stubEnv("GEMINI_MODEL_RESPALDO", "modelo-respaldo");
    vi.useFakeTimers();
    const error = vi.spyOn(console, "error");
    const colgado = fetchColgado();
    const respaldo = fetchLento(10_000, () => interaccion('{"resumen": "Hola"}'));
    const fetchFalso = vi.fn((url: string, init: RequestInit) =>
      fetchFalso.mock.calls.length === 1 ? colgado(url, init) : respaldo(url, init),
    );
    vi.stubGlobal("fetch", fetchFalso);
    const registrarUso = vi.fn(async () => true);
    let resultado: unknown = null;
    void pedirPropuestaIA(prompt, (json) => json, {
      contarUsosHoy: async () => 0,
      registrarUso,
      iaConfigurada: () => true,
      llamar: (p) => llamarGemini(p),
    }).then((r) => (resultado = r));

    await vi.advanceTimersByTimeAsync(TOPE_PRINCIPAL_MS - 1);
    expect(fetchFalso).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    // A los 15 s se corta el principal y se lanza el respaldo.
    expect(modelosPedidos(fetchFalso)).toEqual(["modelo-principal", "modelo-respaldo"]);
    expect(error.mock.calls.flat().map(String)).toContain(
      "[IA] Gemini (modelo-principal) falló: tiempo agotado (tope 15 s)",
    );
    await vi.advanceTimersByTimeAsync(10_000);
    // A los 25 s (dentro de los 50 s) llega la respuesta del respaldo.
    expect(resultado).toEqual({ ok: true, datos: { resumen: "Hola" } });
    expect(registrarUso).toHaveBeenCalledTimes(1);
  });

  it("los reintentos ante 503 cuentan dentro del tope del principal", async () => {
    vi.stubEnv("GEMINI_MODEL_RESPALDO", "modelo-respaldo");
    vi.useFakeTimers();
    // El principal tarda 10 s en dar 503; tras 1 s de espera el reintento se cuelga y se corta
    // a los 15 s (tope del principal); el respaldo responde al momento.
    const colgado = fetchColgado();
    const fetchFalso = vi.fn(async (url: string, init: RequestInit) => {
      const n = fetchFalso.mock.calls.length;
      if (n === 1) {
        await new Promise((resolve) => setTimeout(resolve, 10_000));
        return errorHttp(503);
      }
      if (n === 2) return colgado(url, init);
      return interaccion('{"r": 1}');
    });
    vi.stubGlobal("fetch", fetchFalso);
    let resultado: unknown = null;
    void llamarGemini(prompt).then((r) => (resultado = r));
    await vi.advanceTimersByTimeAsync(TOPE_PRINCIPAL_MS - 1);
    expect(resultado).toBeNull();
    expect(fetchFalso).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(resultado).toEqual({ ok: true, texto: '{"r": 1}' });
    expect(modelosPedidos(fetchFalso)).toEqual([
      "modelo-principal",
      "modelo-principal",
      "modelo-respaldo",
    ]);
  });

  it("400 de esquema a los 14 s y reintento sin esquema colgado → respaldo sin esquema, «tiempo» a los 50 s y un solo uso (C2.6b, P2)", async () => {
    vi.stubEnv("GEMINI_MODEL_RESPALDO", "modelo-respaldo");
    vi.useFakeTimers();
    const conEsquema: PromptIA = {
      ...prompt,
      esquema: { type: "object", properties: { n: { type: "string" } }, required: ["n"] },
    };
    let i = 0;
    const colgado = fetchColgado();
    const fetchFalso = vi.fn(async (url: string, init: RequestInit) => {
      i++;
      if (i === 1) {
        await new Promise((resolve) => setTimeout(resolve, 14_000));
        return errorHttp(400, "too many states for serving");
      }
      return colgado(url, init);
    });
    vi.stubGlobal("fetch", fetchFalso);
    const registrarUso = vi.fn(async () => true);
    let motivo: unknown = null;
    let resultado: unknown = null;
    void pedirPropuestaIA(conEsquema, (json) => json, {
      contarUsosHoy: async () => 0,
      registrarUso,
      iaConfigurada: () => true,
      llamar: async (p) => {
        const r = await llamarGemini(p);
        motivo = r.ok ? null : r.motivo;
        return r;
      },
    }).then((r) => (resultado = r));
    await vi.advanceTimersByTimeAsync(TOPE_PRINCIPAL_MS);
    // El reintento sin esquema se corta a los 15 s y se pasa al respaldo, ya sin esquema.
    expect(fetchFalso).toHaveBeenCalledTimes(3);
    expect(cuerpoEnviado(fetchFalso, 1).model).toBe("modelo-principal");
    expect(cuerpoEnviado(fetchFalso, 2).model).toBe("modelo-respaldo");
    for (const n of [1, 2]) {
      expect(cuerpoEnviado(fetchFalso, n).response_format).toEqual({
        type: "text",
        mime_type: "application/json",
      });
    }
    await vi.advanceTimersByTimeAsync(TIEMPO_MAXIMO_MS - TOPE_PRINCIPAL_MS - 1);
    expect(resultado).toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    expect(motivo).toBe("tiempo");
    expect(resultado).toEqual({ ok: false, error: MENSAJE_IA_NO_DISPONIBLE });
    expect(registrarUso).toHaveBeenCalledTimes(1);
    // Nada sigue pendiente después de los 50 s.
    await vi.advanceTimersByTimeAsync(60_000);
    expect(fetchFalso).toHaveBeenCalledTimes(3);
  });

  it("límite: no reintenta si la espera no cabe en el tiempo que queda", async () => {
    vi.useFakeTimers();
    const fetchFalso = fetchConRespuestas(() => errorHttp(429));
    vi.stubGlobal("fetch", fetchFalso);
    const promesa = llamarGemini(prompt, ESPERAS_REINTENTO_MS[0]);
    await vi.runAllTimersAsync();
    expect(await promesa).toEqual({ ok: false, motivo: "cuota" });
    expect(fetchFalso).toHaveBeenCalledTimes(1);
  });
});

describe("llamarGemini: registro de errores (P1: también fuera de desarrollo)", () => {
  /** Lo registrado en la prueba: errores (console.error) y avisos (console.warn). */
  function registros() {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const aviso = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    return {
      errores: () => error.mock.calls.flat().map(String),
      avisos: () => aviso.mock.calls.flat().map(String),
    };
  }

  it.each(["production", "test", "development"])(
    "en %s registra con console.error el modelo, el código y el mensaje, nunca la clave ni el prompt",
    async (entorno) => {
      vi.stubEnv("NODE_ENV", entorno);
      const r = registros();
      vi.stubGlobal(
        "fetch",
        fetchConRespuestas(() => errorHttp(404, `Model not found (key ${CLAVE})`)),
      );
      expect(await llamarGemini(prompt)).toEqual({ ok: false, motivo: "error" });

      expect(r.errores()).toEqual([
        "[IA] Gemini (modelo-principal) falló: HTTP 404 · 404 · Model not found (key [clave oculta])",
      ]);
      const todo = [...r.errores(), ...r.avisos()].join("\n");
      expect(todo).not.toContain(CLAVE);
      expect(todo).not.toContain(prompt.usuario);
      expect(todo).not.toContain(prompt.sistema);
    },
  );

  it("en producción registra el tiempo agotado y el error de red (con su causa)", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("GEMINI_MODEL_RESPALDO", "respaldo-a");
    vi.useFakeTimers();
    const r = registros();
    const red = new TypeError("fetch failed", { cause: new Error("getaddrinfo ENOTFOUND") });
    let n = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn((_url: string, init: RequestInit) => {
        n++;
        if (n === 1) return Promise.reject(red);
        return new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener("abort", () => reject(new DOMException("abort", "AbortError")));
        });
      }),
    );
    const promesa = llamarGemini(prompt);
    await vi.runAllTimersAsync();
    expect(await promesa).toEqual({ ok: false, motivo: "tiempo" });
    expect(r.errores()).toEqual([
      "[IA] Gemini (modelo-principal) falló: error de red · fetch failed (getaddrinfo ENOTFOUND)",
      "[IA] Gemini (respaldo-a) falló: tiempo agotado (tope 50 s)",
    ]);
    expect(r.avisos()).toEqual([
      "[IA] Gemini (modelo-principal) no respondió: se prueba el respaldo respaldo-a",
    ]);
  });

  it("en producción registra una respuesta 2xx sin texto (solo el estado, no el contenido)", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const r = registros();
    vi.stubGlobal("fetch", fetchConRespuestas(() => interaccion("Ana Pérez", "failed")));
    expect(await llamarGemini(prompt)).toEqual({ ok: false, motivo: "error" });
    expect(r.errores()).toEqual([
      "[IA] Gemini (modelo-principal) falló: HTTP 200 · respuesta sin texto (status failed)",
    ]);
  });

  it.each([
    ["GEMINI_API_KEY", { GEMINI_API_KEY: "", GEMINI_MODEL: "modelo-principal" }],
    ["GEMINI_MODEL", { GEMINI_API_KEY: CLAVE, GEMINI_MODEL: "  " }],
    ["GEMINI_API_KEY y GEMINI_MODEL", { GEMINI_API_KEY: "", GEMINI_MODEL: "" }],
  ] as const)("falta de %s: lo registra por su nombre y sin valores", async (faltan, variables) => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("GEMINI_API_KEY", variables.GEMINI_API_KEY);
    vi.stubEnv("GEMINI_MODEL", variables.GEMINI_MODEL);
    const r = registros();
    const fetchFalso = fetchConRespuestas(() => interaccion("{}"));
    vi.stubGlobal("fetch", fetchFalso);

    expect(await llamarGemini(prompt)).toEqual({ ok: false, motivo: "sin_clave" });
    expect(dependenciasIA({} as ClienteUsos, "u").iaConfigurada()).toBe(false);
    expect(fetchFalso).not.toHaveBeenCalled();
    const linea = `[IA] IA sin configurar: falta ${faltan}`;
    expect(r.errores()).toEqual([linea, linea]);
    expect(r.errores().join("\n")).not.toContain(CLAVE);
    expect(r.errores().join("\n")).not.toContain("modelo-principal");
  });

  it("límite: si todo va bien no registra nada", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const r = registros();
    vi.stubGlobal("fetch", fetchConRespuestas(() => interaccion("{}")));
    expect(await llamarGemini(prompt)).toEqual({ ok: true, texto: "{}" });
    expect(dependenciasIA({} as ClienteUsos, "u").iaConfigurada()).toBe(true);
    expect(r.errores()).toEqual([]);
    expect(r.avisos()).toEqual([]);
  });

  it("fallo al contar usos con las dependencias reales: queda registrado y no se llama a Gemini", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const r = registros();
    const fetchFalso = fetchConRespuestas(() => interaccion("{}"));
    vi.stubGlobal("fetch", fetchFalso);
    const supabase = {
      from: () => {
        throw new Error("sin conexión");
      },
    } as unknown as ClienteUsos;

    const resultado = await pedirPropuestaIA(prompt, () => ({}), dependenciasIA(supabase, "u"));
    expect(resultado).toEqual({ ok: false, error: MENSAJE_IA_NO_DISPONIBLE });
    expect(fetchFalso).not.toHaveBeenCalled();
    expect(r.errores()).toEqual([
      "[IA] No se han podido contar los usos de hoy: sin conexión",
      "[IA] Se muestra «no disponible»: no se han podido contar los usos de hoy",
    ]);
  });
});

describe("llamarGemini: razonamiento bajo (P2)", () => {
  const esquema = {
    type: "object" as const,
    properties: { n: { type: "string" as const } },
    required: ["n"],
  };
  const MENSAJE_THINKING = "thinking_level 'low' is not supported for this model";

  it("el cuerpo lleva generation_config.thinking_level = «low» y la semilla", async () => {
    expect(NIVEL_RAZONAMIENTO).toBe("low");
    const fetchFalso = fetchConRespuestas(() => interaccion("{}"));
    vi.stubGlobal("fetch", fetchFalso);
    await llamarGemini(prompt);
    expect(cuerpoEnviado(fetchFalso).generation_config).toEqual({
      seed: SEMILLA_IA,
      thinking_level: "low",
    });
  });

  it("400 que menciona «thinking» → repite sin thinking_level (con la semilla) y avisa", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const aviso = vi.spyOn(console, "warn");
    const fetchFalso = fetchConRespuestas(
      () => errorHttp(400, `${MENSAJE_THINKING} (key ${CLAVE})`),
      () => interaccion('{"n": "x"}'),
    );
    vi.stubGlobal("fetch", fetchFalso);
    expect(await llamarGemini(prompt)).toEqual({ ok: true, texto: '{"n": "x"}' });
    expect(modelosPedidos(fetchFalso)).toEqual(["modelo-principal", "modelo-principal"]);
    expect(cuerpoEnviado(fetchFalso, 1).generation_config).toEqual({ seed: SEMILLA_IA });
    const avisos = aviso.mock.calls.flat().map(String);
    expect(avisos).toEqual([
      "[IA] Gemini (modelo-principal) rechazó thinking_level (HTTP 400): se reintenta sin thinking_level",
    ]);
    expect(avisos.join("\n")).not.toContain(CLAVE);
  });

  it("con esquema: el 400 de «thinking» no quita el esquema; si luego rechaza el esquema, quita también el esquema", async () => {
    const fetchFalso = fetchConRespuestas(
      () => errorHttp(400, MENSAJE_THINKING),
      () => errorHttp(400, "too many states for serving"),
      () => interaccion('{"n": "x"}'),
    );
    vi.stubGlobal("fetch", fetchFalso);
    expect(await llamarGemini({ ...prompt, esquema })).toEqual({ ok: true, texto: '{"n": "x"}' });
    expect(fetchFalso).toHaveBeenCalledTimes(3);
    expect(cuerpoEnviado(fetchFalso, 1).response_format).toEqual({
      type: "text",
      mime_type: "application/json",
      schema: esquema,
    });
    expect(cuerpoEnviado(fetchFalso, 1).generation_config).toEqual({ seed: SEMILLA_IA });
    expect(cuerpoEnviado(fetchFalso, 2).response_format).toEqual({
      type: "text",
      mime_type: "application/json",
    });
    expect(cuerpoEnviado(fetchFalso, 2).generation_config).toEqual({ seed: SEMILLA_IA });
  });

  it("límite: sin respaldo, si sin thinking_level vuelve a dar 400 → «error» tras 2 peticiones", async () => {
    const fetchFalso = fetchConRespuestas(() => errorHttp(400, MENSAJE_THINKING));
    vi.stubGlobal("fetch", fetchFalso);
    expect(await llamarGemini(prompt)).toEqual({ ok: false, motivo: "error" });
    expect(fetchFalso).toHaveBeenCalledTimes(2);
  });

  it("el respaldo vuelve a pedir thinking_level aunque el principal lo rechazara", async () => {
    vi.stubEnv("GEMINI_MODEL_RESPALDO", "modelo-respaldo");
    const fetchFalso = fetchConRespuestas(
      () => errorHttp(400, MENSAJE_THINKING),
      () => errorHttp(404),
      () => interaccion("{}"),
    );
    vi.stubGlobal("fetch", fetchFalso);
    expect(await llamarGemini(prompt)).toEqual({ ok: true, texto: "{}" });
    expect(cuerpoEnviado(fetchFalso, 2).model).toBe("modelo-respaldo");
    expect(cuerpoEnviado(fetchFalso, 2).generation_config).toEqual(CONFIG_GENERACION);
  });

  it("límite: un 400 sin «thinking» y sin esquema no se repite", async () => {
    const fetchFalso = fetchConRespuestas(() => errorHttp(400, "Bad request"));
    vi.stubGlobal("fetch", fetchFalso);
    expect(await llamarGemini(prompt)).toEqual({ ok: false, motivo: "error" });
    expect(fetchFalso).toHaveBeenCalledTimes(1);
  });
});

describe("dependenciasIA", () => {
  it("indica si la IA está configurada según las variables de entorno", () => {
    const supabase = {} as ClienteUsos;
    expect(dependenciasIA(supabase, "u").iaConfigurada()).toBe(true);
    vi.stubEnv("GEMINI_MODEL", "");
    expect(dependenciasIA(supabase, "u").iaConfigurada()).toBe(false);
  });
});

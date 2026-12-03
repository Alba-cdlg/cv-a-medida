// Pruebas de la llamada a Gemini con `fetch` simulado: nunca sale a la red.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dependenciasIA, llamarGemini, TIEMPO_MAXIMO_MS } from "./cliente";
import type { ClienteUsos } from "./limite";

const prompt = { sistema: "reglas", usuario: "datos" };

function respuestaGemini(texto: string, status = 200): Response {
  return new Response(
    JSON.stringify({ candidates: [{ content: { parts: [{ text: texto }] } }] }),
    { status, headers: { "Content-Type": "application/json" } },
  );
}

beforeEach(() => {
  vi.stubEnv("GEMINI_API_KEY", "clave-de-prueba");
  vi.stubEnv("GEMINI_MODEL", "modelo-de-prueba");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("llamarGemini", () => {
  it("pide JSON con la clave en la cabecera y devuelve el texto", async () => {
    const fetchFalso = vi.fn(async () => respuestaGemini('{"a": 1}'));
    vi.stubGlobal("fetch", fetchFalso);
    expect(await llamarGemini(prompt)).toEqual({ ok: true, texto: '{"a": 1}' });

    const [url, init] = fetchFalso.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("/models/modelo-de-prueba:generateContent");
    expect(url).not.toContain("clave-de-prueba");
    expect(init.headers).toMatchObject({ "x-goog-api-key": "clave-de-prueba" });
    expect(String(init.body)).toContain('"responseMimeType":"application/json"');
  });

  it("error de cuota (429) → motivo «cuota»", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 429 })));
    expect(await llamarGemini(prompt)).toEqual({ ok: false, motivo: "cuota" });
  });

  it("otro error HTTP o de red → motivo «error»", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 500 })));
    expect(await llamarGemini(prompt)).toEqual({ ok: false, motivo: "error" });
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("fetch failed"))));
    expect(await llamarGemini(prompt)).toEqual({ ok: false, motivo: "error" });
  });

  it("tiempo agotado → motivo «tiempo» (máximo 30 s)", async () => {
    expect(TIEMPO_MAXIMO_MS).toBe(30_000);
    // Gemini simulado que no responde nunca: solo termina cuando se aborta la petición.
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (_url: string, init: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init.signal?.addEventListener("abort", () => reject(init.signal?.reason));
          }),
      ),
    );
    expect(await llamarGemini(prompt, 10)).toEqual({ ok: false, motivo: "tiempo" });
  });

  it("falta de clave → motivo «sin_clave» sin hacer ninguna petición", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    const fetchFalso = vi.fn(async () => respuestaGemini("{}"));
    vi.stubGlobal("fetch", fetchFalso);
    expect(await llamarGemini(prompt)).toEqual({ ok: false, motivo: "sin_clave" });
    expect(fetchFalso).not.toHaveBeenCalled();
  });

  it("límite: respuesta sin candidatos → texto vacío (luego no valida)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 200 })));
    expect(await llamarGemini(prompt)).toEqual({ ok: true, texto: "" });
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

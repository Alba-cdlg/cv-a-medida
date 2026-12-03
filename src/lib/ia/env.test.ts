import { afterEach, describe, expect, it, vi } from "vitest";
import { iaEnv } from "./env";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("iaEnv", () => {
  it("devuelve la clave y el modelo si están puestos", () => {
    vi.stubEnv("GEMINI_API_KEY", "clave-de-prueba");
    vi.stubEnv("GEMINI_MODEL", "modelo-de-prueba");
    expect(iaEnv()).toEqual({ clave: "clave-de-prueba", modelo: "modelo-de-prueba" });
  });

  it("devuelve null (sin lanzar) si falta la clave", () => {
    vi.stubEnv("GEMINI_API_KEY", undefined);
    vi.stubEnv("GEMINI_MODEL", "modelo-de-prueba");
    expect(iaEnv()).toBeNull();
  });

  it("devuelve null si falta el modelo", () => {
    vi.stubEnv("GEMINI_API_KEY", "clave-de-prueba");
    vi.stubEnv("GEMINI_MODEL", "");
    expect(iaEnv()).toBeNull();
  });

  it("límite: una clave con solo espacios cuenta como vacía y se recortan los espacios", () => {
    vi.stubEnv("GEMINI_API_KEY", "   ");
    vi.stubEnv("GEMINI_MODEL", "modelo");
    expect(iaEnv()).toBeNull();
    vi.stubEnv("GEMINI_API_KEY", " clave ");
    vi.stubEnv("GEMINI_MODEL", " modelo ");
    expect(iaEnv()).toEqual({ clave: "clave", modelo: "modelo" });
  });
});

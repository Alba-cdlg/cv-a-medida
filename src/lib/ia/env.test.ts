import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { iaEnv, normalizarModelo } from "./env";

beforeEach(() => {
  vi.stubEnv("GEMINI_MODEL_RESPALDO", undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("iaEnv", () => {
  it("devuelve la clave y el modelo si están puestos (sin respaldo)", () => {
    vi.stubEnv("GEMINI_API_KEY", "clave-de-prueba");
    vi.stubEnv("GEMINI_MODEL", "modelo-de-prueba");
    expect(iaEnv()).toEqual({
      clave: "clave-de-prueba",
      modelo: "modelo-de-prueba",
      modeloRespaldo: null,
    });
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
    expect(iaEnv()).toEqual({ clave: "clave", modelo: "modelo", modeloRespaldo: null });
  });

  it("lee el modelo de respaldo y quita el prefijo models/", () => {
    vi.stubEnv("GEMINI_API_KEY", "clave");
    vi.stubEnv("GEMINI_MODEL", "models/principal");
    vi.stubEnv("GEMINI_MODEL_RESPALDO", " models/respaldo ");
    expect(iaEnv()).toEqual({ clave: "clave", modelo: "principal", modeloRespaldo: "respaldo" });
  });

  it("límite: respaldo vacío o igual al principal → sin respaldo", () => {
    vi.stubEnv("GEMINI_API_KEY", "clave");
    vi.stubEnv("GEMINI_MODEL", "principal");
    vi.stubEnv("GEMINI_MODEL_RESPALDO", "   ");
    expect(iaEnv()?.modeloRespaldo).toBeNull();
    vi.stubEnv("GEMINI_MODEL_RESPALDO", "models/principal");
    expect(iaEnv()?.modeloRespaldo).toBeNull();
  });

  it("un respaldo sin modelo principal no basta", () => {
    vi.stubEnv("GEMINI_API_KEY", "clave");
    vi.stubEnv("GEMINI_MODEL", "");
    vi.stubEnv("GEMINI_MODEL_RESPALDO", "respaldo");
    expect(iaEnv()).toBeNull();
  });
});

describe("normalizarModelo", () => {
  it("deja igual un id sin prefijo y recorta espacios", () => {
    expect(normalizarModelo(" gemini-x-flash ")).toBe("gemini-x-flash");
  });

  it("quita el prefijo models/", () => {
    expect(normalizarModelo("models/gemini-x-flash")).toBe("gemini-x-flash");
  });

  it("límite: vacío, undefined o solo el prefijo → cadena vacía", () => {
    expect(normalizarModelo(undefined)).toBe("");
    expect(normalizarModelo("")).toBe("");
    expect(normalizarModelo("models/")).toBe("");
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { iaEnv, leerModelosRespaldo, limpiarValor, normalizarModelo, variablesIAQueFaltan } from "./env";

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
      modelosRespaldo: [],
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
    expect(iaEnv()).toEqual({ clave: "clave", modelo: "modelo", modelosRespaldo: [] });
  });

  it("lee el modelo de respaldo y quita el prefijo models/", () => {
    vi.stubEnv("GEMINI_API_KEY", "clave");
    vi.stubEnv("GEMINI_MODEL", "models/principal");
    vi.stubEnv("GEMINI_MODEL_RESPALDO", " models/respaldo ");
    expect(iaEnv()).toEqual({ clave: "clave", modelo: "principal", modelosRespaldo: ["respaldo"] });
  });

  it("límite: respaldo vacío o igual al principal → sin respaldo", () => {
    vi.stubEnv("GEMINI_API_KEY", "clave");
    vi.stubEnv("GEMINI_MODEL", "principal");
    vi.stubEnv("GEMINI_MODEL_RESPALDO", "   ");
    expect(iaEnv()?.modelosRespaldo).toEqual([]);
    vi.stubEnv("GEMINI_MODEL_RESPALDO", "models/principal");
    expect(iaEnv()?.modelosRespaldo).toEqual([]);
  });

  it("lee varios respaldos separados por comas, en orden", () => {
    vi.stubEnv("GEMINI_API_KEY", "clave");
    vi.stubEnv("GEMINI_MODEL", "principal");
    vi.stubEnv("GEMINI_MODEL_RESPALDO", " r1 ,, models/r2,  ,r1, principal ,r3,");
    expect(iaEnv()?.modelosRespaldo).toEqual(["r1", "r2", "r3"]);
  });

  it("límite: GEMINI_MODEL_RESPALDO ausente → sin respaldo", () => {
    vi.stubEnv("GEMINI_API_KEY", "clave");
    vi.stubEnv("GEMINI_MODEL", "principal");
    vi.stubEnv("GEMINI_MODEL_RESPALDO", undefined);
    expect(iaEnv()?.modelosRespaldo).toEqual([]);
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

describe("leerModelosRespaldo", () => {
  it("un solo modelo funciona como antes", () => {
    expect(leerModelosRespaldo("gemini-x-flash", "principal")).toEqual(["gemini-x-flash"]);
    expect(leerModelosRespaldo(" models/gemini-x-flash ", "principal")).toEqual(["gemini-x-flash"]);
  });

  it("varios modelos: recorta espacios y conserva el orden", () => {
    expect(leerModelosRespaldo("a, b ,c", "principal")).toEqual(["a", "b", "c"]);
  });

  it("ignora entradas vacías y comas sobrantes", () => {
    expect(leerModelosRespaldo(",, a ,, ,b,", "principal")).toEqual(["a", "b"]);
  });

  it("ignora repetidos, también con y sin models/, y el modelo principal", () => {
    expect(leerModelosRespaldo("a,models/a,principal,b, models/principal ,b", "principal")).toEqual([
      "a",
      "b",
    ]);
  });

  it("límite: vacío, undefined, solo comas o solo el principal → lista vacía", () => {
    expect(leerModelosRespaldo(undefined, "principal")).toEqual([]);
    expect(leerModelosRespaldo("", "principal")).toEqual([]);
    expect(leerModelosRespaldo(" , ,, ", "principal")).toEqual([]);
    expect(leerModelosRespaldo("principal", "principal")).toEqual([]);
    expect(leerModelosRespaldo("models/", "principal")).toEqual([]);
  });
});

describe("limpiarValor", () => {
  it("quita espacios, saltos de línea y comillas que envuelven el valor entero", () => {
    expect(limpiarValor("  abc\n")).toBe("abc");
    expect(limpiarValor('"abc"')).toBe("abc");
    expect(limpiarValor("'abc'")).toBe("abc");
    expect(limpiarValor(' " abc " ')).toBe("abc");
  });

  it("no toca comillas que no envuelven el valor entero o no casan", () => {
    expect(limpiarValor('"abc')).toBe('"abc');
    expect(limpiarValor("\"abc'")).toBe("\"abc'");
    expect(limpiarValor('a"b"c')).toBe('a"b"c');
  });

  it("límite: undefined, vacío o solo comillas → cadena vacía", () => {
    expect(limpiarValor(undefined)).toBe("");
    expect(limpiarValor("")).toBe("");
    expect(limpiarValor('""')).toBe("");
    expect(limpiarValor("' '")).toBe("");
  });
});

describe("iaEnv con valores pegados entre comillas (P1)", () => {
  it("quita las comillas de la clave, el modelo y la lista de respaldo", () => {
    vi.stubEnv("GEMINI_API_KEY", '"clave"');
    vi.stubEnv("GEMINI_MODEL", "'models/principal' ");
    vi.stubEnv("GEMINI_MODEL_RESPALDO", '"r1, r2"');
    expect(iaEnv()).toEqual({ clave: "clave", modelo: "principal", modelosRespaldo: ["r1", "r2"] });
  });

  it("límite: se lee en cada llamada, no se queda con el valor anterior", () => {
    vi.stubEnv("GEMINI_API_KEY", "clave");
    vi.stubEnv("GEMINI_MODEL", "uno");
    expect(iaEnv()?.modelo).toBe("uno");
    vi.stubEnv("GEMINI_MODEL", "dos");
    expect(iaEnv()?.modelo).toBe("dos");
  });
});

describe("variablesIAQueFaltan", () => {
  it("con las dos puestas no falta ninguna", () => {
    vi.stubEnv("GEMINI_API_KEY", "clave-secreta");
    vi.stubEnv("GEMINI_MODEL", "modelo");
    expect(variablesIAQueFaltan()).toEqual([]);
  });

  it("indica solo los nombres de las que faltan, nunca los valores", () => {
    vi.stubEnv("GEMINI_API_KEY", "clave-secreta");
    vi.stubEnv("GEMINI_MODEL", undefined);
    expect(variablesIAQueFaltan()).toEqual(["GEMINI_MODEL"]);
    vi.stubEnv("GEMINI_API_KEY", undefined);
    vi.stubEnv("GEMINI_MODEL", "modelo");
    expect(variablesIAQueFaltan()).toEqual(["GEMINI_API_KEY"]);
  });

  it("límite: solo espacios, comillas vacías o solo models/ cuentan como que falta", () => {
    vi.stubEnv("GEMINI_API_KEY", '  ""  ');
    vi.stubEnv("GEMINI_MODEL", "models/");
    expect(variablesIAQueFaltan()).toEqual(["GEMINI_API_KEY", "GEMINI_MODEL"]);
  });
});

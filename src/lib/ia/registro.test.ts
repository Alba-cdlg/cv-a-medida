import { afterEach, describe, expect, it, vi } from "vitest";
import {
  LARGO_MAXIMO_REGISTRO,
  PREFIJO_REGISTRO,
  describirErrorBd,
  registrarAvisoIA,
  registrarErrorIA,
  textoSeguro,
} from "./registro";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("textoSeguro", () => {
  it("tapa la clave allí donde aparezca", () => {
    expect(textoSeguro("clave abc123 no válida: abc123", ["abc123"])).toBe(
      "clave [clave oculta] no válida: [clave oculta]",
    );
  });

  it("junta saltos de línea y recorta al máximo", () => {
    expect(textoSeguro("uno\n\n  dos\t tres")).toBe("uno dos tres");
    expect(textoSeguro("x".repeat(LARGO_MAXIMO_REGISTRO + 50))).toHaveLength(LARGO_MAXIMO_REGISTRO);
    expect(textoSeguro("abcdef", [], 3)).toBe("abc");
  });

  it("límite: secreto vacío, mensaje vacío o máximo 0 no rompen", () => {
    expect(textoSeguro("hola", [""])).toBe("hola");
    expect(textoSeguro("", ["clave"])).toBe("");
    expect(textoSeguro("hola", [], 0)).toBe("");
    expect(textoSeguro("hola", [], -5)).toBe("");
  });
});

describe("describirErrorBd", () => {
  it("usa solo el código y el mensaje, nunca details ni hint", () => {
    const texto = describirErrorBd({
      code: "42P01",
      message: 'relation "usos_ia" does not exist',
      details: "Failing row contains (Ana, 600 000 000)",
      hint: "pista",
    });
    expect(texto).toBe('42P01 · relation "usos_ia" does not exist');
    expect(texto).not.toContain("Ana");
    expect(texto).not.toContain("pista");
  });

  it("acepta un Error lanzado (por ejemplo, de red)", () => {
    expect(describirErrorBd(new Error("fetch failed"))).toBe("fetch failed");
  });

  it("límite: valores sin forma conocida", () => {
    expect(describirErrorBd(null)).toBe("error desconocido");
    expect(describirErrorBd("texto")).toBe("error desconocido");
    expect(describirErrorBd({})).toBe("error sin código");
    expect(describirErrorBd({ code: 7, message: "  " })).toBe("error sin código");
    expect(describirErrorBd(new Error(""))).toBe("error sin mensaje");
    expect(describirErrorBd({ message: "m".repeat(500) })).toHaveLength(200);
  });
});

describe("registrarErrorIA y registrarAvisoIA", () => {
  it.each(["production", "test", "development"])(
    "en %s escriben con el prefijo [IA] (error → console.error, aviso → console.warn)",
    (entorno) => {
      vi.stubEnv("NODE_ENV", entorno);
      const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
      const aviso = vi.spyOn(console, "warn").mockImplementation(() => undefined);
      registrarErrorIA("fallo");
      registrarAvisoIA("aviso");
      expect(error).toHaveBeenCalledWith(`${PREFIJO_REGISTRO} fallo`);
      expect(aviso).toHaveBeenCalledWith(`${PREFIJO_REGISTRO} aviso`);
    },
  );

  it("límite: texto vacío sigue llevando el prefijo", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    registrarErrorIA("");
    expect(error).toHaveBeenCalledWith("[IA] ");
  });
});

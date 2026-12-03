import { describe, expect, it } from "vitest";
import {
  esObjeto,
  extraerJson,
  filtrarIdsExistentes,
  leerListaTextos,
  leerTexto,
  validarRespuesta,
} from "./respuestas";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const INVENTADO = "33333333-3333-4333-8333-333333333333";

describe("extraerJson", () => {
  it("interpreta JSON válido", () => expect(extraerJson('{"a": 1}')).toEqual({ a: 1 }));
  it("acepta JSON dentro de un bloque ```json", () =>
    expect(extraerJson('```json\n{"a": [1, 2]}\n```')).toEqual({ a: [1, 2] }));
  it("devuelve null con JSON roto", () => {
    expect(extraerJson('{"a": ')).toBeNull();
    expect(extraerJson("Claro, aquí tienes tu CV")).toBeNull();
  });
  it("límite: texto vacío o solo espacios", () => {
    expect(extraerJson("")).toBeNull();
    expect(extraerJson("   ")).toBeNull();
  });
});

describe("esObjeto", () => {
  it("acepta objetos", () => expect(esObjeto({ a: 1 })).toBe(true));
  it("rechaza arrays, textos y números", () => {
    expect(esObjeto([1])).toBe(false);
    expect(esObjeto("a")).toBe(false);
    expect(esObjeto(3)).toBe(false);
  });
  it("límite: null y objeto vacío", () => {
    expect(esObjeto(null)).toBe(false);
    expect(esObjeto({})).toBe(true);
  });
});

describe("leerTexto", () => {
  it("recorta espacios", () => expect(leerTexto("  hola  ", 10)).toBe("hola"));
  it("lo que no es texto o está vacío es null", () => {
    expect(leerTexto(5, 10)).toBeNull();
    expect(leerTexto("   ", 10)).toBeNull();
    expect(leerTexto(undefined, 10)).toBeNull();
  });
  it("límite: corta en el máximo sin romper caracteres", () => {
    expect(leerTexto("abcde", 5)).toBe("abcde");
    expect(leerTexto("abcdef", 5)).toBe("abcde");
    expect(leerTexto("ñ😀ab", 2)).toBe("ñ😀");
  });
});

describe("leerListaTextos", () => {
  it("lee una lista de textos", () => expect(leerListaTextos(["React", " SQL "], 5, 40)).toEqual(["React", "SQL"]));
  it("ignora lo que no es lista, no es texto, vacíos y repetidos", () => {
    expect(leerListaTextos("React", 5, 40)).toEqual([]);
    expect(leerListaTextos(["React", 3, "", "react", null], 5, 40)).toEqual(["React"]);
  });
  it("límite: se queda con los primeros `maximo`", () =>
    expect(leerListaTextos(["a", "b", "c"], 2, 40)).toEqual(["a", "b"]));
});

describe("filtrarIdsExistentes", () => {
  it("se queda con los ids que existen, en el orden propuesto", () =>
    expect(filtrarIdsExistentes([B, A], [A, B])).toEqual([B, A]));
  it("descarta ids inventados por la IA y lo que no es texto", () =>
    expect(filtrarIdsExistentes([A, INVENTADO, 7, null, "no-es-id"], [A, B])).toEqual([A]));
  it("límite: repetidos, espacios, lista vacía y algo que no es lista", () => {
    expect(filtrarIdsExistentes([A, ` ${A} `, A], [A])).toEqual([A]);
    expect(filtrarIdsExistentes([], [A])).toEqual([]);
    expect(filtrarIdsExistentes([A], [])).toEqual([]);
    expect(filtrarIdsExistentes({ id: A }, [A])).toEqual([]);
  });
});

describe("validarRespuesta", () => {
  const validar = (json: unknown) =>
    esObjeto(json) && typeof json.resumen === "string" ? { resumen: json.resumen } : null;

  it("devuelve los datos si la forma es correcta", () =>
    expect(validarRespuesta('{"resumen": "Hola"}', validar)).toEqual({ resumen: "Hola" }));
  it("null si el JSON está roto", () => expect(validarRespuesta('{"resumen": "Ho', validar)).toBeNull());
  it("límite: JSON válido con la forma incorrecta", () => {
    expect(validarRespuesta('{"otra": 1}', validar)).toBeNull();
    expect(validarRespuesta("[]", validar)).toBeNull();
    expect(validarRespuesta("null", validar)).toBeNull();
  });
});

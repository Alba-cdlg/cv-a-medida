import { describe, expect, it } from "vitest";
import { agruparElementos, compararElementos, formatearMes, formatearPeriodo } from "./elementos";
import type { TipoElemento } from "./validation";

type Prueba = {
  titulo: string;
  tipo: TipoElemento;
  fecha_inicio: string | null;
  fecha_fin: string | null;
  creado_en: string;
};

const el = (
  titulo: string,
  tipo: TipoElemento,
  fecha_inicio: string | null,
  fecha_fin: string | null,
  creado_en = "2025-01-01T00:00:00Z",
): Prueba => ({ titulo, tipo, fecha_inicio, fecha_fin, creado_en });

describe("compararElementos", () => {
  it("pone primero lo que sigue en curso y después lo más reciente", () => {
    const lista = [
      el("antiguo", "curso", "2018-01-01", "2019-01-01"),
      el("reciente", "curso", "2022-01-01", "2023-06-01"),
      el("actual", "curso", "2020-01-01", null),
    ].sort(compararElementos);
    expect(lista.map((e) => e.titulo)).toEqual(["actual", "reciente", "antiguo"]);
  });

  it("deja al final los elementos sin fechas", () => {
    const lista = [el("sin fechas", "aptitud", null, null), el("con fecha", "aptitud", "2010-01-01", "2010-02-01")].sort(
      compararElementos,
    );
    expect(lista.map((e) => e.titulo)).toEqual(["con fecha", "sin fechas"]);
  });

  it("con la misma fecha de fin, desempata por inicio y luego por creación", () => {
    const lista = [
      el("empezó antes", "curso", "2020-01-01", "2023-01-01"),
      el("empezó después", "curso", "2022-01-01", "2023-01-01"),
      el("viejo sin fechas", "curso", null, null, "2024-01-01T00:00:00Z"),
      el("nuevo sin fechas", "curso", null, null, "2025-06-01T00:00:00Z"),
    ].sort(compararElementos);
    expect(lista.map((e) => e.titulo)).toEqual([
      "empezó después",
      "empezó antes",
      "nuevo sin fechas",
      "viejo sin fechas",
    ]);
  });
});

describe("agruparElementos", () => {
  it("agrupa por tipo en orden fijo y ordena dentro de cada grupo", () => {
    const grupos = agruparElementos([
      el("Python básico", "curso", "2021-01-01", "2021-02-01"),
      el("Programadora", "experiencia", "2022-01-01", null),
      el("IA aplicada", "curso", "2024-01-01", "2024-03-01"),
    ]);
    expect(grupos.map((g) => [g.tipo, g.nombre, g.elementos.map((e) => e.titulo)])).toEqual([
      ["experiencia", "Experiencia", ["Programadora"]],
      ["curso", "Cursos", ["IA aplicada", "Python básico"]],
    ]);
  });

  it("sin elementos no devuelve ningún grupo", () => expect(agruparElementos([])).toEqual([]));

  it("no modifica la lista original", () => {
    const lista = [el("b", "curso", "2020-01-01", "2020-02-01"), el("a", "curso", "2024-01-01", null)];
    agruparElementos(lista);
    expect(lista.map((e) => e.titulo)).toEqual(["b", "a"]);
  });
});

describe("formatearMes", () => {
  it("escribe el mes abreviado y el año", () => expect(formatearMes("2023-09-01")).toBe("sept. 2023"));
  it("devuelve vacío si la fecha no es válida", () => {
    expect(formatearMes("ayer")).toBe("");
    expect(formatearMes("2023-13-01")).toBe("");
  });
  it("cubre los meses extremos", () => {
    expect(formatearMes("2023-01-01")).toBe("ene. 2023");
    expect(formatearMes("2023-12-01")).toBe("dic. 2023");
  });
});

describe("formatearPeriodo", () => {
  it("sin fin es actualidad", () =>
    expect(formatearPeriodo("2023-09-01", null)).toBe("sept. 2023 – actualidad"));
  it("con inicio y fin muestra el rango", () =>
    expect(formatearPeriodo("2020-01-01", "2022-06-01")).toBe("ene. 2020 – jun. 2022"));
  it("si empieza y acaba el mismo mes, muestra solo ese mes", () =>
    expect(formatearPeriodo("2021-05-01", "2021-05-01")).toBe("mayo 2021"));
  it("sin fechas devuelve vacío", () => expect(formatearPeriodo(null, null)).toBe(""));
});

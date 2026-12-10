import { describe, expect, it } from "vitest";
import { estadoContador } from "./panel";

describe("estadoContador", () => {
  it("muestra el número y la etiqueta en plural", () => {
    expect(estadoContador("elementos", { count: 12, error: null })).toEqual({
      tipo: "numero",
      numero: 12,
      etiqueta: "elementos guardados",
    });
    expect(estadoContador("versiones", { count: 3, error: null })).toEqual({
      tipo: "numero",
      numero: 3,
      etiqueta: "versiones del CV",
    });
    expect(estadoContador("candidaturas", { count: 2, error: null })).toEqual({
      tipo: "numero",
      numero: 2,
      etiqueta: "candidaturas registradas",
    });
  });

  it("usa el singular con 1", () => {
    expect(estadoContador("elementos", { count: 1, error: null })).toMatchObject({
      tipo: "numero",
      numero: 1,
      etiqueta: "elemento guardado",
    });
    expect(estadoContador("versiones", { count: 1, error: null })).toMatchObject({
      etiqueta: "versión del CV",
    });
    expect(estadoContador("candidaturas", { count: 1, error: null })).toMatchObject({
      etiqueta: "candidatura registrada",
    });
  });

  it("con 0 explica el primer paso", () => {
    const elementos = estadoContador("elementos", { count: 0, error: null });
    expect(elementos).toMatchObject({ tipo: "vacio", numero: 0 });
    expect(elementos.tipo === "vacio" && elementos.frase).toContain("añadir tu experiencia");

    const versiones = estadoContador("versiones", { count: 0, error: null });
    expect(versiones.tipo === "vacio" && versiones.frase).toContain("crea la primera");

    const candidaturas = estadoContador("candidaturas", { count: 0, error: null });
    expect(candidaturas.tipo === "vacio" && candidaturas.frase).toContain("apunta la primera");
  });

  it("si Supabase devuelve un error, avisa sin número ni datos técnicos", () => {
    const estado = estadoContador("versiones", {
      count: 5,
      error: { message: "permission denied for table versiones", code: "42501" },
    });
    expect(estado.tipo).toBe("error");
    expect(estado).not.toHaveProperty("numero");
    expect(estado.tipo === "error" && estado.aviso).not.toMatch(/permission|42501/);
    expect(estado.tipo === "error" && estado.aviso).toContain("versiones");
  });

  it("casos límite: conteo ausente, negativo, decimal o no finito → aviso", () => {
    for (const count of [null, -1, 2.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(estadoContador("candidaturas", { count, error: null }).tipo).toBe("error");
    }
  });
});

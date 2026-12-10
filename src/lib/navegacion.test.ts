import { describe, expect, it } from "vitest";
import { SECCIONES, rutaPerteneceA, seccionActiva } from "./navegacion";

describe("rutaPerteneceA", () => {
  it("acepta la propia sección y sus subpáginas", () => {
    expect(rutaPerteneceA("/versiones", "/versiones")).toBe(true);
    expect(rutaPerteneceA("/versiones/", "/versiones")).toBe(true);
    expect(rutaPerteneceA("/versiones/abc/borrar", "/versiones")).toBe(true);
  });

  it("rechaza prefijos falsos y rutas de otras secciones", () => {
    expect(rutaPerteneceA("/versionesx", "/versiones")).toBe(false);
    expect(rutaPerteneceA("/panel", "/versiones")).toBe(false);
    expect(rutaPerteneceA("/version", "/versiones")).toBe(false);
  });

  it("casos límite: rutas vacías, relativas, raíz y base con barra final", () => {
    expect(rutaPerteneceA("", "/versiones")).toBe(false);
    expect(rutaPerteneceA("versiones", "/versiones")).toBe(false);
    expect(rutaPerteneceA("/versiones", "")).toBe(false);
    expect(rutaPerteneceA("/cualquier", "/")).toBe(false);
    expect(rutaPerteneceA("/versiones/1", "/versiones/")).toBe(true);
  });
});

describe("seccionActiva", () => {
  it("marca la sección en su página principal", () => {
    expect(seccionActiva("/panel")).toBe("/panel");
    expect(seccionActiva("/informacion")).toBe("/informacion");
    expect(seccionActiva("/versiones")).toBe("/versiones");
    expect(seccionActiva("/candidaturas")).toBe("/candidaturas");
  });

  it("marca la sección en sus subpáginas", () => {
    expect(seccionActiva("/versiones/nueva-con-ia")).toBe("/versiones");
    expect(seccionActiva("/versiones/0a1b2c3d-0000-4000-8000-000000000000")).toBe("/versiones");
    expect(seccionActiva("/versiones/0a1b2c3d-0000-4000-8000-000000000000/borrar")).toBe(
      "/versiones",
    );
    expect(seccionActiva("/informacion/elementos/abc")).toBe("/informacion");
  });

  it("no marca nada en rutas sin pestaña ni con prefijos falsos", () => {
    expect(seccionActiva("/")).toBeNull();
    expect(seccionActiva("/login")).toBeNull();
    expect(seccionActiva("/versionesx")).toBeNull();
    expect(seccionActiva("/panelito")).toBeNull();
    expect(seccionActiva("/candidaturasx")).toBeNull();
  });

  it("casos límite: ruta nula, vacía o sin secciones", () => {
    expect(seccionActiva(null)).toBeNull();
    expect(seccionActiva(undefined)).toBeNull();
    expect(seccionActiva("")).toBeNull();
    expect(seccionActiva("/versiones", [])).toBeNull();
  });

  it("una sección nueva funciona solo con añadirla a la lista", () => {
    const conAjustes = [...SECCIONES, { href: "/ajustes", nombre: "Ajustes" }];
    expect(seccionActiva("/ajustes/cuenta", conAjustes)).toBe("/ajustes");
    expect(seccionActiva("/candidaturas/abc", conAjustes)).toBe("/candidaturas");
  });

  it("con secciones anidadas gana la más específica", () => {
    const anidadas = [
      { href: "/informacion", nombre: "Mi información" },
      { href: "/informacion/elementos", nombre: "Elementos" },
    ];
    expect(seccionActiva("/informacion/elementos/1", anidadas)).toBe("/informacion/elementos");
    expect(seccionActiva("/informacion", anidadas)).toBe("/informacion");
  });

  it("las secciones tienen href y nombre únicos", () => {
    expect(new Set(SECCIONES.map((s) => s.href)).size).toBe(SECCIONES.length);
    expect(new Set(SECCIONES.map((s) => s.nombre)).size).toBe(SECCIONES.length);
  });
});

import { describe, expect, it } from "vitest";
import { contactoDelCv, elegirResumen, elegirTitular, seccionesDelCv, textoEnlace } from "./cv";
import type { TipoElemento } from "./validation";

describe("elegirResumen", () => {
  it("usa el resumen propio de la versión si tiene texto", () =>
    expect(elegirResumen("Resumen de la versión", "Resumen del perfil")).toBe(
      "Resumen de la versión",
    ));
  it("sin resumen propio (null) usa el del perfil", () =>
    expect(elegirResumen(null, "Resumen del perfil")).toBe("Resumen del perfil"));
  it("un resumen propio solo con espacios cuenta como vacío", () =>
    expect(elegirResumen("  \n ", "Resumen del perfil")).toBe("Resumen del perfil"));
  it("sin ningún resumen devuelve null", () => {
    expect(elegirResumen(null, null)).toBeNull();
    expect(elegirResumen("", " ")).toBeNull();
  });
});

describe("elegirTitular (C2.6a)", () => {
  it("usa el titular propio de la versión si tiene texto", () =>
    expect(elegirTitular("Formadora de desarrollo web", "Desarrolladora web")).toBe(
      "Formadora de desarrollo web",
    ));
  it("sin titular propio (null) usa el del perfil", () =>
    expect(elegirTitular(null, "Desarrolladora web")).toBe("Desarrolladora web"));
  it("límite: un titular propio solo con espacios cuenta como vacío", () =>
    expect(elegirTitular(" \n ", "Desarrolladora web")).toBe("Desarrolladora web"));
  it("sin ningún titular devuelve null", () => {
    expect(elegirTitular(null, null)).toBeNull();
    expect(elegirTitular("", "  ")).toBeNull();
  });
});

const ID = {
  a: "11111111-1111-4111-8111-111111111111",
  b: "22222222-2222-4222-8222-222222222222",
  c: "33333333-3333-4333-8333-333333333333",
  d: "44444444-4444-4444-8444-444444444444",
  borrado: "55555555-5555-4555-8555-555555555555",
};

const elementos: { id: string; tipo: TipoElemento; titulo: string }[] = [
  { id: ID.a, tipo: "aptitud", titulo: "TypeScript" },
  { id: ID.b, tipo: "experiencia", titulo: "Desarrolladora web" },
  { id: ID.c, tipo: "experiencia", titulo: "Becaria" },
  { id: ID.d, tipo: "formacion", titulo: "Grado en Informática" },
];

describe("seccionesDelCv", () => {
  it("agrupa por tipo y conserva el orden guardado dentro de cada tipo", () =>
    expect(seccionesDelCv([ID.c, ID.b, ID.d, ID.a], elementos)).toEqual([
      { tipo: "experiencia", nombre: "Experiencia", elementos: [elementos[2], elementos[1]] },
      { tipo: "formacion", nombre: "Formación", elementos: [elementos[3]] },
      { tipo: "aptitud", nombre: "Aptitudes", elementos: [elementos[0]] },
    ]));
  it("solo incluye los elementos de la versión", () =>
    expect(seccionesDelCv([ID.d], elementos)).toEqual([
      { tipo: "formacion", nombre: "Formación", elementos: [elementos[3]] },
    ]));
  it("ignora ids que ya no existen y los repetidos", () =>
    expect(seccionesDelCv([ID.borrado, ID.a, ID.a.toUpperCase()], elementos)).toEqual([
      { tipo: "aptitud", nombre: "Aptitudes", elementos: [elementos[0]] },
    ]));
  it("sin ids devuelve una lista vacía", () => expect(seccionesDelCv([], elementos)).toEqual([]));
});

describe("textoEnlace", () => {
  it("quita protocolo, www y la barra final", () =>
    expect(textoEnlace("https://www.linkedin.com/in/ana/")).toBe("linkedin.com/in/ana"));
  it("deja igual un texto sin protocolo", () =>
    expect(textoEnlace("github.com/ana")).toBe("github.com/ana"));
  it("con una cadena vacía devuelve una cadena vacía", () => expect(textoEnlace("")).toBe(""));
});

const sinContacto = {
  correo_contacto: null,
  telefono: null,
  ubicacion: null,
  linkedin: null,
  github: null,
  portfolio: null,
};

describe("contactoDelCv", () => {
  it("devuelve los datos rellenos en orden fijo y con sus enlaces", () =>
    expect(
      contactoDelCv({
        correo_contacto: "ana@ejemplo.es",
        telefono: "+34 600 00 00 00",
        ubicacion: "Valencia",
        linkedin: "https://www.linkedin.com/in/ana/",
        github: "https://github.com/ana",
        portfolio: "https://ana.ejemplo.es",
      }),
    ).toEqual([
      { tipo: "Correo", texto: "ana@ejemplo.es", href: "mailto:ana@ejemplo.es" },
      { tipo: "Teléfono", texto: "+34 600 00 00 00", href: "tel:+34600000000" },
      { tipo: "Ubicación", texto: "Valencia", href: null },
      { tipo: "LinkedIn", texto: "linkedin.com/in/ana", href: "https://www.linkedin.com/in/ana/" },
      { tipo: "GitHub", texto: "github.com/ana", href: "https://github.com/ana" },
      { tipo: "Portfolio", texto: "ana.ejemplo.es", href: "https://ana.ejemplo.es" },
    ]));
  it("salta los datos vacíos o solo con espacios", () =>
    expect(contactoDelCv({ ...sinContacto, ubicacion: "  ", github: "https://github.com/ana" })).toEqual([
      { tipo: "GitHub", texto: "github.com/ana", href: "https://github.com/ana" },
    ]));
  it("sin ningún dato devuelve una lista vacía", () => expect(contactoDelCv(sinContacto)).toEqual([]));
});

import { describe, expect, it } from "vitest";
import {
  NOMBRES_ESTADO,
  contarCandidaturas,
  contarPorEstado,
  filtrarPorEstado,
  formatearDia,
  hoyEnEspana,
  lineaCandidaturasVersion,
  nombreVersion,
  valoresFormularioCandidatura,
} from "./candidaturas";
import { ESTADOS_CANDIDATURA, type EstadoCandidatura } from "./validation";

const c = (id: string, estado: EstadoCandidatura) => ({ id, estado });

describe("NOMBRES_ESTADO", () => {
  it("tiene un nombre para cada estado", () =>
    expect(Object.keys(NOMBRES_ESTADO).sort()).toEqual([...ESTADOS_CANDIDATURA].sort()));
});

describe("contarPorEstado", () => {
  it("cuenta las candidaturas de cada estado", () =>
    expect(
      contarPorEstado([c("1", "enviada"), c("2", "enviada"), c("3", "oferta"), c("4", "pendiente")]),
    ).toEqual({ pendiente: 1, enviada: 2, entrevista: 0, oferta: 1, descartada: 0 }));

  it("sin candidaturas, todos los estados a 0", () =>
    expect(contarPorEstado([])).toEqual({
      pendiente: 0,
      enviada: 0,
      entrevista: 0,
      oferta: 0,
      descartada: 0,
    }));

  it("ignora un estado desconocido", () => {
    const rara = { estado: "otro" as EstadoCandidatura };
    expect(contarPorEstado([rara, c("1", "descartada")])).toEqual({
      pendiente: 0,
      enviada: 0,
      entrevista: 0,
      oferta: 0,
      descartada: 1,
    });
  });
});

describe("filtrarPorEstado", () => {
  const lista = [c("1", "enviada"), c("2", "entrevista"), c("3", "enviada")];
  it("deja solo las del estado elegido, en el mismo orden", () =>
    expect(filtrarPorEstado(lista, "enviada").map((x) => x.id)).toEqual(["1", "3"]));
  it("sin filtro devuelve todas", () => expect(filtrarPorEstado(lista, null)).toEqual(lista));
  it("un estado sin candidaturas da una lista vacía", () =>
    expect(filtrarPorEstado(lista, "oferta")).toEqual([]));
});

describe("contarCandidaturas", () => {
  it("usa el plural", () => expect(contarCandidaturas(3)).toBe("3 candidaturas"));
  it("usa el singular con una", () => expect(contarCandidaturas(1)).toBe("1 candidatura"));
  it("con cero, plural", () => expect(contarCandidaturas(0)).toBe("0 candidaturas"));
});

describe("formatearDia", () => {
  it("pasa a DD/MM/AAAA", () => expect(formatearDia("2026-03-15")).toBe("15/03/2026"));
  it("devuelve vacío si el formato no es el esperado", () =>
    expect(formatearDia("15/03/2026")).toBe(""));
  it("acepta una fecha con hora detrás", () =>
    expect(formatearDia("2026-12-31T23:00:00Z")).toBe("31/12/2026"));
});

describe("hoyEnEspana", () => {
  it("da el día en formato AAAA-MM-DD", () =>
    expect(hoyEnEspana(new Date("2026-06-10T10:00:00Z"))).toBe("2026-06-10"));
  it("a las 23:30 UTC ya es el día siguiente en España", () =>
    expect(hoyEnEspana(new Date("2026-06-10T23:30:00Z"))).toBe("2026-06-11"));
  it("cambio de año en invierno (UTC+1)", () =>
    expect(hoyEnEspana(new Date("2026-12-31T23:00:00Z"))).toBe("2027-01-01"));
});

describe("valoresFormularioCandidatura", () => {
  it("copia los campos rellenos", () =>
    expect(
      valoresFormularioCandidatura({
        empresa: "Acme",
        puesto: "Formadora",
        enlace: "https://acme.es/oferta",
        fecha: "2026-03-15",
        estado: "enviada",
        version_id: "3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b",
        notas: "Contacto: Laura",
      }),
    ).toEqual({
      empresa: "Acme",
      puesto: "Formadora",
      enlace: "https://acme.es/oferta",
      fecha: "2026-03-15",
      estado: "enviada",
      version_id: "3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b",
      notas: "Contacto: Laura",
    }));

  it("los opcionales nulos quedan vacíos", () => {
    const v = valoresFormularioCandidatura({
      empresa: "Acme",
      puesto: "Formadora",
      enlace: null,
      fecha: "2026-03-15",
      estado: "pendiente",
      version_id: null,
      notas: null,
    });
    expect([v.enlace, v.version_id, v.notas]).toEqual(["", "", ""]);
  });
});

describe("nombreVersion", () => {
  const versiones = [
    { id: "a", nombre: "CV Web" },
    { id: "b", nombre: "CV Formación" },
  ];
  it("encuentra el nombre de la versión vinculada", () =>
    expect(nombreVersion("b", versiones)).toBe("CV Formación"));
  it("sin versión vinculada devuelve null", () => expect(nombreVersion(null, versiones)).toBeNull());
  it("si la versión ya no está en la lista devuelve null", () =>
    expect(nombreVersion("z", versiones)).toBeNull());
});

describe("lineaCandidaturasVersion", () => {
  it("lista las candidaturas con empresa, puesto, estado y enlace", () =>
    expect(
      lineaCandidaturasVersion([
        { id: "a1", empresa: "Acme", puesto: "Frontend", estado: "enviada" },
        { id: "b2", empresa: "Beta", puesto: "Full stack", estado: "entrevista" },
      ]),
    ).toEqual({
      tipo: "lista",
      texto: "Usada en 2 candidaturas:",
      enlaces: [
        { href: "/candidaturas/a1", texto: "Acme · Frontend", estado: "Enviada" },
        { href: "/candidaturas/b2", texto: "Beta · Full stack", estado: "Entrevista" },
      ],
    }));

  it("con una sola candidatura usa el singular", () => {
    const linea = lineaCandidaturasVersion([
      { id: "a1", empresa: "Acme", puesto: "Frontend", estado: "pendiente" },
    ]);
    expect(linea.texto).toBe("Usada en 1 candidatura:");
  });

  it("sin candidaturas devuelve el texto de estado vacío", () =>
    expect(lineaCandidaturasVersion([])).toEqual({
      tipo: "vacia",
      texto: "Aún no has usado esta versión en ninguna candidatura.",
    }));

  it("si no se han podido cargar devuelve un aviso, no el estado vacío", () => {
    const linea = lineaCandidaturasVersion(null);
    expect(linea.tipo).toBe("error");
    expect(linea.texto).toMatch(/No hemos podido cargar/);
  });

  it("con un estado desconocido no rompe y deja el estado vacío", () => {
    const linea = lineaCandidaturasVersion([
      { id: "x", empresa: "Acme", puesto: "Dev", estado: "otro" as EstadoCandidatura },
    ]);
    expect(linea.tipo === "lista" && linea.enlaces[0].estado).toBe("");
  });
});

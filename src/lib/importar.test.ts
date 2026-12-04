import { describe, expect, it } from "vitest";
import type { PropuestaImportacion } from "@/lib/ia/respuestas";
import {
  NOMBRES_CAMPO_PERFIL,
  NOTA_PARECIDO,
  elementoRevision,
  esParecido,
  leerSeleccionImportacion,
  mensajeImportacionGuardada,
  nombreCampoPerfil,
  prepararRevision,
  revisionPerfil,
  type PerfilActual,
} from "./importar";
import type { DatosElemento } from "./validation";

const experiencia: DatosElemento = {
  tipo: "experiencia",
  titulo: "Desarrolladora web",
  entidad: "Acme",
  fecha_inicio: "2021-09-01",
  fecha_fin: null,
  descripcion: "Webs con React.",
  enlace: null,
  etiquetas: ["React", "Web"],
};

const aptitud: DatosElemento = {
  tipo: "aptitud",
  titulo: "Inglés B2",
  entidad: null,
  fecha_inicio: null,
  fecha_fin: null,
  descripcion: null,
  enlace: null,
  etiquetas: [],
};

const sinPerfil: PropuestaImportacion["perfil"] = {
  nombre: null,
  titular: null,
  resumen: null,
  linkedin: null,
  github: null,
  portfolio: null,
};

describe("esParecido", () => {
  it("coincide con el mismo tipo, título y entidad sin mayúsculas ni espacios", () => {
    expect(
      esParecido(experiencia, [{ tipo: "experiencia", titulo: " desarrolladora  WEB", entidad: "ACME " }]),
    ).toBe(true);
    expect(esParecido(aptitud, [{ tipo: "aptitud", titulo: "inglés b2", entidad: "" }])).toBe(true);
  });

  it("no coincide si cambia el tipo, el título o la entidad", () => {
    expect(esParecido(experiencia, [{ tipo: "proyecto", titulo: "Desarrolladora web", entidad: "Acme" }])).toBe(false);
    expect(esParecido(experiencia, [{ tipo: "experiencia", titulo: "Diseñadora", entidad: "Acme" }])).toBe(false);
    expect(esParecido(experiencia, [{ tipo: "experiencia", titulo: "Desarrolladora web", entidad: null }])).toBe(false);
  });

  it("sin elementos guardados nunca es parecido (caso límite)", () => {
    expect(esParecido(experiencia, [])).toBe(false);
  });
});

describe("revisionPerfil", () => {
  const actual: PerfilActual = {
    nombre: "Ana",
    titular: null,
    resumen: "  ",
    linkedin: null,
    github: "https://github.com/ana",
    portfolio: null,
  };

  it("marca los campos vacíos y desmarca los que ya tienen valor, con el actual al lado", () => {
    const r = revisionPerfil(
      { ...sinPerfil, nombre: "Ana Prueba", titular: "Desarrolladora", resumen: "Hola", github: "https://github.com/ana2" },
      actual,
    );
    expect(r).toEqual([
      { campo: "nombre", nombre: "Nombre", propuesto: "Ana Prueba", actual: "Ana", marcado: false },
      { campo: "titular", nombre: "Titular", propuesto: "Desarrolladora", actual: null, marcado: true },
      { campo: "resumen", nombre: "Resumen", propuesto: "Hola", actual: null, marcado: true },
      {
        campo: "github",
        nombre: NOMBRES_CAMPO_PERFIL.github,
        propuesto: "https://github.com/ana2",
        actual: "https://github.com/ana",
        marcado: false,
      },
    ]);
  });

  it("sin perfil guardado, todo lo propuesto sale marcado", () => {
    const r = revisionPerfil({ ...sinPerfil, nombre: "Ana" }, null);
    expect(r).toEqual([{ campo: "nombre", nombre: "Nombre", propuesto: "Ana", actual: null, marcado: true }]);
  });

  it("sin nada propuesto no hay campos (caso límite)", () => {
    expect(revisionPerfil(sinPerfil, actual)).toEqual([]);
  });
});

describe("elementoRevision", () => {
  it("prepara el elemento marcado, con sus datos y su valor para el formulario", () => {
    const r = elementoRevision(experiencia, []);
    expect(r).toEqual({
      valor: JSON.stringify({
        tipo: "experiencia",
        titulo: "Desarrolladora web",
        entidad: "Acme",
        fecha_inicio: "2021-09",
        fecha_fin: "",
        descripcion: "Webs con React.",
        enlace: "",
        etiquetas: "React, Web",
      }),
      titulo: "Desarrolladora web",
      meta: "Acme · sept. 2021 – actualidad",
      descripcion: "Webs con React.",
      etiquetas: ["React", "Web"],
      parecido: false,
      marcado: true,
    });
  });

  it("si ya hay uno parecido sale desmarcado", () => {
    const r = elementoRevision(experiencia, [{ tipo: "experiencia", titulo: "desarrolladora web", entidad: "acme" }]);
    expect(r.parecido).toBe(true);
    expect(r.marcado).toBe(false);
    expect(NOTA_PARECIDO).toBe("Ya tienes uno parecido");
  });

  it("sin entidad ni fechas deja la meta vacía (caso límite)", () => {
    expect(elementoRevision(aptitud, []).meta).toBe("");
  });
});

describe("prepararRevision", () => {
  it("agrupa por tipo en el orden de la app y respeta el orden de la IA dentro", () => {
    const otra = { ...experiencia, titulo: "Prácticas", entidad: "Beta" };
    const r = prepararRevision(
      { perfil: { ...sinPerfil, nombre: "Ana" }, elementos: [aptitud, experiencia, otra] },
      [{ tipo: "experiencia", titulo: "Prácticas", entidad: "beta" }],
      null,
    );
    expect(r.perfil.map((c) => c.campo)).toEqual(["nombre"]);
    expect(r.grupos.map((g) => [g.nombre, g.elementos.map((e) => [e.titulo, e.marcado])])).toEqual([
      ["Experiencia", [["Desarrolladora web", true], ["Prácticas", false]]],
      ["Aptitudes", [["Inglés B2", true]]],
    ]);
  });

  it("una propuesta vacía no tiene grupos ni campos (caso límite)", () => {
    expect(prepararRevision({ perfil: sinPerfil, elementos: [] }, [], null)).toEqual({ perfil: [], grupos: [] });
  });
});

describe("nombreCampoPerfil", () => {
  it("da el nombre del campo del formulario", () => {
    expect(nombreCampoPerfil("linkedin")).toBe("perfil_linkedin");
    expect(nombreCampoPerfil("nombre")).toBe("perfil_nombre");
  });
  it("da un nombre distinto a cada campo y nunca uno de contacto (caso límite)", () => {
    const nombres = Object.keys(NOMBRES_CAMPO_PERFIL).map((c) =>
      nombreCampoPerfil(c as keyof typeof NOMBRES_CAMPO_PERFIL),
    );
    expect(new Set(nombres).size).toBe(6);
    expect(nombres).not.toContain("perfil_telefono");
  });
});

describe("leerSeleccionImportacion", () => {
  it("lee los elementos y solo los campos del perfil que llegan", () => {
    const fd = new FormData();
    fd.append("elemento", "a");
    fd.append("elemento", "b");
    fd.set("perfil_titular", "Desarrolladora");
    fd.set("perfil_linkedin", "");
    fd.set("user_id", "otra-persona");
    expect(leerSeleccionImportacion(fd)).toEqual({
      elementos: ["a", "b"],
      perfil: { titular: "Desarrolladora", linkedin: "" },
    });
  });

  it("sin nada marcado devuelve listas vacías (caso límite)", () => {
    expect(leerSeleccionImportacion(new FormData())).toEqual({ elementos: [], perfil: {} });
  });

  it("ignora campos que no son del perfil importable", () => {
    const fd = new FormData();
    fd.set("perfil_telefono", "600000000");
    fd.set("perfil_correo_contacto", "ana@ejemplo.com");
    expect(leerSeleccionImportacion(fd)).toEqual({ elementos: [], perfil: {} });
  });
});

describe("mensajeImportacionGuardada", () => {
  it("dice cuántos elementos se han guardado", () => {
    expect(mensajeImportacionGuardada(3, false)).toBe("Se han guardado 3 elementos en tu trayectoria.");
    expect(mensajeImportacionGuardada(2, true)).toBe(
      "Se han guardado 2 elementos en tu trayectoria y los datos marcados de tu perfil.",
    );
  });
  it("usa el singular con uno (caso límite)", () => {
    expect(mensajeImportacionGuardada(1, false)).toBe("Se ha guardado 1 elemento en tu trayectoria.");
  });
  it("sin elementos habla solo del perfil o de que no se ha guardado nada", () => {
    expect(mensajeImportacionGuardada(0, true)).toBe("Se han guardado los datos marcados de tu perfil.");
    expect(mensajeImportacionGuardada(0, false)).toBe("No se ha guardado nada.");
  });
});

import { describe, expect, it } from "vitest";
import type { TipoElemento } from "./validation";
import {
  NOMBRES_PLANTILLA,
  SIN_AJUSTES,
  alternarElemento,
  calcularSeleccion,
  claveEditorVersion,
  contarElementos,
  gruposParaElegir,
  motivoDeElemento,
  moverDentroDelTipo,
  ordenarIncluidos,
  ordenarSegun,
  preseleccionarElementos,
  propuestaParaFormulario,
  valoresInicialesVersion,
} from "./versiones";

const ID = {
  web: "11111111-1111-4111-8111-111111111111",
  webYIa: "22222222-2222-4222-8222-222222222222",
  ia: "33333333-3333-4333-8333-333333333333",
  sin: "44444444-4444-4444-8444-444444444444",
  ajeno: "55555555-5555-4555-8555-555555555555",
};

const trayectoria = [
  { id: ID.web, etiquetas: ["Web", "React"] },
  { id: ID.webYIa, etiquetas: ["web", "IA"] },
  { id: ID.ia, etiquetas: ["IA"] },
  { id: ID.sin, etiquetas: [] },
];

describe("NOMBRES_PLANTILLA", () => {
  it("tiene un nombre para cada plantilla", () =>
    expect(Object.keys(NOMBRES_PLANTILLA)).toEqual(["clasica", "moderna", "ats"]));
});

describe("preseleccionarElementos", () => {
  it("elige los elementos que tienen la etiqueta, sin distinguir mayúsculas", () =>
    expect(preseleccionarElementos(trayectoria, ["Web"])).toEqual([ID.web, ID.webYIa]));
  it("con varias etiquetas basta con tener una de ellas", () =>
    expect(preseleccionarElementos(trayectoria, ["React", "IA"])).toEqual([
      ID.web,
      ID.webYIa,
      ID.ia,
    ]));
  it("sin etiquetas elegidas no preselecciona nada", () =>
    expect(preseleccionarElementos(trayectoria, [])).toEqual([]));
  it("una etiqueta que no tiene nadie no preselecciona nada", () =>
    expect(preseleccionarElementos(trayectoria, ["Cocina"])).toEqual([]));
  it("sin elementos devuelve una lista vacía", () =>
    expect(preseleccionarElementos([], ["Web"])).toEqual([]));
});

describe("calcularSeleccion", () => {
  it("sin ajustes coincide con la preselección (criterio: «Frontend junior» con «Web»)", () =>
    expect(calcularSeleccion(trayectoria, ["Web"], SIN_AJUSTES)).toEqual([ID.web, ID.webYIa]));
  it("añade los marcados a mano y quita los desmarcados", () =>
    expect(
      calcularSeleccion(trayectoria, ["Web"], { marcados: [ID.sin], desmarcados: [ID.webYIa] }),
    ).toEqual([ID.web, ID.sin]));
  it("ignora ids marcados que no están en la trayectoria", () =>
    expect(calcularSeleccion(trayectoria, [], { marcados: [ID.ajeno], desmarcados: [] })).toEqual(
      [],
    ));
  it("sin etiquetas ni ajustes no incluye nada", () =>
    expect(calcularSeleccion(trayectoria, [], SIN_AJUSTES)).toEqual([]));
  it("conserva los ajustes al cambiar de etiquetas", () => {
    const ajustes = { marcados: [ID.sin], desmarcados: [ID.web] };
    expect(calcularSeleccion(trayectoria, ["Web", "IA"], ajustes)).toEqual([
      ID.webYIa,
      ID.ia,
      ID.sin,
    ]);
  });
});

describe("alternarElemento", () => {
  it("marcar lo apunta en marcados y lo quita de desmarcados", () =>
    expect(alternarElemento({ marcados: [], desmarcados: [ID.web] }, ID.web, true)).toEqual({
      marcados: [ID.web],
      desmarcados: [],
    }));
  it("desmarcar lo apunta en desmarcados y lo quita de marcados", () =>
    expect(alternarElemento({ marcados: [ID.sin], desmarcados: [] }, ID.sin, false)).toEqual({
      marcados: [],
      desmarcados: [ID.sin],
    }));
  it("no repite un id ya apuntado ni modifica los ajustes recibidos", () => {
    const ajustes = { marcados: [ID.web], desmarcados: [] };
    expect(alternarElemento(ajustes, ID.web, true)).toEqual({ marcados: [ID.web], desmarcados: [] });
    expect(ajustes).toEqual({ marcados: [ID.web], desmarcados: [] });
  });
});

type Ordenable = {
  id: string;
  tipo: TipoElemento;
  fecha_inicio: string | null;
  fecha_fin: string | null;
  creado_en: string;
};

const propios: Ordenable[] = [
  { id: ID.web, tipo: "proyecto", fecha_inicio: "2022-01-01", fecha_fin: "2022-06-01", creado_en: "2024-01-01T00:00:00Z" },
  { id: ID.webYIa, tipo: "experiencia", fecha_inicio: "2020-01-01", fecha_fin: "2021-01-01", creado_en: "2024-01-02T00:00:00Z" },
  { id: ID.ia, tipo: "experiencia", fecha_inicio: "2023-01-01", fecha_fin: null, creado_en: "2024-01-03T00:00:00Z" },
  { id: ID.sin, tipo: "aptitud", fecha_inicio: null, fecha_fin: null, creado_en: "2024-01-04T00:00:00Z" },
];

describe("ordenarIncluidos", () => {
  it("devuelve los ids elegidos en el orden del CV (por tipo y por fecha)", () =>
    expect(ordenarIncluidos(propios, [ID.sin, ID.web, ID.webYIa, ID.ia])).toEqual({
      ok: true,
      ids: [ID.ia, ID.webYIa, ID.web, ID.sin],
    }));
  it("rechaza ids que no son elementos de la persona", () =>
    expect(ordenarIncluidos(propios, [ID.web, ID.ajeno])).toEqual({ ok: false, ajenos: [ID.ajeno] }));
  it("compara los ids sin distinguir mayúsculas", () =>
    expect(ordenarIncluidos(propios, [ID.web.toUpperCase()])).toEqual({ ok: true, ids: [ID.web] }));
  it("con una lista vacía devuelve una lista vacía", () =>
    expect(ordenarIncluidos(propios, [])).toEqual({ ok: true, ids: [] }));
  it("sin elementos propios, cualquier id es ajeno", () =>
    expect(ordenarIncluidos([], [ID.web])).toEqual({ ok: false, ajenos: [ID.web] }));
});

describe("contarElementos", () => {
  it("usa el singular con 1", () => expect(contarElementos(1)).toBe("1 elemento"));
  it("usa el plural con varios", () => expect(contarElementos(3)).toBe("3 elementos"));
  it("usa el plural con 0", () => expect(contarElementos(0)).toBe("0 elementos"));
});

describe("claveEditorVersion", () => {
  it("cambia al id de la versión creada tras un envío correcto", () =>
    expect(claveEditorVersion("nueva", { ok: true, valores: { id: ID.web } })).toBe(ID.web));
  it("se mantiene si un envío falla después de uno correcto (no se pierde lo escrito)", () => {
    const trasCrear = claveEditorVersion("nueva", { ok: true, valores: { id: ID.web } });
    const trasFallo = claveEditorVersion(trasCrear, {
      error: "Revisa los campos marcados.",
      valores: { nombre: "Otra" },
    });
    expect(trasFallo).toBe(ID.web);
  });
  it("se mantiene si un envío correcto no trae id (caso límite)", () =>
    expect(claveEditorVersion("nueva", { ok: true, valores: {} })).toBe("nueva"));
  it("con el estado inicial vacío no cambia", () =>
    expect(claveEditorVersion("nueva", {})).toBe("nueva"));
});

describe("ordenarSegun", () => {
  it("ordena los ids según el orden propuesto, sin distinguir mayúsculas", () => {
    expect(ordenarSegun(["a", "b", "c"], ["C", "a", "b"])).toEqual(["c", "a", "b"]);
  });

  it("deja al final, en su orden, los ids que no están en el orden propuesto", () => {
    expect(ordenarSegun(["x", "a", "y", "b"], ["b", "a", "z"])).toEqual(["b", "a", "x", "y"]);
  });

  it("límite: sin orden o sin ids no cambia nada", () => {
    expect(ordenarSegun(["b", "a"], [])).toEqual(["b", "a"]);
    expect(ordenarSegun([], ["a"])).toEqual([]);
  });
});

describe("moverDentroDelTipo", () => {
  const tipos = new Map([
    ["e1", "experiencia"],
    ["f1", "formacion"],
    ["e2", "experiencia"],
    ["e3", "experiencia"],
  ]);
  const ids = ["e1", "f1", "e2", "e3"];

  it("sube un elemento por encima del anterior de su mismo tipo", () => {
    expect(moverDentroDelTipo(ids, tipos, "e2", -1)).toEqual(["e2", "f1", "e1", "e3"]);
  });

  it("baja un elemento por debajo del siguiente de su mismo tipo", () => {
    expect(moverDentroDelTipo(ids, tipos, "e2", 1)).toEqual(["e1", "f1", "e3", "e2"]);
  });

  it("no hace nada con un id que no está y no modifica la lista recibida", () => {
    expect(moverDentroDelTipo(ids, tipos, "zz", 1)).toEqual(ids);
    moverDentroDelTipo(ids, tipos, "e2", -1);
    expect(ids).toEqual(["e1", "f1", "e2", "e3"]);
  });

  it("límite: el primero no sube y el último de su tipo no baja", () => {
    expect(moverDentroDelTipo(ids, tipos, "e1", -1)).toEqual(ids);
    expect(moverDentroDelTipo(ids, tipos, "e3", 1)).toEqual(ids);
    expect(moverDentroDelTipo(ids, tipos, "f1", 1)).toEqual(ids);
  });
});

describe("gruposParaElegir", () => {
  const base = { etiquetas: [], creado_en: "2026-01-01T00:00:00Z" };

  it("agrupa por tipo en el orden del CV y prepara la línea de detalle", () => {
    const grupos = gruposParaElegir([
      { ...base, id: "c", tipo: "curso", titulo: "Curso", entidad: null, fecha_inicio: null, fecha_fin: null },
      {
        ...base,
        id: "e",
        tipo: "experiencia",
        titulo: "Front-end",
        entidad: "Empresa Ficticia",
        fecha_inicio: "2024-01-01",
        fecha_fin: null,
        etiquetas: ["Web"],
      },
    ]);
    expect(grupos.map((g) => g.tipo)).toEqual(["experiencia", "curso"]);
    expect(grupos[0].elementos[0].meta).toMatch(/^Empresa Ficticia · .*actualidad$/);
    expect(grupos[0].elementos[0].etiquetas).toEqual(["Web"]);
  });

  it("sin entidad ni fechas la línea de detalle queda vacía", () => {
    const grupos = gruposParaElegir([
      { ...base, id: "a", tipo: "aptitud", titulo: "Inglés", entidad: null, fecha_inicio: null, fecha_fin: null },
    ]);
    expect(grupos[0].elementos[0]).toEqual({ id: "a", titulo: "Inglés", meta: "", etiquetas: [] });
  });

  it("límite: sin elementos no hay grupos", () => {
    expect(gruposParaElegir([])).toEqual([]);
  });
});

describe("motivoDeElemento", () => {
  const motivos = { [ID.web]: "Usa React, que pide la oferta.", [ID.ia]: "   " };

  it("devuelve el motivo de un elemento propuesto por la IA", () =>
    expect(motivoDeElemento(motivos, ID.web)).toBe("Usa React, que pide la oferta."));
  it("un elemento que la IA no propuso (marcado a mano) no lleva motivo", () =>
    expect(motivoDeElemento(motivos, ID.sin)).toBeNull());
  it("límite: sin motivos, motivo vacío o clave del prototipo → null", () => {
    expect(motivoDeElemento(undefined, ID.web)).toBeNull();
    expect(motivoDeElemento({}, ID.web)).toBeNull();
    expect(motivoDeElemento(motivos, ID.ia)).toBeNull();
    expect(motivoDeElemento(motivos, "constructor")).toBeNull();
    expect(motivoDeElemento(motivos, "toString")).toBeNull();
  });
});

describe("propuestaParaFormulario (C2.6a)", () => {
  const propuesta = {
    nombre: "Formadora web",
    titular: "Formadora de desarrollo web",
    resumen: "Formadora de HTML y CSS.",
    elementos: [ID.ia, ID.web],
    motivos: { [ID.ia]: "Docencia." },
    palabrasQueFaltan: ["Moodle"],
  };

  it("pasa nombre, titular, resumen, elementos y motivos al formulario (sin palabras clave)", () =>
    expect(propuestaParaFormulario(propuesta)).toEqual({
      nombre: "Formadora web",
      titular: "Formadora de desarrollo web",
      resumen: "Formadora de HTML y CSS.",
      elementos: [ID.ia, ID.web],
      motivos: { [ID.ia]: "Docencia." },
    }));

  it("no comparte las listas con la propuesta (no la modifica)", () => {
    const formulario = propuestaParaFormulario(propuesta);
    formulario.elementos.push(ID.sin);
    expect(propuesta.elementos).toEqual([ID.ia, ID.web]);
  });

  it("límite: propuesta sin titular ni resumen ni elementos", () =>
    expect(
      propuestaParaFormulario({ ...propuesta, titular: "", resumen: "", elementos: [], motivos: {} }),
    ).toEqual({ nombre: "Formadora web", titular: "", resumen: "", elementos: [], motivos: {} }));
});

describe("valoresInicialesVersion (C2.6a)", () => {
  it("sin propuesta, el formulario empieza vacío", () =>
    expect(valoresInicialesVersion()).toEqual({
      nombre: "",
      titular: "",
      resumen: "",
      ajustes: SIN_AJUSTES,
      orden: [],
    }));

  it("con propuesta, precarga titular y resumen y marca los elementos en el orden propuesto", () =>
    expect(
      valoresInicialesVersion({
        nombre: "Formadora web",
        titular: "Formadora de desarrollo web",
        resumen: "Formadora de HTML y CSS.",
        elementos: [ID.ia, ID.web],
      }),
    ).toEqual({
      nombre: "Formadora web",
      titular: "Formadora de desarrollo web",
      resumen: "Formadora de HTML y CSS.",
      ajustes: { marcados: [ID.ia, ID.web], desmarcados: [] },
      orden: [ID.ia, ID.web],
    }));

  it("límite: propuesta sin titular ni elementos deja esos campos vacíos", () => {
    const v = valoresInicialesVersion({ nombre: "N", titular: "", resumen: "", elementos: [] });
    expect(v.titular).toBe("");
    expect(v.ajustes).toEqual({ marcados: [], desmarcados: [] });
    expect(v.orden).toEqual([]);
  });
});

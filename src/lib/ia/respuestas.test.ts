import { describe, expect, it } from "vitest";
import { LIMITES_VERSION } from "@/lib/validation";
import type { DatosPersonaIA } from "./prompts";
import {
  IDIOMAS,
  LIMITES_PALABRAS_CLAVE,
  LONGITUD_MAXIMA_MOTIVO,
  LONGITUD_MAXIMA_SIGLA,
  LONGITUD_MINIMA_TERMINO,
  PALABRAS_IGNORADAS,
  apareceEn,
  completarConLaOferta,
  esIdioma,
  esObjeto,
  extraerJson,
  idiomaConNivelCubierto,
  leerCampo,
  leerIdiomaConNivel,
  leerElementosPropuestos,
  leerListaTextos,
  leerTexto,
  ordenarAptitudes,
  quitarPartesQueNoCuentan,
  terminoNombradoEnOferta,
  textoDeLaPersona,
  validarPropuestaVersion,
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

describe("leerCampo", () => {
  it("lee el campo por su nombre corto (C2.5)", () =>
    expect(leerCampo({ n: "Corto", nombre: "Largo" }, "n", "nombre")).toBe("Corto"));
  it("si no viene el corto, usa el largo; si no viene ninguno, undefined", () => {
    expect(leerCampo({ nombre: "Largo" }, "n", "nombre")).toBe("Largo");
    expect(leerCampo({ otro: 1 }, "n", "nombre")).toBeUndefined();
  });
  it("límite: un corto null o vacío cuenta como presente (no se mezcla con el largo)", () => {
    expect(leerCampo({ n: null, nombre: "Largo" }, "n", "nombre")).toBeNull();
    expect(leerCampo({ n: "", nombre: "Largo" }, "n", "nombre")).toBe("");
    expect(leerCampo({}, "n", "nombre")).toBeUndefined();
  });
});

describe("leerElementosPropuestos", () => {
  const existentes = [A, B];

  it("lee id y motivo con el nombre corto «m» del esquema (C2.5)", () =>
    expect(
      leerElementosPropuestos(
        [
          { id: B, m: " Usa React, que pide la oferta. " },
          { id: A, m: "x".repeat(LONGITUD_MAXIMA_MOTIVO + 1) },
          { id: INVENTADO, m: "Máster inventado." },
          { id: B, m: "Repetido." },
        ],
        existentes,
      ),
    ).toEqual([
      { id: B, motivo: "Usa React, que pide la oferta." },
      { id: A, motivo: "x".repeat(LONGITUD_MAXIMA_MOTIVO) },
    ]));

  it("lee id y motivo en el orden propuesto, recortando espacios", () =>
    expect(
      leerElementosPropuestos(
        [
          { id: ` ${B} `, motivo: "  Usa React, que pide la oferta. " },
          { id: A, motivo: "Formación en desarrollo web." },
        ],
        existentes,
      ),
    ).toEqual([
      { id: B, motivo: "Usa React, que pide la oferta." },
      { id: A, motivo: "Formación en desarrollo web." },
    ]));

  it("descarta ids inexistentes con su motivo, repetidos y lo que no tiene la forma pedida", () =>
    expect(
      leerElementosPropuestos(
        [
          { id: INVENTADO, motivo: "Máster inventado que pide la oferta." },
          { id: A, motivo: "Primero" },
          { id: A, motivo: "Repetido" },
          { motivo: "Sin id" },
          { id: 7, motivo: "Id que no es texto" },
          null,
          ["no", "vale"],
          5,
        ],
        existentes,
      ),
    ).toEqual([{ id: A, motivo: "Primero" }]));

  it("límite: motivo largo recortado, sin motivo → null, ids sueltos aceptados y no-lista → []", () => {
    const largo = "m".repeat(LONGITUD_MAXIMA_MOTIVO + 50);
    expect(leerElementosPropuestos([{ id: A, motivo: largo }], existentes)).toEqual([
      { id: A, motivo: "m".repeat(LONGITUD_MAXIMA_MOTIVO) },
    ]);
    expect(leerElementosPropuestos([{ id: A, motivo: "   " }, { id: B }], existentes)).toEqual([
      { id: A, motivo: null },
      { id: B, motivo: null },
    ]);
    expect(leerElementosPropuestos([{ id: A, motivo: 3 }], existentes)).toEqual([
      { id: A, motivo: null },
    ]);
    // Forma anterior (lista de ids): se acepta sin motivo.
    expect(leerElementosPropuestos([B, INVENTADO, A], existentes)).toEqual([
      { id: B, motivo: null },
      { id: A, motivo: null },
    ]);
    expect(leerElementosPropuestos([], existentes)).toEqual([]);
    expect(leerElementosPropuestos({ id: A }, existentes)).toEqual([]);
    expect(leerElementosPropuestos([{ id: A }], [])).toEqual([]);
    expect(LONGITUD_MAXIMA_MOTIVO).toBe(200);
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

describe("apareceEn", () => {
  it("encuentra palabras y expresiones sin distinguir mayúsculas ni tildes", () => {
    expect(apareceEn("react", "Experiencia con React y Node.js")).toBe(true);
    expect(apareceEn("node.js", "Experiencia con React y Node.js")).toBe(true);
    expect(apareceEn("Gestión de proyectos", "gestion de proyectos ágiles")).toBe(true);
    expect(apareceEn("C++", "Se valora C++ o Rust")).toBe(true);
  });

  it("no confunde una palabra con parte de otra", () => {
    expect(apareceEn("Java", "Desarrollo con JavaScript")).toBe(false);
    expect(apareceEn("Docker", "Experiencia con React")).toBe(false);
  });

  it("límite: palabra o texto vacíos", () => {
    expect(apareceEn("  ", "React")).toBe(false);
    expect(apareceEn("React", "")).toBe(false);
    expect(apareceEn("React", "React")).toBe(true);
  });
});

const PERSONA: DatosPersonaIA = {
  perfil: { titular: "Desarrolladora web", resumen: "Me gusta TypeScript." },
  elementos: [
    {
      id: A,
      tipo: "experiencia",
      titulo: "Front-end",
      entidad: "Empresa Ficticia",
      fecha_inicio: "2024-01-01",
      fecha_fin: null,
      descripcion: "Interfaces con React.",
      etiquetas: ["Web"],
    },
    {
      id: B,
      tipo: "curso",
      titulo: "Curso de Git",
      entidad: null,
      fecha_inicio: null,
      fecha_fin: null,
      descripcion: null,
      etiquetas: [],
    },
  ],
};

describe("textoDeLaPersona", () => {
  it("junta perfil, títulos, entidades, descripciones y etiquetas", () => {
    const texto = textoDeLaPersona(PERSONA);
    for (const parte of ["Desarrolladora web", "TypeScript", "Empresa Ficticia", "React", "Web", "Git"])
      expect(texto).toContain(parte);
  });

  it("no incluye ids ni fechas", () => {
    const texto = textoDeLaPersona(PERSONA);
    expect(texto).not.toContain(A);
    expect(texto).not.toContain("2024");
  });

  it("límite: sin perfil ni elementos es texto vacío", () =>
    expect(textoDeLaPersona({ perfil: null, elementos: [] })).toBe(""));
});

describe("leerIdiomaConNivel", () => {
  it("lee idioma y nivel MCER en los formatos admitidos", () => {
    expect(leerIdiomaConNivel("Inglés B1")).toEqual({ idioma: "ingles", nivel: 2 });
    expect(leerIdiomaConNivel("inglés nivel B1")).toEqual({ idioma: "ingles", nivel: 2 });
    expect(leerIdiomaConNivel("Francés (C1)")).toEqual({ idioma: "frances", nivel: 4 });
    expect(leerIdiomaConNivel("Alemán: B2")).toEqual({ idioma: "aleman", nivel: 3 });
    expect(leerIdiomaConNivel("B2 de inglés")).toEqual({ idioma: "ingles", nivel: 3 });
  });

  it("devuelve null si no es un idioma con nivel MCER", () => {
    expect(leerIdiomaConNivel("Inglés")).toBeNull();
    expect(leerIdiomaConNivel("Inglés avanzado")).toBeNull();
    expect(leerIdiomaConNivel("Docker")).toBeNull();
    expect(leerIdiomaConNivel("Nivel B1")).toBeNull();
    expect(leerIdiomaConNivel("Inglés B3")).toBeNull();
  });

  it("límite: niveles extremos, espacios y mayúsculas", () => {
    expect(leerIdiomaConNivel("  INGLÉS   a1 ")).toEqual({ idioma: "ingles", nivel: 0 });
    expect(leerIdiomaConNivel("Italiano C2")).toEqual({ idioma: "italiano", nivel: 5 });
    expect(leerIdiomaConNivel("")).toBeNull();
  });
});

describe("idiomaConNivelCubierto", () => {
  const conIdiomas = (titulo: string, descripcion: string | null = null): DatosPersonaIA => ({
    perfil: { titular: "Desarrolladora web", resumen: null },
    elementos: [
      {
        id: A,
        tipo: "aptitud",
        titulo,
        entidad: null,
        fecha_inicio: null,
        fecha_fin: null,
        descripcion,
        etiquetas: [],
      },
    ],
  });

  it("cubre el idioma si la persona tiene un nivel superior", () => {
    expect(idiomaConNivelCubierto("Inglés B1", conIdiomas("Inglés B2"))).toBe(true);
    expect(idiomaConNivelCubierto("inglés nivel B1", conIdiomas("Idiomas", "Inglés: nivel C1"))).toBe(true);
    expect(idiomaConNivelCubierto("Francés C1", conIdiomas("Francés", "Nivel C2, DALF"))).toBe(true);
    expect(idiomaConNivelCubierto("Inglés C1", conIdiomas("Idiomas", "Inglés bilingüe"))).toBe(true);
    expect(idiomaConNivelCubierto("Inglés B1", conIdiomas("Idiomas", "B2 de inglés"))).toBe(true);
  });

  it("no lo cubre si el nivel es inferior, es otro idioma, no consta nivel o no es idioma con nivel", () => {
    expect(idiomaConNivelCubierto("Inglés C1", conIdiomas("Inglés B1"))).toBe(false);
    expect(idiomaConNivelCubierto("Francés B1", conIdiomas("Inglés C2"))).toBe(false);
    expect(idiomaConNivelCubierto("Inglés B1", conIdiomas("Inglés"))).toBe(false);
    expect(idiomaConNivelCubierto("Inglés", conIdiomas("Inglés C2"))).toBe(false);
    expect(idiomaConNivelCubierto("Docker", conIdiomas("Inglés C2"))).toBe(false);
  });

  it("no toma niveles de otro idioma, metas ni niveles que no son de la persona (C2.2, ronda 1)", () => {
    const casos: [string, string][] = [
      ["Inglés", "Nivel B1, preparando el C1 (Cambridge Advanced)"],
      ["Idiomas: inglés y francés", "Francés C1, inglés B1"],
      ["Idiomas", "Francés C1 inglés B1"],
      ["Profesora de inglés", "Grupos de B1 y C1"],
      ["Idiomas", "Quiero llegar a C1 de inglés"],
      ["Idiomas", "Preparando el C1 de inglés"],
      ["Idiomas", "Inglés C1 en preparación, B1 aprobado"],
      ["Inglés", "Objetivo: C1"],
    ];
    for (const [titulo, descripcion] of casos)
      expect(idiomaConNivelCubierto("Inglés C1", conIdiomas(titulo, descripcion))).toBe(false);
    expect(idiomaConNivelCubierto("Inglés C1", conIdiomas("Idiomas", "Inglés, nativa en español"))).toBe(false);
    expect(
      idiomaConNivelCubierto("Inglés B1", conIdiomas("Profesora de inglés", "B1 y B2 son los grupos que impartí")),
    ).toBe(false);
    expect(idiomaConNivelCubierto("Inglés C1", conIdiomas("Idiomas", "Inglés:\nC1"))).toBe(false);
    expect(idiomaConNivelCubierto("Inglés C1", conIdiomas("Inglés", "Nivel subjetivo: C1"))).toBe(true);
  });

  it("acepta nativo o bilingüe con espacio, «:» o «(» y el nivel más bajo si el título es el idioma", () => {
    expect(idiomaConNivelCubierto("Inglés C1", conIdiomas("Idiomas", "Inglés: nativa"))).toBe(true);
    expect(idiomaConNivelCubierto("Inglés C1", conIdiomas("Idiomas", "Inglés (bilingüe)"))).toBe(true);
    expect(idiomaConNivelCubierto("Inglés B1", conIdiomas("Inglés", "Nivel B1, preparando el C1"))).toBe(true);
    expect(idiomaConNivelCubierto("Inglés B2", conIdiomas("Inglés", "Nivel B1, preparando el C1"))).toBe(false);
  });

  it("límite: mismo nivel, sin datos y nivel de otro idioma en el mismo texto", () => {
    expect(idiomaConNivelCubierto("Inglés B2", conIdiomas("INGLES b2"))).toBe(true);
    expect(idiomaConNivelCubierto("Inglés A1", { perfil: null, elementos: [] })).toBe(false);
    expect(idiomaConNivelCubierto("Inglés B2", conIdiomas("Idiomas", "Inglés B1, francés C1"))).toBe(false);
  });
});

describe("validarPropuestaVersion", () => {
  const oferta = "Buscamos desarrolladora React con Docker, Kubernetes, inglés y TypeScript.";
  const contexto = { datosPersona: PERSONA, oferta };
  const valida = {
    nombre: "  Desarrolladora React ",
    titular: " Desarrolladora front-end con React ",
    resumen: "Desarrolladora web con experiencia en React.",
    elementos: [
      { id: B, motivo: "Usa React, que pide la oferta." },
      { id: A, motivo: "Desarrollo web con TypeScript." },
    ],
    palabras_clave_que_faltan: ["Docker", "Kubernetes", "inglés"],
  };

  it("acepta la forma corta del esquema (n, r, e con id y m, k) (C2.5)", () => {
    const corta = {
      n: "  Desarrolladora React ",
      t: "Desarrolladora front-end con React",
      r: "Desarrolladora web con experiencia en React.",
      e: [
        { id: B, m: "Usa React, que pide la oferta." },
        { id: INVENTADO, m: "Máster en Kubernetes." },
        { id: A, m: "Desarrollo web con TypeScript." },
        { id: B, m: "Repetido." },
      ],
      k: ["Docker", "Kubernetes", "inglés", "React", "Python"],
    };
    expect(validarPropuestaVersion(corta, contexto)).toEqual({
      nombre: "Desarrolladora React",
      titular: "Desarrolladora front-end con React",
      resumen: "Desarrolladora web con experiencia en React.",
      elementos: [B, A],
      motivos: { [B]: "Usa React, que pide la oferta.", [A]: "Desarrollo web con TypeScript." },
      palabrasQueFaltan: ["Docker", "Kubernetes", "inglés"],
    });
    // Forma corta con la lista antigua de ids.
    expect(validarPropuestaVersion({ ...corta, e: [A, INVENTADO] }, contexto)?.elementos).toEqual([A]);
    // Sin nombre o sin lista de elementos (ni corta ni larga) → no válida.
    expect(validarPropuestaVersion({ ...corta, n: " " }, contexto)).toBeNull();
    expect(validarPropuestaVersion({ n: "Nombre", r: "", k: [] }, contexto)).toBeNull();
  });

  it("acepta una propuesta válida y conserva el orden propuesto y los motivos (C2.4)", () => {
    expect(validarPropuestaVersion(valida, contexto)).toEqual({
      nombre: "Desarrolladora React",
      titular: "Desarrolladora front-end con React",
      resumen: "Desarrolladora web con experiencia en React.",
      elementos: [B, A],
      motivos: { [B]: "Usa React, que pide la oferta.", [A]: "Desarrollo web con TypeScript." },
      palabrasQueFaltan: ["Docker", "Kubernetes", "inglés"],
    });
  });

  it("descarta ids que no existen en la trayectoria, con su motivo (no-invención)", () => {
    const r = validarPropuestaVersion(
      {
        ...valida,
        elementos: [
          { id: INVENTADO, motivo: "Máster en Kubernetes." },
          { id: A, motivo: "Desarrollo web." },
          { id: "abc", motivo: "Id raro." },
          7,
          { id: A, motivo: "Repetido." },
        ],
      },
      contexto,
    );
    expect(r?.elementos).toEqual([A]);
    expect(r?.motivos).toEqual({ [A]: "Desarrollo web." });
    expect(JSON.stringify(r)).not.toContain("Kubernetes.");
  });

  it("un elemento sin motivo válido se mantiene, sin motivo; el motivo largo se recorta", () => {
    const r = validarPropuestaVersion(
      {
        ...valida,
        elementos: [{ id: B, motivo: "" }, { id: A, motivo: "x".repeat(LONGITUD_MAXIMA_MOTIVO + 1) }],
      },
      contexto,
    );
    expect(r?.elementos).toEqual([B, A]);
    expect(r?.motivos).toEqual({ [A]: "x".repeat(LONGITUD_MAXIMA_MOTIVO) });
  });

  it("acepta la forma anterior (lista de ids) sin motivos", () => {
    const r = validarPropuestaVersion({ ...valida, elementos: [B, INVENTADO, A] }, contexto);
    expect(r?.elementos).toEqual([B, A]);
    expect(r?.motivos).toEqual({});
  });

  it("quita palabras clave que sí están en la información o que no están en la oferta", () => {
    const r = validarPropuestaVersion(
      { ...valida, palabras_clave_que_faltan: ["Docker", "React", "typescript", "Python", "docker"] },
      contexto,
    );
    expect(r?.palabrasQueFaltan).toEqual(["Docker"]);
  });

  it("quita idiomas con nivel que la persona tiene igual o superior y deja los que faltan (C2.2)", () => {
    const datosPersona: DatosPersonaIA = {
      ...PERSONA,
      elementos: [
        ...PERSONA.elementos,
        {
          id: INVENTADO,
          tipo: "aptitud",
          titulo: "Inglés B2",
          entidad: null,
          fecha_inicio: null,
          fecha_fin: null,
          descripcion: null,
          etiquetas: [],
        },
      ],
    };
    const r = validarPropuestaVersion(
      { ...valida, palabras_clave_que_faltan: ["Inglés B1", "Inglés C1", "Francés B1", "Docker"] },
      { datosPersona, oferta: "Se pide Inglés B1 (deseable Inglés C1), Francés B1 y Docker." },
    );
    expect(r?.palabrasQueFaltan).toEqual(["Inglés C1", "Francés B1", "Docker"]);
  });

  it("rechaza respuestas sin la forma pedida", () => {
    expect(validarPropuestaVersion(null, contexto)).toBeNull();
    expect(validarPropuestaVersion([valida], contexto)).toBeNull();
    expect(validarPropuestaVersion({ ...valida, nombre: "  " }, contexto)).toBeNull();
    expect(validarPropuestaVersion({ ...valida, elementos: A }, contexto)).toBeNull();
  });

  it("límite: sin resumen ni palabras clave, y textos largos recortados", () => {
    const r = validarPropuestaVersion(
      {
        nombre: "n".repeat(LIMITES_VERSION.nombre + 5),
        resumen: 3,
        elementos: [],
        palabras_clave_que_faltan: Array.from({ length: 40 }, () => "Docker"),
      },
      contexto,
    );
    expect(r).toEqual({
      nombre: "n".repeat(LIMITES_VERSION.nombre),
      titular: "",
      resumen: "",
      elementos: [],
      motivos: {},
      palabrasQueFaltan: ["Docker"],
    });
    expect(LIMITES_PALABRAS_CLAVE.cantidad).toBe(30);
  });

  it("titular adaptado (C2.6a): forma corta o larga, recortado al límite y opcional", () => {
    const corta = { n: "Formadora web", t: "  Formadora de desarrollo web  ", r: "Resumen.", e: [A], k: [] };
    expect(validarPropuestaVersion(corta, contexto)?.titular).toBe("Formadora de desarrollo web");
    // Límite: el titular exacto se conserva y uno más largo se recorta.
    const exacto = "t".repeat(LIMITES_VERSION.titular);
    expect(validarPropuestaVersion({ ...corta, t: exacto }, contexto)?.titular).toBe(exacto);
    expect(validarPropuestaVersion({ ...corta, t: exacto + "xyz" }, contexto)?.titular).toBe(exacto);
    // Sin titular (respuestas antiguas o sin esquema), vacío o que no es texto: sigue siendo
    // válida, sin titular propuesto.
    const sinTitular = { n: corta.n, r: corta.r, e: corta.e, k: corta.k };
    expect(validarPropuestaVersion(sinTitular, contexto)).toMatchObject({ nombre: "Formadora web", titular: "" });
    expect(validarPropuestaVersion({ ...corta, t: "   " }, contexto)?.titular).toBe("");
    expect(validarPropuestaVersion({ ...corta, t: 7 }, contexto)?.titular).toBe("");
    // Forma larga («titular»), por si un modelo responde así.
    const larga = { nombre: "Formadora web", titular: "Formadora de desarrollo web", elementos: [A] };
    expect(validarPropuestaVersion(larga, contexto)?.titular).toBe("Formadora de desarrollo web");
  });

  it("titular en una sola línea (C2.6b): saltos y espacios seguidos → un espacio, antes de recortar", () => {
    const base = { n: "Formadora web", r: "Resumen.", e: [A], k: [] };
    expect(
      validarPropuestaVersion({ ...base, t: " Formadora\nde desarrollo\r\n\tweb  " }, contexto)?.titular,
    ).toBe("Formadora de desarrollo web");
    // Inválido: solo saltos de línea → sin titular.
    expect(validarPropuestaVersion({ ...base, t: "\n\n\t" }, contexto)?.titular).toBe("");
    // Límite: los saltos se cuentan como un solo espacio al recortar.
    const mitad = "t".repeat(LIMITES_VERSION.titular / 2);
    const conSaltos = `${mitad}\n\n\n${mitad}`;
    expect(validarPropuestaVersion({ ...base, t: conSaltos }, contexto)?.titular).toBe(
      `${mitad} ${mitad}`.slice(0, LIMITES_VERSION.titular),
    );
  });

  it("red de seguridad y orden de aptitudes (C2.6b): añade lo que nombra la oferta y deja los idiomas al final", () => {
    const D = "44444444-4444-4444-8444-444444444444";
    const E = "55555555-5555-4555-8555-555555555555";
    const F = "66666666-6666-4666-8666-666666666666";
    const datosPersona: DatosPersonaIA = {
      perfil: null,
      elementos: [
        { ...PERSONA.elementos[0] },
        { id: B, tipo: "curso", titulo: "Diseño de interfaces con Figma", entidad: null, fecha_inicio: null, fecha_fin: null, descripcion: null, etiquetas: [] },
        { id: D, tipo: "aptitud", titulo: "Inglés C1", entidad: null, fecha_inicio: null, fecha_fin: null, descripcion: null, etiquetas: [] },
        { id: E, tipo: "aptitud", titulo: "TypeScript", entidad: null, fecha_inicio: null, fecha_fin: null, descripcion: null, etiquetas: [] },
        { id: F, tipo: "aptitud", titulo: "Atención al cliente", entidad: null, fecha_inicio: null, fecha_fin: null, descripcion: null, etiquetas: [] },
      ],
    };
    const ofertaFigma = "Front-end con TypeScript, prototipos en Figma y atención al detalle.";
    const r = validarPropuestaVersion(
      { n: "Front-end", t: "T", r: "R", e: [{ id: D, m: "Idioma." }, { id: A, m: "Front-end." }], k: [] },
      { datosPersona, oferta: ofertaFigma },
    );
    // La IA propuso Inglés (aptitud) y A; la red añade el curso de Figma y TypeScript (no
    // «Atención al cliente»: «atención» es genérica). Inglés pasa detrás de TypeScript.
    expect(r?.elementos).toEqual([E, A, B, D]);
    expect(r?.motivos).toEqual({
      [D]: "Idioma.",
      [A]: "Front-end.",
      [B]: "La oferta menciona «Figma».",
      [E]: "La oferta menciona «TypeScript».",
    });
  });

  it("se usa con validarRespuesta sobre el texto de la IA", () => {
    const texto = "```json\n" + JSON.stringify({ ...valida, elementos: [{ id: INVENTADO, motivo: "No existe." }, { id: A, motivo: "Web." }] }) + "\n```";
    expect(validarRespuesta(texto, (json) => validarPropuestaVersion(json, contexto))?.elementos).toEqual([A]);
    expect(validarRespuesta("no es JSON", (json) => validarPropuestaVersion(json, contexto))).toBeNull();
  });
});

const elemento = (
  id: string,
  titulo: string,
  tipo: DatosPersonaIA["elementos"][number]["tipo"] = "curso",
  etiquetas: string[] = [],
) => ({ id, tipo, titulo, etiquetas });

describe("terminoNombradoEnOferta (C2.6b)", () => {
  it("encuentra una herramienta del título que la oferta nombra (sin distinguir tildes)", () => {
    expect(
      terminoNombradoEnOferta(elemento(A, "Diseño de interfaces con Figma"), "Se valoran prototipos en Figma."),
    ).toBe("Figma");
    expect(terminoNombradoEnOferta(elemento(A, "Grado en Pedagogia", "formacion"), "Grado en Pedagogía.")).toBe("Pedagogia");
    expect(terminoNombradoEnOferta(elemento(A, "Curso de Git"), "Control de versiones (Git).")).toBe("Git");
    expect(terminoNombradoEnOferta(elemento(A, "Backend con Node.js"), "Se pide Node.js y SQL.")).toBe("Node.js");
    expect(terminoNombradoEnOferta(elemento(A, "Programación en C++"), "Se pide C++.")).toBe("C++");
    expect(terminoNombradoEnOferta(elemento(A, "Gestión de ADMINISTRACIÓN"), "Puesto de Administracion.")).toBe("ADMINISTRACIÓN");
  });

  it("filtro de mayúscula: una palabra del título solo cuenta si la oferta la escribe con mayúscula inicial", () => {
    const figma = elemento(A, "Diseño de interfaces con Figma");
    // Inválido: solo en minúscula en la oferta (de esto se encarga el prompt).
    expect(terminoNombradoEnOferta(figma, "Se valoran prototipos en figma.")).toBeNull();
    expect(terminoNombradoEnOferta(elemento(A, "Fontanero de obra"), "Contrato por obra y servicio.")).toBeNull();
    // Válido: con mayúscula en cualquier posición, también al inicio de una línea de lista.
    expect(terminoNombradoEnOferta(figma, "Herramientas:\n- Figma\n- Miro")).toBe("Figma");
    // Límite: basta con que aparezca una vez con mayúscula.
    expect(terminoNombradoEnOferta(figma, "Usamos figma a diario. Imprescindible Figma.")).toBe("Figma");
    // Excepciones que cuentan en minúscula: siglas del elemento e idiomas.
    expect(terminoNombradoEnOferta(elemento(A, "Profesora de docencia", "experiencia"), "Experiencia en docencia.")).toBeNull();
    expect(terminoNombradoEnOferta(elemento(A, "Inglés B2", "aptitud"), "Valorable inglés.")).toBe("Inglés");
  });

  it("no cuentan las mayúsculas que solo se deben a la posición: primera palabra del texto y encabezados con «:»", () => {
    expect(
      terminoNombradoEnOferta(elemento(A, "Funciones directivas", "experiencia"), "Puesto de formador.\nFunciones: impartir clases."),
    ).toBeNull();
    expect(
      terminoNombradoEnOferta(elemento(A, "Academia de baile", "experiencia"), "Academia líder en idiomas busca formador."),
    ).toBeNull();
    expect(
      terminoNombradoEnOferta(elemento(A, "Calle de la música (asociación)", "experiencia"), "Oficina en Calle Mayor 1."),
    ).toBeNull();
    // Un encabezado propio («Moodle:») no cuenta, pero sí otra aparición con mayúscula.
    const moodle = elemento(A, "Curso de Moodle");
    expect(terminoNombradoEnOferta(moodle, "Plataformas.\nMoodle: nivel alto.")).toBeNull();
    expect(terminoNombradoEnOferta(moodle, "Plataformas.\nMoodle: nivel alto. Cursos en Moodle.")).toBe("Moodle");
    // Las listas siguen contando: a principio de línea, tras «- » o tras «• ».
    const figma = elemento(A, "Diseño de interfaces con Figma");
    expect(terminoNombradoEnOferta(figma, "Herramientas que usamos\n- Figma\n- Miro")).toBe("Figma");
    expect(terminoNombradoEnOferta(figma, "Herramientas que usamos\n• Figma")).toBe("Figma");
    expect(terminoNombradoEnOferta(figma, "Herramientas que usamos\nFigma y Miro")).toBe("Figma");
    // Límite: si la herramienta es la primera palabra de la oferta, no cuenta por esa aparición.
    expect(terminoNombradoEnOferta(figma, "Figma es nuestra herramienta.")).toBeNull();
  });

  it("palabras genéricas de condiciones en las etiquetas no cuelan elementos", () => {
    const oferta = "Formador/a. Jornada intensiva en verano. Con centros en Sevilla y Málaga.";
    expect(terminoNombradoEnOferta(elemento(A, "Socorrista", "experiencia", ["verano", "piscina"]), oferta)).toBeNull();
    expect(terminoNombradoEnOferta(elemento(A, "Voluntaria", "experiencia", ["centros", "sesiones"]), oferta)).toBeNull();
    expect(terminoNombradoEnOferta(elemento(A, "DEPENDIENTA", "experiencia", ["tienda", "ventas", "verano"]), oferta)).toBeNull();
  });

  it("título todo en mayúsculas: sus palabras largas no son siglas y pasan el filtro de mayúscula", () => {
    expect(LONGITUD_MAXIMA_SIGLA).toBe(5);
    const dependienta = elemento(A, "DEPENDIENTA", "experiencia");
    expect(terminoNombradoEnOferta(dependienta, "Buscamos formadora; valorable haber sido dependienta.")).toBeNull();
    expect(terminoNombradoEnOferta(dependienta, "Puesto de Dependienta en tienda.")).toBe("DEPENDIENTA");
    // Límite: 5 letras sigue siendo sigla («HTML5» lleva cifra; «REACT» tiene 5).
    expect(terminoNombradoEnOferta(elemento(A, "REACT"), "Desarrollo en react.")).toBe("REACT");
    expect(terminoNombradoEnOferta(elemento(A, "PYTHON"), "Desarrollo en python.")).toBeNull();
  });

  it("prefijos de marca: cuenta el producto, no la marca", () => {
    expect(terminoNombradoEnOferta(elemento(A, "Google Ads"), "Dominio de Google Workspace.")).toBeNull();
    expect(terminoNombradoEnOferta(elemento(A, "Microsoft Office"), "Manejo de Microsoft Office.")).toBe("Office");
    expect(terminoNombradoEnOferta(elemento(A, "Adobe XD"), "Adobe Photoshop.")).toBeNull();
  });

  it("siglas con cifras cuentan como término específico", () => {
    expect(
      terminoNombradoEnOferta(
        elemento(A, "Certificado de Profesionalidad SSCE0110", "formacion"),
        "Certificado de Profesionalidad SSCE0110.",
      ),
    ).toBe("SSCE0110");
  });

  it("mira solo el título: las etiquetas no cuentan (C2.7)", () => {
    // Válido: el término está en el título.
    expect(terminoNombradoEnOferta(elemento(A, "Bootcamp de Python"), "Buscamos Python.")).toBe("Python");
    // Inválido: solo coincide por etiqueta.
    expect(terminoNombradoEnOferta(elemento(A, "Bootcamp", "curso", ["Python"]), "Buscamos Python.")).toBeNull();
    expect(
      terminoNombradoEnOferta(
        elemento(A, "Python para análisis de datos", "curso", ["IA"]),
        "Uso de herramientas de IA generativa.",
      ),
    ).toBeNull();
    // Límite: título y etiqueta con la misma palabra; cuenta por el título.
    expect(terminoNombradoEnOferta(elemento(A, "IA aplicada", "curso", ["IA"]), "Herramientas de IA.")).toBe("IA");
  });

  it("siglas de 2 letras: solo si están en mayúsculas en el elemento y en la oferta", () => {
    const ia = elemento(A, "IA aplicada: agentes con Claude Code");
    expect(terminoNombradoEnOferta(ia, "Uso práctico de herramientas de IA.")).toBe("IA");
    expect(terminoNombradoEnOferta(ia, "Uso práctico de herramientas de ia.")).toBeNull();
    expect(terminoNombradoEnOferta(ia, "Conocimientos de IAs generativas.")).toBeNull();
    expect(terminoNombradoEnOferta(elemento(A, "Ia aplicada"), "Herramientas de IA.")).toBeNull();
    expect(terminoNombradoEnOferta(elemento(A, "Diseño UX"), "Perfil UX/UI.")).toBe("UX");
  });

  it("no cuenta palabras vacías, genéricas, números ni términos cortos", () => {
    // «atención» es genérica: «atención al detalle» no tiene que ver con «Atención al cliente».
    expect(terminoNombradoEnOferta(elemento(A, "Atención al cliente", "aptitud"), "Buscamos atención al detalle.")).toBeNull();
    // «cliente» también es genérica («orientación al cliente»): de este caso se encarga el prompt.
    expect(terminoNombradoEnOferta(elemento(A, "Atención al cliente", "aptitud"), "Orientación al cliente.")).toBeNull();
    // Las siglas de 2 letras también respetan la lista («UE» de la cláusula de datos).
    expect(terminoNombradoEnOferta(elemento(A, "Normativa UE"), "Reglamento (UE) 2016/679.")).toBeNull();
    expect(terminoNombradoEnOferta(elemento(A, "Gestión de equipos"), "Gestión de equipos comerciales.")).toBeNull();
    expect(terminoNombradoEnOferta(elemento(A, "Curso 2024"), "Incorporación en 2024.")).toBeNull();
    expect(terminoNombradoEnOferta(elemento(A, "Go y R"), "Se valora Go y R.")).toBeNull();
    expect(terminoNombradoEnOferta(elemento(A, "Java"), "JavaScript.")).toBeNull();
    expect(PALABRAS_IGNORADAS.has("experiencia")).toBe(true);
  });

  it("si coinciden varios, cita el más específico (sigla o mayúscula fuera del inicio)", () => {
    const figma = elemento(A, "Diseño de interfaces con Figma");
    expect(terminoNombradoEnOferta(figma, "Diseño de interfaces y prototipos en Figma.")).toBe("Figma");
    expect(terminoNombradoEnOferta(figma, "Perfil junior. Diseño de interfaces web.")).toBe("Diseño");
    expect(
      terminoNombradoEnOferta(elemento(A, "Diseño gráfico con Photoshop", "curso"), "Diseño con Photoshop."),
    ).toBe("Photoshop");
    expect(terminoNombradoEnOferta(elemento(A, "Inglés B2", "aptitud"), "Inglés alto.")).toBe("Inglés");
  });

  it("límite: un término de exactamente la longitud mínima cuenta; vacío no cuenta", () => {
    expect(LONGITUD_MINIMA_TERMINO).toBe(3);
    expect(terminoNombradoEnOferta(elemento(A, "AWS"), "Despliegue en aws.")).toBe("AWS");
    expect(terminoNombradoEnOferta(elemento(A, ""), "Cualquier oferta.")).toBeNull();
    expect(terminoNombradoEnOferta(elemento(A, "Figma"), "")).toBeNull();
  });
});

/**
 * Elementos sin relación que solo coincidirían por palabras de posición o de condiciones
 * (ronda 4 de Testing): encabezados («Funciones:»), primera palabra de la oferta, direcciones,
 * etiquetas genéricas y títulos escritos todo en mayúsculas.
 */
const RUIDO_POR_POSICION = [
  elemento("funciones", "Funciones directivas", "experiencia"),
  elemento("academia", "Academia de baile", "experiencia"),
  elemento("calle", "Calle de la música (asociación)", "experiencia"),
  elemento("dependienta", "DEPENDIENTA", "experiencia", ["tienda", "ventas", "verano"]),
  elemento("socorrista", "Socorrista", "experiencia", ["verano", "piscina"]),
  elemento("voluntaria", "Voluntaria", "experiencia", ["centros", "sesiones"]),
];

describe("completarConLaOferta (C2.6b)", () => {
  const C = "77777777-7777-4777-8777-777777777777";
  const elementos = [
    elemento(A, "Desarrolladora React", "experiencia"),
    elemento(B, "Diseño de interfaces con Figma"),
    elemento(C, "Atención telefónica", "aptitud"),
  ];

  it("añade al final lo que nombra la oferta, con un motivo sin IA que solo cita el término", () => {
    expect(
      completarConLaOferta([{ id: A, motivo: "React." }], elementos, "React y prototipos en Figma.", 10),
    ).toEqual([
      { id: A, motivo: "React." },
      { id: B, motivo: "La oferta menciona «Figma»." },
    ]);
  });

  it("no duplica los ya propuestos (ni cambia su motivo) y no añade los que no coinciden", () => {
    const propuestos = [{ id: B, motivo: "Figma, que pide la oferta." }];
    expect(completarConLaOferta(propuestos, elementos, "Figma y atención al detalle.", 10)).toEqual(propuestos);
    expect(completarConLaOferta([], elementos, "Oferta de cocina.", 10)).toEqual([]);
  });

  it("oferta realista (con «Ofrecemos», igualdad y cláusula RGPD): solo añade Figma, IA e Inglés", () => {
    const ofertaReal = [
      "Academia Ficticia de Diseño, con centros en Sevilla y Málaga, busca Diseñador/a UX/UI.",
      "Funciones: diseñar interfaces y sesiones de investigación con usuarios.",
      "Buscamos una persona para diseñar interfaces de nuestra app de retail.",
      "Requisitos: experiencia creando prototipos en Figma, uso práctico de herramientas de IA,",
      "inglés alto y orientación al cliente. Se valora investigación de mercados.",
      "Ofrecemos: contrato indefinido, alta en la Seguridad Social desde el primer día,",
      "teletrabajo (100 % remoto o híbrido), seguro médico, plan de formación y buen ambiente laboral.",
      "Promovemos la igualdad de oportunidades, la diversidad y la inclusión.",
      "Información básica sobre protección de datos: Responsable del tratamiento: Empresa Ficticia, S. L.,",
      "con dirección postal en Calle Inventada 1, Madrid. Finalidad: gestionar los procesos de",
      "selección del departamento de Recursos Humanos. Puede ejercer sus derechos de acceso,",
      "rectificación y supresión según el Reglamento (UE) 2016/679 (RGPD). Comunicación por correo.",
    ].join("\n");
    const ids = {
      figma: "f", ia: "i", ingles: "e", social: "s1", ade: "s2", rrhh: "s3", datos: "s4",
      camarera: "s5", auxilios: "s6", enfermeria: "s7", derecho: "s8", tienda: "s9",
      seleccion: "s10", igualdad: "s11", diversidad: "s12", teletrabajo: "s13", cruz: "s14",
      audiovisual: "s15", cliente: "s16", literatura: "s17",
    };
    const trayectoria = [
      ...RUIDO_POR_POSICION,
      elemento(ids.social, "Grado en Trabajo Social", "formacion"),
      elemento(ids.ade, "Grado en Administración y Dirección de Empresas", "formacion"),
      elemento(ids.rrhh, "Máster en Recursos Humanos", "formacion"),
      elemento(ids.datos, "Curso de Protección de datos (RGPD)"),
      elemento(ids.camarera, "Camarera en hostelería", "experiencia", ["Madrid"]),
      elemento(ids.auxilios, "Curso de primeros auxilios", "curso", ["seguridad"]),
      elemento(ids.enfermeria, "Auxiliar de enfermería", "experiencia", ["seguro"]),
      elemento(ids.derecho, "Derecho", "formacion", ["acceso"]),
      elemento(ids.tienda, "Responsable de tienda", "experiencia"),
      elemento(ids.seleccion, "Selección de personal", "aptitud"),
      elemento(ids.igualdad, "Curso de Igualdad de género"),
      elemento(ids.diversidad, "Diversidad e inclusión en el aula"),
      elemento(ids.teletrabajo, "Teletrabajo y productividad"),
      elemento(ids.cruz, "Voluntariado en la Cruz Roja", "experiencia", ["social"]),
      elemento(ids.audiovisual, "Grado en Comunicación Audiovisual", "formacion"),
      elemento(ids.cliente, "Atención al cliente", "aptitud"),
      elemento(ids.literatura, "Lengua y Literatura (profesora)", "experiencia"),
      elemento(ids.figma, "Diseño de interfaces con Figma"),
      elemento(ids.ia, "IA aplicada: agentes con Claude Code"),
      elemento(ids.ingles, "Inglés B2", "aptitud"),
    ];
    expect(completarConLaOferta([], trayectoria, ofertaReal, 50)).toEqual([
      { id: ids.figma, motivo: "La oferta menciona «Figma»." },
      { id: ids.ia, motivo: "La oferta menciona «IA»." },
      { id: ids.ingles, motivo: "La oferta menciona «Inglés»." },
    ]);
  });

  it("oferta realista de formador/a (SEPE): entra lo del puesto y no las condiciones ni las cláusulas", () => {
    const ofertaFormador = [
      "Academia líder busca Formador/a de Docencia de la formación profesional para el empleo",
      "Funciones: impartir sesiones en nuestros centros de Sevilla y Málaga.",
      "Buscamos formador/a para impartir cursos del SEPE en modalidad online a través de la plataforma Moodle.",
      "Requisitos:",
      "- Jornada intensiva en verano, mañanas de 9 a 15 en el centro de Calle Mayor 1.",
      "- Grado en Pedagogía, Magisterio o similar, o técnico superior con experiencia en docencia.",
      "- Certificado de Profesionalidad SSCE0110.",
      "- Manejo de Microsoft Office y Google Workspace; se valora Canva.",
      "- Inglés intermedio.",
      "- Imprescindible carnet de conducir B y vehículo propio, disponibilidad para desplazarse.",
      "Ofrecemos contrato por obra y servicio, jornada de 30 horas semanales en turno de mañana y tarde,",
      "salario según convenio. Se valorará discapacidad igual o superior al 33 %.",
      "Garantizamos la igualdad de trato sin discriminación por razón de sexo, edad, origen o religión.",
      "Sus datos se incorporarán a un fichero de titularidad de Empresa Ficticia, S. L., conforme a la",
      "normativa vigente. Puede contactar con el delegado de protección de datos a través de la plataforma.",
    ].join("\n");
    const trayectoria = [
      ...RUIDO_POR_POSICION,
      elemento("prl", "Técnico superior en Prevención de Riesgos Laborales", "formacion"),
      elemento("fontanero", "Fontanero", "experiencia", ["obra"]),
      elemento("limpieza", "Servicio de limpieza", "experiencia", ["servicio"]),
      elemento("teleoperadora", "Teleoperadora en turno de noche", "experiencia"),
      elemento("vendedora", "Vendedora en plataforma online", "experiencia"),
      elemento("fichero", "Gestión de fichero de clientes", "experiencia", ["sexo"]),
      elemento("mayores", "Atención a personas mayores", "experiencia", ["edad"]),
      elemento("ads", "Google Ads"),
      elemento("pedagogia", "Grado en Pedagogía", "formacion"),
      elemento("magisterio", "Grado en Magisterio", "formacion"),
      elemento("moodle", "Curso de Moodle"),
      elemento("canva", "Diseño con Canva"),
      elemento("office", "Microsoft Office", "aptitud"),
      elemento("secundaria", "Profesora de Secundaria", "experiencia", ["docencia"]),
      elemento("certificado", "Certificado de Profesionalidad SSCE0110", "formacion"),
      elemento("carnet", "Carnet de conducir B", "aptitud"),
      elemento("ingles", "Inglés B2", "aptitud"),
    ];
    expect(completarConLaOferta([], trayectoria, ofertaFormador, 50)).toEqual([
      { id: "pedagogia", motivo: "La oferta menciona «Pedagogía»." },
      { id: "magisterio", motivo: "La oferta menciona «Magisterio»." },
      { id: "moodle", motivo: "La oferta menciona «Moodle»." },
      { id: "canva", motivo: "La oferta menciona «Canva»." },
      { id: "office", motivo: "La oferta menciona «Office»." },
      // «Profesora de Secundaria» ya no entra por su etiqueta «docencia» (C2.7: solo títulos).
      { id: "certificado", motivo: "La oferta menciona «SSCE0110»." },
      // «Carnet de conducir B» no entra: la oferta lo escribe en minúscula (coste asumido del
      // filtro de mayúscula; lo cubre el prompt).
      { id: "ingles", motivo: "La oferta menciona «Inglés»." },
    ]);
  });

  it("límite: respeta el máximo de elementos", () => {
    const todos = "React, Figma y atención telefónica.";
    expect(completarConLaOferta([{ id: A, motivo: null }], elementos, todos, 2).map((e) => e.id)).toEqual([A, B]);
    expect(completarConLaOferta([{ id: A, motivo: null }], elementos, todos, 1)).toEqual([{ id: A, motivo: null }]);
    expect(completarConLaOferta([], elementos, todos, 0)).toEqual([]);
  });
});

describe("quitarPartesQueNoCuentan (C2.7)", () => {
  it("quita «Ofrecemos» hasta el siguiente encabezado del puesto, con cualquier forma de escribirlo", () => {
    const formas = [
      "Ofrecemos:",
      "OFRECEMOS",
      "Qué ofrecemos",
      "¿Qué te ofrecemos?",
      "**Beneficios**",
      "## Beneficios:",
      "- Ofrecemos:",
      "• Lo que ofrecemos",
    ];
    for (const encabezado of formas) {
      const oferta = `Requisitos:\n- Figma\n${encabezado}\n- Plan de formación en Python\nFunciones:\n- Diseñar en Canva`;
      const limpia = quitarPartesQueNoCuentan(oferta);
      expect(limpia).toContain("Figma");
      expect(limpia).not.toContain("Python");
      expect(limpia).not.toContain("formación");
      expect(limpia).toContain("Canva");
    }
    // Sin dos puntos y con texto en la misma línea, y dentro de un párrafo tras un punto.
    expect(quitarPartesQueNoCuentan("Ofrecemos contrato indefinido y plan de formación en Python.")).not.toContain("Python");
    expect(
      quitarPartesQueNoCuentan("Requisitos: Figma. Ofrecemos: curso de Python. Requisitos deseables: Canva."),
    ).toBe("Requisitos: Figma.  Requisitos deseables: Canva.");
  });

  it("quita la cláusula de protección de datos / RGPD hasta el final", () => {
    const formas = [
      "Información básica sobre protección de datos: Responsable: Grupo Atenea.",
      "PROTECCIÓN DE DATOS",
      "Política de privacidad: Grupo Atenea.",
      "Responsable del tratamiento: Grupo Atenea.",
      "En cumplimiento del RGPD, Grupo Atenea tratará sus datos.",
      "Sus datos personales serán tratados por Grupo Atenea.",
    ];
    for (const clausula of formas) {
      const limpia = quitarPartesQueNoCuentan(`Requisitos: Figma.\n${clausula}\nFinalidad: Atenea.`);
      expect(limpia).toContain("Figma");
      expect(limpia).not.toContain("Atenea");
    }
  });

  it("no toca lo que no son esos apartados (inválido: palabras sueltas dentro de una frase)", () => {
    const oferta = "Requisitos:\n- Conocimientos de RGPD y protección de datos.\n- Explicar los beneficios del producto.";
    expect(quitarPartesQueNoCuentan(oferta)).toBe(oferta);
    // Una viñeta genérica dentro de «Ofrecemos» no reabre la búsqueda.
    expect(quitarPartesQueNoCuentan("Ofrecemos:\n- Formación:\n- Curso de Python")).not.toContain("Python");
  });

  it("límite: texto vacío, solo «Ofrecemos» y sin saltos de línea", () => {
    expect(quitarPartesQueNoCuentan("")).toBe("");
    expect(quitarPartesQueNoCuentan("Ofrecemos").trim()).toBe("");
    expect(quitarPartesQueNoCuentan("Prototipos en Figma.")).toBe("Prototipos en Figma.");
  });
});

describe("quitarPartesQueNoCuentan: encabezados y viñetas (C2.7, ronda 2)", () => {
  it("un encabezado del puesto en Markdown o en viñeta cierra «Ofrecemos»", () => {
    expect(quitarPartesQueNoCuentan("Ofrecemos:\n- Contrato\n## Requisitos\n- Figma")).toBe(
      "\n\n## Requisitos\n- Figma",
    );
    expect(quitarPartesQueNoCuentan("Ofrecemos:\n- Contrato\n- Requisitos:\n- Figma")).toBe(
      "\n\n- Requisitos:\n- Figma",
    );
    expect(quitarPartesQueNoCuentan("Ofrecemos:\n- Contrato\n> **Funciones**\n- Figma")).toContain("Figma");
    // Inválido: una viñeta normal dentro de «Ofrecemos» no reabre la búsqueda.
    expect(quitarPartesQueNoCuentan("Ofrecemos\n- Tareas variadas\n- Puesto estable\n- Python")).not.toContain("Python");
  });

  it("reconoce los encabezados habituales del puesto detrás de «Ofrecemos»", () => {
    const encabezados = [
      "Tu perfil",
      "Tus funciones:",
      "El puesto",
      "Nuestro perfil ideal:",
      "Lo que buscamos",
      "Lo que necesitamos:",
      "Qué esperamos de ti",
      "Se requiere:",
      "Se requieren",
      "Requerimos:",
      "Tu rol",
    ];
    for (const encabezado of encabezados) {
      const limpia = quitarPartesQueNoCuentan(`Ofrecemos\n- Python\n${encabezado}\n- Figma`);
      expect(limpia, encabezado).toContain("Figma");
      expect(limpia, encabezado).not.toContain("Python");
    }
  });

  it("una viñeta de requisitos o funciones nunca abre la cláusula de protección de datos", () => {
    expect(quitarPartesQueNoCuentan("Requisitos:\n- Figma\n- RGPD: conocimientos avanzados\n- Canva")).toContain("Canva");
    expect(quitarPartesQueNoCuentan("Requisitos:\n- Protección de datos\n- Figma")).toContain("Figma");
    expect(quitarPartesQueNoCuentan("Funciones:\n- Privacidad desde el diseño en apps\n- Figma")).toContain("Figma");
    const sap = quitarPartesQueNoCuentan("Funciones:\n- En cumplimiento de la normativa, auditar en SAP.\n- Figma");
    expect(sap).toContain("SAP");
    expect(sap).toContain("Figma");
    // Límite: la misma frase sin viñeta sí abre la cláusula.
    expect(quitarPartesQueNoCuentan("Requisitos: Figma.\nEn cumplimiento de la normativa, Grupo Atenea.")).not.toContain("Atenea");
  });

  it("«Ofrecemos» con texto detrás: «un puesto…» no cuenta como beneficio y el resto quita solo esa frase", () => {
    expect(quitarPartesQueNoCuentan("Ofrecemos un puesto de diseñador/a con Figma.\nRequisitos:\n- React")).toContain("Figma");
    const oferta = "Ofrecemos un puesto de diseñador/a para trabajar con Figma y React. Imprescindible Canva.";
    expect(quitarPartesQueNoCuentan(oferta)).toBe(oferta);
    expect(quitarPartesQueNoCuentan("Ofrecemos una vacante como formadora de Moodle.")).toContain("Moodle");
    // Solo se quita la frase de beneficios; la siguiente se conserva.
    expect(quitarPartesQueNoCuentan("Ofrecemos contrato y curso de Python. Imprescindible Canva.")).toBe(
      " Imprescindible Canva.",
    );
    // Una viñeta que empieza por «Beneficios» y sigue con texto no abre el apartado.
    expect(quitarPartesQueNoCuentan("Requisitos:\n- Beneficios fiscales: conocimiento.\nPerfil: Figma")).toContain(
      "Beneficios fiscales",
    );
  });
});

describe("quitarPartesQueNoCuentan: líneas de «Ofrecemos» que no son encabezados (C2.7, ronda 3)", () => {
  it("una línea sin viñeta que empieza como un encabezado pero sigue con texto no reabre la búsqueda", () => {
    const casos = [
      "Requisitos:\n- Figma\nOfrecemos:\nPuesto estable e indefinido\nPlan de formación en Python",
      "Requisitos: Figma.\nQué ofrecemos\nRol con proyección\nCurso de Python",
      "Requisitos: Figma.\nOfrecemos:\nTareas variadas\nCurso de Python",
      "Requisitos: Figma.\nOfrecemos\nExperiencia internacional\nPython",
      "Requisitos: Figma.\nOfrecemos\nFormación: plan de carrera\nPython",
    ];
    for (const oferta of casos) {
      const limpia = quitarPartesQueNoCuentan(oferta);
      expect(limpia, oferta).toContain("Figma");
      expect(limpia, oferta).not.toContain("Python");
    }
  });

  it("los encabezados de verdad siguen cerrando (núcleo, calificativo, «:» final o «:» y texto)", () => {
    const encabezados = [
      "Requisitos",
      "Tu perfil",
      "Experiencia:",
      "**Requisitos mínimos**",
      "Requisitos deseables",
      "Funciones del puesto:",
      "Requisitos para el puesto:",
      "Formación académica:",
      "Requisitos: Figma",
      "- Requisitos mínimos:",
    ];
    for (const encabezado of encabezados) {
      const limpia = quitarPartesQueNoCuentan(`Ofrecemos:\n- Python\n${encabezado}\n- Figma`);
      expect(limpia, encabezado).toContain("Figma");
      expect(limpia, encabezado).not.toContain("Python");
    }
  });

  it("límite: «Ofrecemos un puesto…» solo presenta el puesto si sigue «de» o «como» y el puesto", () => {
    expect(quitarPartesQueNoCuentan("Requisitos: Figma.\nOfrecemos un puesto estable, formación en Python y seguro.")).toBe(
      "Requisitos: Figma.\n",
    );
    expect(quitarPartesQueNoCuentan("Ofrecemos una oportunidad de crecimiento en Python. Imprescindible Figma.")).toBe(
      " Imprescindible Figma.",
    );
    expect(quitarPartesQueNoCuentan("Ofrecemos un puesto de trabajo estable con curso de Python.")).not.toContain("Python");
    // Válido: presenta el puesto.
    const puesto = "Ofrecemos una oportunidad laboral como diseñadora en Figma.";
    expect(quitarPartesQueNoCuentan(puesto)).toBe(puesto);
    const oferta = "Ofrecemos un puesto de diseñador/a para trabajar con Figma y React. Imprescindible Canva.";
    expect(quitarPartesQueNoCuentan(oferta)).toBe(oferta);
  });
});

describe("completarConLaOferta: solo títulos y sin las partes que no cuentan (C2.7)", () => {
  const oferta = [
    "Diseñador/a de producto",
    "Requisitos:",
    "- Prototipos en Figma.",
    "- Uso de herramientas de IA generativa.",
    "Ofrecemos:",
    "- Plan de formación en Competencias Digitales.",
    "- Curso de Python para todo el equipo.",
    "Información básica sobre protección de datos: Responsable del tratamiento: Grupo Atenea, S. L.",
    "Finalidad: gestionar su candidatura.",
  ].join("\n");
  const trayectoria = [
    elemento("python", "Python para análisis de datos", "curso", ["IA"]),
    elemento("pythonApt", "Python", "aptitud", ["IA"]),
    elemento("formadora", "Formadora de competencias digitales", "experiencia", ["formación"]),
    elemento("atenea", "Proyecto Atenea", "proyecto"),
    elemento("figma", "Diseño de interfaces con Figma"),
    elemento("ia", "IA aplicada: agentes con Claude Code"),
  ];

  it("solo añade Figma e IA: no entra nada por etiqueta, por «Ofrecemos» ni por la cláusula", () => {
    expect(completarConLaOferta([], trayectoria, oferta, 50)).toEqual([
      { id: "figma", motivo: "La oferta menciona «Figma»." },
      { id: "ia", motivo: "La oferta menciona «IA»." },
    ]);
  });

  it("sin el recorte coincidirían (el caso es real): «Digitales», «Python» y «Atenea»", () => {
    expect(terminoNombradoEnOferta(elemento("f", "Formadora de competencias digitales"), oferta)).toBe("digitales");
    expect(terminoNombradoEnOferta(elemento("p", "Curso avanzado de Python"), oferta)).toBe("Python");
    expect(terminoNombradoEnOferta(elemento("a", "Proyecto Atenea"), oferta)).toBe("Atenea");
  });

  it("límite: un elemento que solo coincide por etiqueta no entra aunque la etiqueta sea igual a la oferta", () => {
    expect(
      completarConLaOferta([], [elemento("x", "Bootcamp", "curso", ["Figma", "IA"])], "Requisitos: Figma e IA.", 10),
    ).toEqual([]);
  });
});

describe("esIdioma (C2.6b)", () => {
  it("reconoce idiomas por título (con o sin nivel) o por etiqueta", () => {
    expect(esIdioma(elemento(A, "Inglés C1"))).toBe(true);
    expect(esIdioma(elemento(A, "Francés (intermedio)"))).toBe(true);
    expect(esIdioma(elemento(A, "aleman"))).toBe(true);
    expect(esIdioma(elemento(A, "Lengua de signos española"))).toBe(true);
    expect(esIdioma(elemento(A, "Lengua y Literatura (profesora)"))).toBe(false);
    expect(esIdioma(elemento(A, "Euskera", "aptitud", []))).toBe(true);
    expect(esIdioma(elemento(A, "Japonés conversacional"))).toBe(true);
    expect(esIdioma(elemento(A, "Neerlandés", "aptitud", ["Idiomas"]))).toBe(true);
    expect(esIdioma(elemento(A, "Swahili", "aptitud", ["idioma"]))).toBe(true);
    expect(IDIOMAS.has("ingles")).toBe(true);
  });

  it("no confunde aptitudes técnicas ni frases que mencionan un idioma después", () => {
    expect(esIdioma(elemento(A, "TypeScript"))).toBe(false);
    expect(esIdioma(elemento(A, "Atención al cliente en inglés"))).toBe(false);
    expect(esIdioma(elemento(A, "Figma", "aptitud", ["diseño"]))).toBe(false);
  });

  it("límite: título vacío sin etiquetas no es idioma", () => {
    expect(esIdioma(elemento(A, ""))).toBe(false);
    expect(esIdioma(elemento(A, "   ", "aptitud", ["  "]))).toBe(false);
  });
});

describe("ordenarAptitudes (C2.6b)", () => {
  const [I1, I2, T1, T2, T3, X] = ["i1", "i2", "t1", "t2", "t3", "x"];
  const elementos = [
    elemento(I1, "Inglés B2", "aptitud"),
    elemento(I2, "Francés", "aptitud"),
    elemento(T1, "React", "aptitud"),
    elemento(T2, "Figma", "aptitud"),
    elemento(T3, "Trabajo en equipo", "aptitud"),
    elemento(X, "Desarrolladora", "experiencia"),
  ];

  it("técnicas propuestas por la IA (en su orden), luego el resto y los idiomas al final", () => {
    expect(ordenarAptitudes([I1, T2, X, T1, I2, T3], elementos, [I1, T2, X, T1, I2])).toEqual([
      T2, T1, X, T3, I1, I2,
    ]);
  });

  it("los demás tipos no se mueven y no se añaden ni quitan ids", () => {
    expect(ordenarAptitudes([X, I1, T1], elementos, [])).toEqual([X, T1, I1]);
    expect(ordenarAptitudes([X], elementos, [X])).toEqual([X]);
    // Ids desconocidos (no deberían llegar) se quedan donde están.
    expect(ordenarAptitudes(["otro", I1, T1], elementos, [I1, T1])).toEqual(["otro", T1, I1]);
  });

  it("límite: lista vacía o solo idiomas", () => {
    expect(ordenarAptitudes([], elementos, [])).toEqual([]);
    expect(ordenarAptitudes([I2, I1], elementos, [I2, I1])).toEqual([I2, I1]);
  });
});

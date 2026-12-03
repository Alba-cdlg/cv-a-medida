import { describe, expect, it } from "vitest";
import { LIMITES_VERSION } from "@/lib/validation";
import type { DatosPersonaIA } from "./prompts";
import {
  LIMITES_PALABRAS_CLAVE,
  LONGITUD_MAXIMA_MOTIVO,
  apareceEn,
  esObjeto,
  extraerJson,
  idiomaConNivelCubierto,
  leerCampo,
  leerIdiomaConNivel,
  leerElementosPropuestos,
  leerListaTextos,
  leerTexto,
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

  it("se usa con validarRespuesta sobre el texto de la IA", () => {
    const texto = "```json\n" + JSON.stringify({ ...valida, elementos: [{ id: INVENTADO, motivo: "No existe." }, { id: A, motivo: "Web." }] }) + "\n```";
    expect(validarRespuesta(texto, (json) => validarPropuestaVersion(json, contexto))?.elementos).toEqual([A]);
    expect(validarRespuesta("no es JSON", (json) => validarPropuestaVersion(json, contexto))).toBeNull();
  });
});

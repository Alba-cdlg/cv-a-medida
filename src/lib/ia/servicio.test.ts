import { afterEach, describe, expect, it, vi } from "vitest";
import type { ResultadoLlamada } from "./cliente";
import {
  MENSAJE_IA_NO_DISPONIBLE,
  MENSAJE_LIMITE_SUPERADO,
  MENSAJE_RESPUESTA_NO_VALIDA,
} from "./errores";
import { LIMITE_DIARIO_IA } from "./limite";
import {
  motivoDeElemento,
  propuestaParaFormulario,
  valoresInicialesVersion,
} from "@/lib/versiones";
import { LIMITES_VERSION } from "@/lib/validation";
import {
  ESQUEMA_ADAPTAR_OFERTA,
  datosPersonaParaIA,
  promptAdaptarOferta,
  type PromptIA,
} from "./prompts";
import { esObjeto, leerElementosPropuestos, validarPropuestaVersion } from "./respuestas";
import { pedirPropuestaIA, type DependenciasIA } from "./servicio";

const A = "11111111-1111-4111-8111-111111111111";
const INVENTADO = "33333333-3333-4333-8333-333333333333";
const prompt: PromptIA = { sistema: "reglas", usuario: "datos" };

/** Validador de ejemplo: un resumen y una lista de ids de elementos que existen. */
const validar = (json: unknown) => {
  if (!esObjeto(json) || typeof json.resumen !== "string") return null;
  return {
    resumen: json.resumen,
    elementos: leerElementosPropuestos(json.elementos, [A]).map((e) => e.id),
  };
};

/** IA y base de datos simuladas (sin red). */
function dependencias(opciones: {
  usos?: number | null;
  configurada?: boolean;
  registra?: boolean;
  respuesta?: ResultadoLlamada;
}) {
  const deps = {
    contarUsosHoy: vi.fn(async () => (opciones.usos === undefined ? 0 : opciones.usos)),
    registrarUso: vi.fn(async () => opciones.registra ?? true),
    iaConfigurada: vi.fn(() => opciones.configurada ?? true),
    llamar: vi.fn(async () => opciones.respuesta ?? { ok: true as const, texto: "{}" }),
  } satisfies DependenciasIA;
  return deps;
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("pedirPropuestaIA", () => {
  it("devuelve la propuesta validada y descarta ids inventados", async () => {
    const deps = dependencias({
      respuesta: { ok: true, texto: JSON.stringify({ resumen: "Hola", elementos: [A, INVENTADO] }) },
    });
    expect(await pedirPropuestaIA(prompt, validar, deps)).toEqual({
      ok: true,
      datos: { resumen: "Hola", elementos: [A] },
    });
    expect(deps.registrarUso).toHaveBeenCalledTimes(1);
    expect(deps.llamar).toHaveBeenCalledWith(prompt);
  });

  it("límite superado: mensaje claro y sin llamar a Gemini ni apuntar uso", async () => {
    const deps = dependencias({ usos: LIMITE_DIARIO_IA });
    expect(await pedirPropuestaIA(prompt, validar, deps)).toEqual({
      ok: false,
      error: MENSAJE_LIMITE_SUPERADO,
    });
    expect(deps.llamar).not.toHaveBeenCalled();
    expect(deps.registrarUso).not.toHaveBeenCalled();
  });

  it("límite: con un uso menos que el máximo todavía se puede", async () => {
    const deps = dependencias({
      usos: LIMITE_DIARIO_IA - 1,
      respuesta: { ok: true, texto: '{"resumen": "Hola"}' },
    });
    expect((await pedirPropuestaIA(prompt, validar, deps)).ok).toBe(true);
    expect(deps.llamar).toHaveBeenCalledTimes(1);
  });

  it("respuesta no válida (JSON roto): error amable y cuenta como uso", async () => {
    const deps = dependencias({ respuesta: { ok: true, texto: '{"resumen": "Ho' } });
    expect(await pedirPropuestaIA(prompt, validar, deps)).toEqual({
      ok: false,
      error: MENSAJE_RESPUESTA_NO_VALIDA,
    });
    expect(deps.registrarUso).toHaveBeenCalledTimes(1);
  });

  it("respuesta no válida (forma incorrecta): error amable", async () => {
    const deps = dependencias({ respuesta: { ok: true, texto: '{"titulo": 3}' } });
    expect(await pedirPropuestaIA(prompt, validar, deps)).toEqual({
      ok: false,
      error: MENSAJE_RESPUESTA_NO_VALIDA,
    });
  });

  it.each(["cuota", "tiempo", "error"] as const)(
    "fallo de Gemini (%s): «La IA no está disponible ahora mismo»",
    async (motivo) => {
      const deps = dependencias({ respuesta: { ok: false, motivo } });
      expect(await pedirPropuestaIA(prompt, validar, deps)).toEqual({
        ok: false,
        error: MENSAJE_IA_NO_DISPONIBLE,
      });
      expect(deps.registrarUso).toHaveBeenCalledTimes(1);
    },
  );

  it("falta de clave: no disponible, sin llamar a Gemini y sin gastar uso", async () => {
    const deps = dependencias({ configurada: false });
    expect(await pedirPropuestaIA(prompt, validar, deps)).toEqual({
      ok: false,
      error: MENSAJE_IA_NO_DISPONIBLE,
    });
    expect(deps.llamar).not.toHaveBeenCalled();
    expect(deps.registrarUso).not.toHaveBeenCalled();
  });

  it("si no se pueden contar o apuntar los usos, no se llama a Gemini", async () => {
    const sinConteo = dependencias({ usos: null });
    expect(await pedirPropuestaIA(prompt, validar, sinConteo)).toEqual({
      ok: false,
      error: MENSAJE_IA_NO_DISPONIBLE,
    });
    expect(sinConteo.llamar).not.toHaveBeenCalled();

    const sinRegistro = dependencias({ registra: false });
    expect(await pedirPropuestaIA(prompt, validar, sinRegistro)).toEqual({
      ok: false,
      error: MENSAJE_IA_NO_DISPONIBLE,
    });
    expect(sinRegistro.llamar).not.toHaveBeenCalled();
  });
});

describe("pedirPropuestaIA con la propuesta de adaptar a una oferta (C2.4)", () => {
  const B = "22222222-2222-4222-8222-222222222222";
  const datosPersona = datosPersonaParaIA(null, [
    {
      id: A,
      tipo: "experiencia",
      titulo: "Desarrolladora React",
      entidad: null,
      fecha_inicio: null,
      fecha_fin: null,
      descripcion: null,
      etiquetas: [],
    },
    {
      id: B,
      tipo: "experiencia",
      titulo: "Atención al cliente",
      entidad: null,
      fecha_inicio: null,
      fecha_fin: null,
      descripcion: null,
      etiquetas: [],
    },
  ]);
  const oferta = "Buscamos desarrolladora React.";

  it("valida los motivos con la IA simulada (descarta los de ids inexistentes) y se muestran", async () => {
    const deps = dependencias({
      respuesta: {
        ok: true,
        texto: JSON.stringify({
          n: "Desarrolladora React",
          r: "Desarrolladora web.",
          e: [
            { id: INVENTADO, m: "Máster inventado." },
            { id: A, m: "Experiencia con React, que pide la oferta." },
          ],
          k: [],
        }),
      },
    });
    const r = await pedirPropuestaIA(
      promptAdaptarOferta(datosPersona, oferta),
      (json) => validarPropuestaVersion(json, { datosPersona, oferta }),
      deps,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.datos.elementos).toEqual([A]);
    expect(r.datos.motivos).toEqual({ [A]: "Experiencia con React, que pide la oferta." });
    // Lo que muestra la pantalla junto a cada elemento:
    expect(motivoDeElemento(r.datos.motivos, A)).toBe("Experiencia con React, que pide la oferta.");
    expect(motivoDeElemento(r.datos.motivos, INVENTADO)).toBeNull();
    // Un elemento que la IA no propuso (la persona lo marca a mano) no lleva motivo.
    expect(motivoDeElemento(r.datos.motivos, B)).toBeNull();
    // Se envía el esquema de la respuesta junto con el prompt.
    expect(deps.llamar.mock.calls[0]).toEqual([expect.objectContaining({ esquema: ESQUEMA_ADAPTAR_OFERTA })]);
  });

  it("respuesta sin nombre → mensaje de respuesta no válida, sin motivos", async () => {
    const deps = dependencias({
      respuesta: { ok: true, texto: JSON.stringify({ e: [{ id: A, m: "React." }] }) },
    });
    expect(
      await pedirPropuestaIA(
        promptAdaptarOferta(datosPersona, oferta),
        (json) => validarPropuestaVersion(json, { datosPersona, oferta }),
        deps,
      ),
    ).toEqual({ ok: false, error: MENSAJE_RESPUESTA_NO_VALIDA });
  });
});

describe("pedirPropuestaIA: titular y resumen adaptados a la oferta (C2.6a)", () => {
  const datosPersona = datosPersonaParaIA(
    { titular: "Desarrolladora web", resumen: "Me gusta construir aplicaciones web." },
    [
      {
        id: A,
        tipo: "experiencia",
        titulo: "Formadora de HTML y CSS",
        entidad: null,
        fecha_inicio: null,
        fecha_fin: null,
        descripcion: "Clases a grupos de adultos.",
        etiquetas: [],
      },
    ],
  );
  const oferta = "Buscamos formadora de desarrollo web para cursos de HTML y CSS.";
  const pedir = (respuesta: unknown) =>
    pedirPropuestaIA(
      promptAdaptarOferta(datosPersona, oferta),
      (json) => validarPropuestaVersion(json, { datosPersona, oferta }),
      dependencias({ respuesta: { ok: true, texto: JSON.stringify(respuesta) } }),
    );

  it("la propuesta trae titular y resumen, se validan y se precargan en el formulario", async () => {
    const r = await pedir({
      n: "Formadora web",
      t: "  Formadora de desarrollo web (HTML y CSS)  ",
      r: "Formadora de HTML y CSS con experiencia dando clases a grupos de adultos.",
      e: [{ id: A, m: "Formación en HTML y CSS, que pide la oferta." }],
      k: [],
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.datos.titular).toBe("Formadora de desarrollo web (HTML y CSS)");
    expect(r.datos.resumen).toBe(
      "Formadora de HTML y CSS con experiencia dando clases a grupos de adultos.",
    );
    const iniciales = valoresInicialesVersion(propuestaParaFormulario(r.datos));
    expect(iniciales).toEqual({
      nombre: "Formadora web",
      titular: "Formadora de desarrollo web (HTML y CSS)",
      resumen: "Formadora de HTML y CSS con experiencia dando clases a grupos de adultos.",
      ajustes: { marcados: [A], desmarcados: [] },
      orden: [A],
    });
  });

  it("límite: un titular demasiado largo se recorta y la propuesta sigue siendo válida", async () => {
    const r = await pedir({ n: "Formadora web", t: "x".repeat(LIMITES_VERSION.titular + 20), r: "R.", e: [A], k: [] });
    expect(r.ok && r.datos.titular).toBe("x".repeat(LIMITES_VERSION.titular));
  });

  it("una respuesta sin titular (sin esquema) sigue siendo válida y el campo empieza vacío", async () => {
    const r = await pedir({ nombre: "Formadora web", resumen: "Formadora de HTML y CSS.", elementos: [A] });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.datos.titular).toBe("");
    expect(valoresInicialesVersion(propuestaParaFormulario(r.datos)).titular).toBe("");
  });
});

describe("pedirPropuestaIA: selección y orden adaptados a la oferta (C2.6b)", () => {
  const FIGMA = "44444444-4444-4444-8444-444444444444";
  const CLAUDE = "55555555-5555-4555-8555-555555555555";
  const INGLES = "66666666-6666-4666-8666-666666666666";
  const REACT = "77777777-7777-4777-8777-777777777777";
  const CLIENTE = "88888888-8888-4888-8888-888888888888";
  const base = { entidad: null, fecha_inicio: null, fecha_fin: null, descripcion: null, etiquetas: [] };
  const datosPersona = datosPersonaParaIA(null, [
    { ...base, id: A, tipo: "experiencia", titulo: "Desarrolladora front-end" },
    { ...base, id: FIGMA, tipo: "curso", titulo: "Diseño de interfaces con Figma" },
    { ...base, id: CLAUDE, tipo: "curso", titulo: "IA aplicada: agentes con Claude Code" },
    { ...base, id: INGLES, tipo: "aptitud", titulo: "Inglés C1" },
    { ...base, id: REACT, tipo: "aptitud", titulo: "React" },
    { ...base, id: CLIENTE, tipo: "aptitud", titulo: "Atención al cliente" },
  ]);
  const pedir = (oferta: string, respuesta: unknown) =>
    pedirPropuestaIA(
      promptAdaptarOferta(datosPersona, oferta),
      (json) => validarPropuestaVersion(json, { datosPersona, oferta }),
      dependencias({ respuesta: { ok: true, texto: JSON.stringify(respuesta) } }),
    );

  it("si la IA deja fuera lo que la oferta nombra (Figma, IA), se añade con un motivo sin IA y es editable", async () => {
    const oferta =
      "Diseñadora front-end. Prototipos en Figma y uso práctico de herramientas de IA. Atención al detalle.";
    const r = await pedir(oferta, {
      n: "Front-end",
      t: "Desarrolladora front-end",
      r: "Resumen.",
      e: [{ id: A, m: "Experiencia front-end, que pide la oferta." }],
      k: [],
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    // Se añaden el curso de Figma y el de IA; no «Atención al cliente» («atención» es genérica).
    expect(r.datos.elementos).toEqual([A, FIGMA, CLAUDE]);
    expect(motivoDeElemento(r.datos.motivos, FIGMA)).toBe("La oferta menciona «Figma».");
    expect(motivoDeElemento(r.datos.motivos, CLAUDE)).toBe("La oferta menciona «IA».");
    expect(motivoDeElemento(r.datos.motivos, CLIENTE)).toBeNull();
    // Llegan al formulario como marcados a mano: la persona puede desmarcarlos antes de guardar.
    expect(valoresInicialesVersion(propuestaParaFormulario(r.datos)).ajustes).toEqual({
      marcados: [A, FIGMA, CLAUDE],
      desmarcados: [],
    });
  });

  it("no duplica lo que la IA ya propuso ni pasa del límite de elementos", async () => {
    const r = await pedir("Prototipos en Figma.", {
      n: "Front-end",
      e: [{ id: FIGMA, m: "Figma, que pide la oferta." }, { id: FIGMA, m: "Repetido." }],
    });
    expect(r.ok && r.datos.elementos).toEqual([FIGMA]);
    expect(r.ok && r.datos.motivos).toEqual({ [FIGMA]: "Figma, que pide la oferta." });
    // Límite: con la lista de la IA ya llena, no se añade nada.
    const llenos = Array.from({ length: LIMITES_VERSION.elementos }, (_, i) =>
      `${String(i).padStart(8, "0")}-0000-4000-8000-000000000000`,
    );
    const muchos = datosPersonaParaIA(null, [
      ...llenos.map((id) => ({ ...base, id, tipo: "proyecto" as const, titulo: "Proyecto web" })),
      { ...base, id: FIGMA, tipo: "curso", titulo: "Diseño de interfaces con Figma" },
    ]);
    const oferta = "Prototipos en Figma.";
    const lleno = await pedirPropuestaIA(
      promptAdaptarOferta(muchos, oferta),
      (json) => validarPropuestaVersion(json, { datosPersona: muchos, oferta }),
      dependencias({ respuesta: { ok: true, texto: JSON.stringify({ n: "Web", e: llenos }) } }),
    );
    expect(lleno.ok && lleno.datos.elementos).toEqual(llenos);
  });

  it("aptitudes: primero las técnicas relacionadas con la oferta, los idiomas al final (orden inicial del formulario)", async () => {
    const r = await pedir("Front-end con React. Inglés C1.", {
      n: "Front-end",
      e: [
        { id: INGLES, m: "Inglés C1, que pide la oferta." },
        { id: A, m: "Front-end." },
        { id: REACT, m: "React, que pide la oferta." },
      ],
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.datos.elementos).toEqual([REACT, A, INGLES]);
    expect(valoresInicialesVersion(propuestaParaFormulario(r.datos)).orden).toEqual([REACT, A, INGLES]);
  });
});

describe("pedirPropuestaIA: coincidencias solo con lo que cuenta (C2.7)", () => {
  const PYTHON = "44444444-4444-4444-8444-444444444444";
  const PYTHON_APT = "55555555-5555-4555-8555-555555555555";
  const FORMADORA = "66666666-6666-4666-8666-666666666666";
  const FIGMA = "77777777-7777-4777-8777-777777777777";
  const IA = "88888888-8888-4888-8888-888888888888";
  const base = { entidad: null, fecha_inicio: null, fecha_fin: null, descripcion: null };
  const datosPersona = datosPersonaParaIA(null, [
    { ...base, id: A, tipo: "experiencia", titulo: "Diseñadora de producto", etiquetas: [] },
    { ...base, id: PYTHON, tipo: "curso", titulo: "Python para análisis de datos", etiquetas: ["IA"] },
    { ...base, id: PYTHON_APT, tipo: "aptitud", titulo: "Python", etiquetas: ["IA"] },
    {
      ...base,
      id: FORMADORA,
      tipo: "experiencia",
      titulo: "Formadora de competencias digitales",
      etiquetas: ["formación"],
    },
    { ...base, id: FIGMA, tipo: "curso", titulo: "Diseño de interfaces con Figma", etiquetas: [] },
    { ...base, id: IA, tipo: "curso", titulo: "IA aplicada: agentes con Claude Code", etiquetas: ["IA"] },
  ]);
  const oferta = [
    "Diseñador/a de producto",
    "Requisitos:",
    "- Prototipos en Figma.",
    "- Uso de herramientas de IA generativa.",
    "Qué ofrecemos",
    "- Plan de formación en Competencias Digitales.",
    "- Curso de Python para todo el equipo.",
    "Información básica sobre protección de datos: Responsable del tratamiento: Grupo Ficticio, S. L.",
  ].join("\n");
  const pedir = (respuesta: unknown) =>
    pedirPropuestaIA(
      promptAdaptarOferta(datosPersona, oferta),
      (json) => validarPropuestaVersion(json, { datosPersona, oferta }),
      dependencias({ respuesta: { ok: true, texto: JSON.stringify(respuesta) } }),
    );

  it("no añade lo que solo coincide por etiqueta ni por «Ofrecemos» o la cláusula de datos", async () => {
    const r = await pedir({
      n: "Producto",
      t: "Diseñadora de producto",
      r: "Resumen.",
      e: [{ id: A, m: "Diseño de producto, que pide la oferta." }],
      k: ["Python", "Prototipos"],
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    // Entran Figma e IA (por su título); no Python (etiqueta «IA» y «Curso de Python» en
    // «Ofrecemos») ni «Formadora de competencias digitales» («Plan de formación…»).
    expect(r.datos.elementos).toEqual([A, FIGMA, IA]);
    for (const id of [PYTHON, PYTHON_APT, FORMADORA]) expect(motivoDeElemento(r.datos.motivos, id)).toBeNull();
    // Las palabras clave que solo salen en «Ofrecemos» tampoco cuentan.
    expect(r.datos.palabrasQueFaltan).toEqual(["Prototipos"]);
  });

  it("límite: lo que la IA propone por su cuenta se respeta (la persona lo revisa antes de guardar)", async () => {
    const r = await pedir({ n: "Producto", e: [{ id: PYTHON, m: "Python." }] });
    expect(r.ok && r.datos.elementos).toEqual([PYTHON, FIGMA, IA]);
  });
});

describe("pedirPropuestaIA: cada «no disponible» deja una línea en el log (P1)", () => {
  /** Ejecuta en «producción» y devuelve el resultado y lo registrado con console.error. */
  async function enProduccion(deps: DependenciasIA) {
    vi.stubEnv("NODE_ENV", "production");
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const resultado = await pedirPropuestaIA(prompt, validar, deps);
    return { resultado, registro: error.mock.calls.flat().map(String) };
  }

  it.each([
    ["usos sin contar", { usos: null }, "no se han podido contar los usos de hoy"],
    ["IA sin configurar", { configurada: false }, "la IA no está configurada"],
    ["uso sin apuntar", { registra: false }, "no se ha podido apuntar el uso"],
    ["Gemini falla", { respuesta: { ok: false, motivo: "tiempo" } }, "la llamada a Gemini ha fallado (tiempo)"],
  ] as const)("%s → mensaje genérico y línea [IA] con el motivo", async (_caso, opciones, motivo) => {
    const { resultado, registro } = await enProduccion(dependencias(opciones));
    expect(resultado).toEqual({ ok: false, error: MENSAJE_IA_NO_DISPONIBLE });
    expect(registro).toEqual([`[IA] Se muestra «no disponible»: ${motivo}`]);
  });

  it("respuesta 2xx no válida: registra solo el motivo, nunca el contenido", async () => {
    const roto = await enProduccion(dependencias({ respuesta: { ok: true, texto: '{"resumen": "Ana Pérez' } }));
    expect(roto.resultado).toEqual({ ok: false, error: MENSAJE_RESPUESTA_NO_VALIDA });
    expect(roto.registro).toEqual(["[IA] Respuesta de Gemini descartada: no es JSON"]);

    vi.restoreAllMocks();
    const forma = await enProduccion(dependencias({ respuesta: { ok: true, texto: '{"titulo": "Ana Pérez"}' } }));
    expect(forma.registro).toEqual(["[IA] Respuesta de Gemini descartada: no tiene la forma esperada"]);
    expect(forma.registro.join("\n")).not.toContain("Ana");
  });

  it("límite: si todo va bien o se supera el límite diario no se registra ningún error", async () => {
    const bien = await enProduccion(dependencias({ respuesta: { ok: true, texto: '{"resumen": "Hola"}' } }));
    expect(bien.resultado.ok).toBe(true);
    expect(bien.registro).toEqual([]);
    vi.restoreAllMocks();
    const limite = await enProduccion(dependencias({ usos: LIMITE_DIARIO_IA }));
    expect(limite.resultado).toEqual({ ok: false, error: MENSAJE_LIMITE_SUPERADO });
    expect(limite.registro).toEqual([]);
  });
});

import { describe, expect, it, vi } from "vitest";
import type { ResultadoLlamada } from "./cliente";
import {
  MENSAJE_IA_NO_DISPONIBLE,
  MENSAJE_LIMITE_SUPERADO,
  MENSAJE_RESPUESTA_NO_VALIDA,
} from "./errores";
import { LIMITE_DIARIO_IA } from "./limite";
import { motivoDeElemento } from "@/lib/versiones";
import {
  ESQUEMA_ADAPTAR_OFERTA,
  datosPersonaParaIA,
  promptAdaptarOferta,
  type PromptIA,
} from "./prompts";
import { esObjeto, filtrarIdsExistentes, validarPropuestaVersion } from "./respuestas";
import { pedirPropuestaIA, type DependenciasIA } from "./servicio";

const A = "11111111-1111-4111-8111-111111111111";
const INVENTADO = "33333333-3333-4333-8333-333333333333";
const prompt: PromptIA = { sistema: "reglas", usuario: "datos" };

/** Validador de ejemplo: un resumen y una lista de ids de elementos que existen. */
const validar = (json: unknown) => {
  if (!esObjeto(json) || typeof json.resumen !== "string") return null;
  return { resumen: json.resumen, elementos: filtrarIdsExistentes(json.elementos, [A]) };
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
          nombre: "Desarrolladora React",
          resumen: "Desarrolladora web.",
          elementos: [
            { id: INVENTADO, motivo: "Máster inventado." },
            { id: A, motivo: "Experiencia con React, que pide la oferta." },
          ],
          palabras_clave_que_faltan: [],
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
      respuesta: { ok: true, texto: JSON.stringify({ elementos: [{ id: A, motivo: "React." }] }) },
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

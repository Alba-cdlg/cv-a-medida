import { describe, expect, it } from "vitest";
import {
  LIMITE_DIARIO_IA,
  contarUsosHoy,
  inicioDelDiaUtc,
  limiteSuperado,
  registrarUsoIA,
  type ClienteUsos,
} from "./limite";

const USER = "11111111-1111-4111-8111-111111111111";

/** Cliente de Supabase simulado: guarda las llamadas y devuelve lo indicado. */
function clienteFalso(opciones: {
  conteo?: { count: number | null; error: unknown };
  insercion?: { error: unknown };
  lanza?: boolean;
}) {
  const llamadas = { eq: [] as string[], gte: [] as string[], insert: [] as unknown[] };
  const falso = {
    from: () => {
      if (opciones.lanza) throw new Error("sin red");
      return {
        select: () => ({
          eq: (_columna: string, valor: string) => {
            llamadas.eq.push(valor);
            return {
              gte: (_c: string, desde: string) => {
                llamadas.gte.push(desde);
                return Promise.resolve(opciones.conteo ?? { count: 0, error: null });
              },
            };
          },
        }),
        insert: (fila: unknown) => {
          llamadas.insert.push(fila);
          return Promise.resolve(opciones.insercion ?? { error: null });
        },
      };
    },
  };
  // Solo implementa la parte del cliente que usa limite.ts.
  const cliente = falso as unknown as ClienteUsos;
  return { cliente, llamadas };
}

describe("LIMITE_DIARIO_IA", () => {
  it("es 10 por defecto", () => expect(LIMITE_DIARIO_IA).toBe(10));
});

describe("limiteSuperado", () => {
  it("permite usar la IA por debajo del límite", () => {
    expect(limiteSuperado(0)).toBe(false);
    expect(limiteSuperado(LIMITE_DIARIO_IA - 1)).toBe(false);
  });
  it("límite: al llegar justo al máximo ya no se puede", () =>
    expect(limiteSuperado(LIMITE_DIARIO_IA)).toBe(true));
  it("por encima del límite tampoco", () => expect(limiteSuperado(LIMITE_DIARIO_IA + 5)).toBe(true));
});

describe("inicioDelDiaUtc", () => {
  it("devuelve la medianoche UTC del mismo día", () =>
    expect(inicioDelDiaUtc(new Date("2026-12-03T15:42:10Z")).toISOString()).toBe(
      "2026-12-03T00:00:00.000Z",
    ));
  it("límite: el último milisegundo del día sigue siendo ese día", () =>
    expect(inicioDelDiaUtc(new Date("2026-12-31T23:59:59.999Z")).toISOString()).toBe(
      "2026-12-31T00:00:00.000Z",
    ));
  it("límite: la medianoche exacta es el inicio de ese día", () =>
    expect(inicioDelDiaUtc(new Date("2027-01-01T00:00:00Z")).toISOString()).toBe(
      "2027-01-01T00:00:00.000Z",
    ));
});

describe("contarUsosHoy", () => {
  it("cuenta los usos de la persona desde la medianoche UTC", async () => {
    const { cliente, llamadas } = clienteFalso({ conteo: { count: 3, error: null } });
    expect(await contarUsosHoy(cliente, USER, new Date("2026-12-03T10:00:00Z"))).toBe(3);
    expect(llamadas.eq).toEqual([USER]);
    expect(llamadas.gte).toEqual(["2026-12-03T00:00:00.000Z"]);
  });

  it("devuelve null si Supabase da error o no hay conteo", async () => {
    const conError = clienteFalso({ conteo: { count: null, error: { message: "x" } } });
    expect(await contarUsosHoy(conError.cliente, USER)).toBeNull();
    const sinConteo = clienteFalso({ conteo: { count: null, error: null } });
    expect(await contarUsosHoy(sinConteo.cliente, USER)).toBeNull();
  });

  it("límite: cero usos y fallo de red", async () => {
    expect(await contarUsosHoy(clienteFalso({ conteo: { count: 0, error: null } }).cliente, USER)).toBe(0);
    expect(await contarUsosHoy(clienteFalso({ lanza: true }).cliente, USER)).toBeNull();
  });
});

describe("registrarUsoIA", () => {
  it("apunta un uso de la persona", async () => {
    const { cliente, llamadas } = clienteFalso({});
    expect(await registrarUsoIA(cliente, USER)).toBe(true);
    expect(llamadas.insert).toEqual([{ user_id: USER }]);
  });

  it("devuelve false si la base de datos lo rechaza (p. ej., límite en la política)", async () => {
    const { cliente } = clienteFalso({ insercion: { error: { code: "42501" } } });
    expect(await registrarUsoIA(cliente, USER)).toBe(false);
  });

  it("límite: fallo de red", async () => {
    expect(await registrarUsoIA(clienteFalso({ lanza: true }).cliente, USER)).toBe(false);
  });
});

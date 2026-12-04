import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PromptIA } from "@/lib/ia/prompts";
import { TELEFONO_OMITIDO, CORREO_OMITIDO } from "@/lib/ia/prompts";
import { MENSAJE_IA_NO_DISPONIBLE } from "@/lib/ia/errores";

// Supabase, Next y la IA simulados: nunca se llama a los servicios reales.
const USUARIO = "22222222-2222-4222-8222-222222222222";

type Operacion = { tabla: string; tipo: "select" | "insert" | "update" | "upsert" | "delete"; valores?: unknown };

const sim = vi.hoisted(() => ({
  usuario: null as { id: string } | null,
  operaciones: [] as Operacion[],
  filtros: [] as [string, string, unknown][],
  /** Respuesta de cada lectura por tabla. */
  lecturas: {} as Record<string, { data: unknown; error: unknown }>,
  /** Error de las escrituras por tabla (null = van bien). */
  erroresEscritura: {} as Record<string, unknown>,
  revalidadas: [] as string[],
  respuestaIA: { ok: true, texto: "{}" } as { ok: true; texto: string } | { ok: false; motivo: "error" },
  prompts: [] as PromptIA[],
  usosRegistrados: 0,
}));

class Redireccion extends Error {
  constructor(public destino: string) {
    super(`redirect:${destino}`);
  }
}

vi.mock("next/navigation", () => ({
  redirect: (destino: string) => {
    throw new Redireccion(destino);
  },
}));

vi.mock("next/cache", () => ({
  revalidatePath: (ruta: string) => {
    sim.revalidadas.push(ruta);
  },
}));

vi.mock("@/lib/ia/cliente", () => ({
  dependenciasIA: () => ({
    contarUsosHoy: async () => 0,
    registrarUso: async () => {
      sim.usosRegistrados++;
      return true;
    },
    iaConfigurada: () => true,
    llamar: async (prompt: PromptIA) => {
      sim.prompts.push(prompt);
      return sim.respuestaIA;
    },
  }),
}));

vi.mock("@/lib/supabase/server", () => ({
  obtenerSesion: async () => ({
    user: sim.usuario,
    supabase: {
      from(tabla: string) {
        let tipo: Operacion["tipo"] = "select";
        const resultado = () =>
          tipo === "select"
            ? (sim.lecturas[tabla] ?? { data: null, error: null })
            : { data: null, error: sim.erroresEscritura[tabla] ?? null };
        const consulta = {
          select() {
            sim.operaciones.push({ tabla, tipo: "select" });
            return consulta;
          },
          insert(valores: unknown) {
            tipo = "insert";
            sim.operaciones.push({ tabla, tipo, valores });
            return consulta;
          },
          update(valores: unknown) {
            tipo = "update";
            sim.operaciones.push({ tabla, tipo, valores });
            return consulta;
          },
          upsert(valores: unknown) {
            tipo = "upsert";
            sim.operaciones.push({ tabla, tipo, valores });
            return consulta;
          },
          delete() {
            tipo = "delete";
            sim.operaciones.push({ tabla, tipo });
            return consulta;
          },
          eq(columna: string, valor: unknown) {
            sim.filtros.push([tabla, columna, valor]);
            return consulta;
          },
          overrideTypes: () => consulta,
          maybeSingle: async () => resultado(),
          then(resolver: (valor: unknown) => unknown, rechazar?: (motivo: unknown) => unknown) {
            return Promise.resolve(resultado()).then(resolver, rechazar);
          },
        };
        return consulta;
      },
    },
  }),
}));

const { proponerImportacion, guardarImportacion } = await import("./actions");

/** Escrituras hechas en la base de datos (todo lo que no es leer). */
const escrituras = () => sim.operaciones.filter((o) => o.tipo !== "select");

async function ejecutar<T>(accion: () => Promise<T>) {
  try {
    return { estado: await accion(), destino: null };
  } catch (e) {
    if (e instanceof Redireccion) return { estado: null, destino: e.destino };
    throw e;
  }
}

const CV =
  "Ana Prueba\nTeléfono: +34 600 000 000 · ana@ejemplo.com\nlinkedin.com/in/ana\n" +
  "Desarrolladora web en Acme (2021-09 – actualidad). Grado en Informática 2015-2019.";

const RESPUESTA = {
  p: { n: "Ana Prueba", t: "Desarrolladora web", li: "https://linkedin.com/in/ana" },
  e: [
    { ti: "experiencia", t: "Desarrolladora web", en: "Acme", i: "2021-09", ac: true, k: ["Web"] },
    { ti: "formacion", t: "Grado en Informática", i: "2015", f: "2019" },
  ],
};

function formularioTexto(texto: string | null): FormData {
  const fd = new FormData();
  if (texto !== null) fd.set("texto", texto);
  return fd;
}

const elemento = {
  tipo: "experiencia",
  titulo: "Desarrolladora web",
  entidad: "Acme",
  fecha_inicio: "2021-09",
  fecha_fin: "",
  descripcion: "",
  enlace: "",
  etiquetas: "Web",
};

beforeEach(() => {
  sim.usuario = { id: USUARIO };
  sim.operaciones = [];
  sim.filtros = [];
  sim.lecturas = {
    perfiles: { data: { nombre: "Ana", titular: null, resumen: null, linkedin: null, github: null, portfolio: null }, error: null },
    elementos: { data: [{ tipo: "formacion", titulo: "grado en informática", entidad: null }], error: null },
  };
  sim.erroresEscritura = {};
  sim.revalidadas = [];
  sim.respuestaIA = { ok: true, texto: JSON.stringify(RESPUESTA) };
  sim.prompts = [];
  sim.usosRegistrados = 0;
});

describe("proponerImportacion", () => {
  it("devuelve la propuesta para revisar sin escribir nada en la base de datos", async () => {
    const { estado } = await ejecutar(() => proponerImportacion({}, formularioTexto(CV)));
    expect(estado?.error).toBeUndefined();
    expect(estado?.n).toBe(1);
    // Antes de «Guardar seleccionados» no se escribe nada (el uso de la IA va por su cuenta).
    expect(escrituras()).toEqual([]);
    expect(sim.usosRegistrados).toBe(1);

    const revision = estado?.revision;
    expect(revision?.perfil.map((c) => [c.campo, c.marcado])).toEqual([
      ["nombre", false],
      ["titular", true],
      ["linkedin", true],
    ]);
    expect(revision?.grupos.map((g) => g.elementos.map((e) => [e.titulo, e.parecido, e.marcado]))).toEqual([
      [["Desarrolladora web", false, true]],
      [["Grado en Informática", true, false]],
    ]);
  });

  it("manda a la IA el texto sin teléfono ni correo", async () => {
    await ejecutar(() => proponerImportacion({}, formularioTexto(CV)));
    expect(sim.prompts).toHaveLength(1);
    const enviado = sim.prompts[0].usuario;
    expect(enviado).not.toContain("600 000 000");
    expect(enviado).not.toContain("ana@ejemplo.com");
    expect(enviado).toContain(TELEFONO_OMITIDO);
    expect(enviado).toContain(CORREO_OMITIDO);
    expect(enviado).toContain("2015-2019");
  });

  it("con un texto no válido no llama a la IA ni a Supabase", async () => {
    const { estado } = await ejecutar(() => proponerImportacion({}, formularioTexto("corto")));
    expect(estado?.error).toBe("Revisa el texto del CV.");
    expect(estado?.errores?.texto).toBeDefined();
    expect(sim.prompts).toEqual([]);
    expect(sim.operaciones).toEqual([]);
  });

  it("sin sesión lleva a /login sin llamar a la IA", async () => {
    sim.usuario = null;
    const r = await ejecutar(() => proponerImportacion({}, formularioTexto(CV)));
    expect(r.destino).toBe("/login");
    expect(sim.prompts).toEqual([]);
  });

  it("si la IA falla muestra un error amable y conserva la propuesta anterior (caso límite)", async () => {
    sim.respuestaIA = { ok: false, motivo: "error" };
    const previo = { revision: { perfil: [], grupos: [] }, n: 3 };
    const { estado } = await ejecutar(() => proponerImportacion(previo, formularioTexto(CV)));
    expect(estado).toEqual({ ...previo, error: MENSAJE_IA_NO_DISPONIBLE });
    expect(escrituras()).toEqual([]);
  });

  it("si no puede leer la información de la persona no llama a la IA", async () => {
    sim.lecturas.elementos = { data: null, error: { message: "permission denied" } };
    const { estado } = await ejecutar(() => proponerImportacion({}, formularioTexto(CV)));
    expect(estado?.error).toBe("No hemos podido cargar tu información. Inténtalo de nuevo en un momento.");
    expect(sim.prompts).toEqual([]);
  });
});

describe("guardarImportacion", () => {
  function formularioGuardar(opciones: { elementos?: unknown[]; perfil?: Record<string, string> }) {
    const fd = new FormData();
    for (const e of opciones.elementos ?? []) fd.append("elemento", JSON.stringify(e));
    for (const [campo, valor] of Object.entries(opciones.perfil ?? {})) fd.set(`perfil_${campo}`, valor);
    // Un user_id en el formulario no se usa nunca.
    fd.set("user_id", "33333333-3333-4333-8333-333333333333");
    return fd;
  }

  it("inserta solo los elementos marcados con el user_id de la sesión", async () => {
    const otro = { ...elemento, tipo: "aptitud", titulo: "Inglés B2", entidad: "", fecha_inicio: "" };
    const { estado } = await ejecutar(() =>
      guardarImportacion({}, formularioGuardar({ elementos: [elemento, otro] })),
    );
    expect(estado).toEqual({
      ok: true,
      mensaje: "Se han guardado 2 elementos en tu trayectoria.",
      error: undefined,
    });
    expect(escrituras()).toEqual([
      {
        tabla: "elementos",
        tipo: "insert",
        valores: [
          {
            tipo: "experiencia",
            titulo: "Desarrolladora web",
            entidad: "Acme",
            fecha_inicio: "2021-09-01",
            fecha_fin: null,
            descripcion: null,
            enlace: null,
            etiquetas: ["Web"],
            user_id: USUARIO,
          },
          {
            tipo: "aptitud",
            titulo: "Inglés B2",
            entidad: null,
            fecha_inicio: null,
            fecha_fin: null,
            descripcion: null,
            enlace: null,
            etiquetas: ["Web"],
            user_id: USUARIO,
          },
        ],
      },
    ]);
    expect(sim.revalidadas).toContain("/informacion");
  });

  it("si no se marca nada da un error y no escribe nada", async () => {
    const { estado } = await ejecutar(() => guardarImportacion({}, formularioGuardar({})));
    expect(estado).toEqual({ error: "Marca al menos un elemento o un dato del perfil para guardarlo." });
    expect(sim.operaciones).toEqual([]);
  });

  it("vuelve a validar: un elemento manipulado no guarda nada", async () => {
    const { estado } = await ejecutar(() =>
      guardarImportacion(
        {},
        formularioGuardar({ elementos: [elemento, { ...elemento, tipo: "hobby" }] }),
      ),
    );
    expect(estado?.error).toBe(
      "Algún elemento marcado no es válido. Vuelve a pedir la propuesta e inténtalo de nuevo.",
    );
    expect(sim.operaciones).toEqual([]);
  });

  it("sin sesión lleva a /login sin escribir nada", async () => {
    sim.usuario = null;
    const r = await ejecutar(() => guardarImportacion({}, formularioGuardar({ elementos: [elemento] })));
    expect(r.destino).toBe("/login");
    expect(escrituras()).toEqual([]);
  });

  it("actualiza solo los campos del perfil marcados si ya hay perfil", async () => {
    sim.lecturas.perfiles = { data: { user_id: USUARIO }, error: null };
    const { estado } = await ejecutar(() =>
      guardarImportacion({}, formularioGuardar({ perfil: { titular: "Desarrolladora web" } })),
    );
    expect(estado?.mensaje).toBe("Se han guardado los datos marcados de tu perfil.");
    expect(escrituras()).toEqual([
      { tabla: "perfiles", tipo: "update", valores: { titular: "Desarrolladora web" } },
    ]);
    expect(sim.filtros).toContainEqual(["perfiles", "user_id", USUARIO]);
  });

  it("crea el perfil si no existe y se ha marcado el nombre", async () => {
    sim.lecturas.perfiles = { data: null, error: null };
    await ejecutar(() =>
      guardarImportacion({}, formularioGuardar({ perfil: { nombre: "Ana Prueba", github: "github.com/ana" } })),
    );
    expect(escrituras()).toEqual([
      {
        tabla: "perfiles",
        tipo: "insert",
        valores: { nombre: "Ana Prueba", github: "https://github.com/ana", user_id: USUARIO },
      },
    ]);
  });

  it("sin perfil y sin nombre marcado no guarda nada, tampoco los elementos (caso límite)", async () => {
    sim.lecturas.perfiles = { data: null, error: null };
    const { estado } = await ejecutar(() =>
      guardarImportacion({}, formularioGuardar({ elementos: [elemento], perfil: { titular: "Algo" } })),
    );
    expect(estado?.error).toContain("marca también el nombre");
    expect(escrituras()).toEqual([]);
  });

  it("si Supabase falla muestra un mensaje propio, no el de Supabase", async () => {
    sim.erroresEscritura.elementos = { message: "new row violates row-level security policy" };
    const { estado } = await ejecutar(() => guardarImportacion({}, formularioGuardar({ elementos: [elemento] })));
    expect(estado).toEqual({
      error: "No hemos podido guardar lo marcado. Inténtalo de nuevo en un momento.",
    });
  });

  it("si los elementos se guardan pero el perfil no, lo dice sin volver a ofrecer la propuesta", async () => {
    sim.lecturas.perfiles = { data: { user_id: USUARIO }, error: null };
    sim.erroresEscritura.perfiles = { message: "boom" };
    const { estado } = await ejecutar(() =>
      guardarImportacion({}, formularioGuardar({ elementos: [elemento], perfil: { titular: "Algo" } })),
    );
    expect(estado).toEqual({
      ok: true,
      mensaje: "Se ha guardado 1 elemento en tu trayectoria.",
      error: "No hemos podido actualizar tu perfil. Revísalo en «Mi información».",
    });
  });
});

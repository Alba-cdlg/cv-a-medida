import { beforeEach, describe, expect, it, vi } from "vitest";
import { VERSION_NO_ENCONTRADA } from "@/lib/versiones";

// Supabase y Next simulados: nunca se llama al servicio real.
const ID = "11111111-1111-4111-8111-111111111111";
const USUARIO = "22222222-2222-4222-8222-222222222222";

type Filtro = [columna: string, valor: unknown];

const sim = vi.hoisted(() => ({
  usuario: null as { id: string } | null,
  respuesta: { data: null, error: null } as { data: { id: string }[] | null; error: unknown },
  tabla: "",
  borrado: false,
  filtros: [] as [string, unknown][],
  revalidadas: [] as string[],
}));

/** `redirect` de Next corta la ejecución lanzando; aquí se simula igual. */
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

vi.mock("@/lib/supabase/server", () => ({
  obtenerSesion: async () => {
    const consulta = {
      delete() {
        sim.borrado = true;
        return consulta;
      },
      eq(columna: string, valor: unknown) {
        sim.filtros.push([columna, valor] satisfies Filtro);
        return consulta;
      },
      select: async () => sim.respuesta,
    };
    return {
      user: sim.usuario,
      supabase: {
        from(tabla: string) {
          sim.tabla = tabla;
          return consulta;
        },
      },
    };
  },
}));

const { borrarVersion } = await import("./actions");

function formulario(id: string | null): FormData {
  const fd = new FormData();
  if (id !== null) fd.set("id", id);
  return fd;
}

/** Ejecuta la acción y devuelve su estado o, si redirige, el destino. */
async function ejecutar(fd: FormData) {
  try {
    return { estado: await borrarVersion({}, fd), destino: null };
  } catch (e) {
    if (e instanceof Redireccion) return { estado: null, destino: e.destino };
    throw e;
  }
}

beforeEach(() => {
  sim.usuario = { id: USUARIO };
  sim.respuesta = { data: [{ id: ID }], error: null };
  sim.tabla = "";
  sim.borrado = false;
  sim.filtros = [];
  sim.revalidadas = [];
});

describe("borrarVersion", () => {
  it("borra la versión propia y vuelve al listado con el aviso", async () => {
    const r = await ejecutar(formulario(ID));
    expect(r.destino).toBe("/versiones?aviso=borrada");
    expect(sim.tabla).toBe("versiones");
    expect(sim.borrado).toBe(true);
    // Filtra por el id y por el usuario de la sesión, nunca por uno del formulario.
    expect(sim.filtros).toEqual([
      ["id", ID],
      ["user_id", USUARIO],
    ]);
    expect(sim.revalidadas).toContain("/versiones");
  });

  it("rechaza un id que no es un UUID sin llamar a Supabase", async () => {
    const r = await ejecutar(formulario("no-es-un-id"));
    expect(r.estado).toEqual({ error: VERSION_NO_ENCONTRADA });
    expect(sim.borrado).toBe(false);
  });

  it("rechaza un formulario sin id (caso límite)", async () => {
    const r = await ejecutar(formulario(null));
    expect(r.estado).toEqual({ error: VERSION_NO_ENCONTRADA });
    expect(sim.borrado).toBe(false);
  });

  it("sin sesión lleva a /login sin borrar nada", async () => {
    sim.usuario = null;
    const r = await ejecutar(formulario(ID));
    expect(r.destino).toBe("/login");
    expect(sim.borrado).toBe(false);
  });

  it("si no borra ninguna fila (inexistente o de otra cuenta) lo dice y no redirige", async () => {
    sim.respuesta = { data: [], error: null };
    const r = await ejecutar(formulario(ID));
    expect(r.estado).toEqual({ error: VERSION_NO_ENCONTRADA });
    expect(sim.revalidadas).toEqual([]);
  });

  it("si Supabase falla muestra un mensaje propio, no el de Supabase", async () => {
    sim.respuesta = { data: null, error: { message: "permission denied for table versiones" } };
    const r = await ejecutar(formulario(ID));
    expect(r.estado).toEqual({
      error: "No hemos podido borrar la versión. Inténtalo de nuevo en un momento.",
    });
  });
});

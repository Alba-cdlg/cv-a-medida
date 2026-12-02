import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import type { CookieOptions } from "@supabase/ssr";

// Supabase simulado: nunca se llama al servicio real.
type CookieDeSesion = { name: string; value: string; options: CookieOptions };
type LlamadaSetAll = { cookies: CookieDeSesion[]; headers: Record<string, string> };

const simulacion = vi.hoisted(() => ({
  usuario: null as { id: string } | null,
  llamadasSetAll: [] as LlamadaSetAll[],
}));

vi.mock("@/lib/supabase/env", () => ({
  supabaseEnv: () => ({ url: "http://localhost:54321", key: "clave-de-prueba" }),
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: (
    _url: string,
    _key: string,
    opciones: {
      cookies: {
        setAll: (cookies: CookieDeSesion[], headers: Record<string, string>) => void;
      };
    },
  ) => ({
    auth: {
      getUser: async () => {
        simulacion.llamadasSetAll.forEach(({ cookies, headers }) =>
          opciones.cookies.setAll(cookies, headers),
        );
        return { data: { user: simulacion.usuario } };
      },
    },
  }),
}));

const { middleware } = await import("./middleware");

const CABECERAS_ANTICACHE = {
  "cache-control": "private, no-cache, no-store, must-revalidate, max-age=0",
  expires: "0",
  pragma: "no-cache",
};

const opciones: CookieOptions = { path: "/", httpOnly: true, sameSite: "lax" };

function peticion(ruta: string) {
  return new NextRequest(new URL(ruta, "http://localhost:3000"));
}

function destino(respuesta: Response) {
  const location = respuesta.headers.get("location");
  return location ? new URL(location).pathname : null;
}

beforeEach(() => {
  simulacion.usuario = null;
  simulacion.llamadasSetAll = [];
});

describe("middleware: redirecciones", () => {
  it("sin sesión, /panel redirige a /login", async () => {
    const respuesta = await middleware(peticion("/panel"));
    expect(respuesta.status).toBe(307);
    expect(destino(respuesta)).toBe("/login");
  });

  it("sin sesión, una subruta privada también redirige a /login", async () => {
    const respuesta = await middleware(peticion("/versiones/abc"));
    expect(destino(respuesta)).toBe("/login");
  });

  it("sin sesión, /informacion redirige a /login", async () => {
    const respuesta = await middleware(peticion("/informacion"));
    expect(respuesta.status).toBe(307);
    expect(destino(respuesta)).toBe("/login");
  });

  it("con sesión, /informacion se muestra sin redirigir", async () => {
    simulacion.usuario = { id: "u1" };
    const respuesta = await middleware(peticion("/informacion"));
    expect(destino(respuesta)).toBeNull();
  });

  it("sin sesión, editar o borrar un elemento (/informacion/elementos/...) redirige a /login", async () => {
    for (const ruta of [
      "/informacion/elementos/3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b",
      "/informacion/elementos/3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b/borrar",
    ]) {
      expect(destino(await middleware(peticion(ruta)))).toBe("/login");
    }
  });

  it("con sesión, la página de editar un elemento se muestra sin redirigir", async () => {
    simulacion.usuario = { id: "u1" };
    const respuesta = await middleware(peticion("/informacion/elementos/3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b"));
    expect(destino(respuesta)).toBeNull();
  });

  it("sin sesión, una ruta que solo empieza igual (/informacionx) no se trata como privada", async () => {
    const respuesta = await middleware(peticion("/informacionx"));
    expect(destino(respuesta)).toBeNull();
  });

  it("sin sesión, /login se muestra sin redirigir", async () => {
    const respuesta = await middleware(peticion("/login"));
    expect(destino(respuesta)).toBeNull();
  });

  it("con sesión, /login redirige a /panel", async () => {
    simulacion.usuario = { id: "u1" };
    const respuesta = await middleware(peticion("/login"));
    expect(respuesta.status).toBe(307);
    expect(destino(respuesta)).toBe("/panel");
  });

  it("con sesión, /panel se muestra sin redirigir", async () => {
    simulacion.usuario = { id: "u1" };
    const respuesta = await middleware(peticion("/panel"));
    expect(destino(respuesta)).toBeNull();
  });
});

describe("middleware: cookies renovadas y cabeceras anti-caché", () => {
  it("con sesión, la redirección de /login a /panel conserva cookies y cabeceras", async () => {
    simulacion.usuario = { id: "u1" };
    simulacion.llamadasSetAll = [
      { cookies: [{ name: "sb-token", value: "nuevo", options: opciones }], headers: CABECERAS_ANTICACHE },
    ];
    const respuesta = await middleware(peticion("/login"));
    expect(destino(respuesta)).toBe("/panel");
    expect(respuesta.cookies.get("sb-token")?.value).toBe("nuevo");
    expect(respuesta.headers.get("cache-control")).toBe(CABECERAS_ANTICACHE["cache-control"]);
    expect(respuesta.headers.get("pragma")).toBe("no-cache");
  });

  it("sin sesión, la redirección a /login lleva las cookies borradas por Supabase", async () => {
    simulacion.llamadasSetAll = [
      {
        cookies: [{ name: "sb-token", value: "", options: { ...opciones, maxAge: 0 } }],
        headers: CABECERAS_ANTICACHE,
      },
    ];
    const respuesta = await middleware(peticion("/panel"));
    expect(destino(respuesta)).toBe("/login");
    expect(respuesta.cookies.get("sb-token")?.value).toBe("");
    expect(respuesta.headers.get("set-cookie")).toContain("Max-Age=0");
    expect(respuesta.headers.get("expires")).toBe("0");
  });

  it("varias llamadas a setAll: conserva las cabeceras de la primera y todas las cookies", async () => {
    simulacion.usuario = { id: "u1" };
    simulacion.llamadasSetAll = [
      { cookies: [{ name: "sb-token.0", value: "a", options: opciones }], headers: CABECERAS_ANTICACHE },
      { cookies: [{ name: "sb-token.1", value: "b", options: opciones }], headers: {} },
    ];
    for (const ruta of ["/login", "/panel"]) {
      const respuesta = await middleware(peticion(ruta));
      expect(respuesta.cookies.get("sb-token.0")?.value).toBe("a");
      expect(respuesta.cookies.get("sb-token.1")?.value).toBe("b");
      expect(respuesta.headers.get("cache-control")).toBe(CABECERAS_ANTICACHE["cache-control"]);
    }
  });

  it("si una cookie se escribe dos veces, gana el último valor", async () => {
    simulacion.usuario = { id: "u1" };
    simulacion.llamadasSetAll = [
      { cookies: [{ name: "sb-token", value: "viejo", options: opciones }], headers: CABECERAS_ANTICACHE },
      { cookies: [{ name: "sb-token", value: "nuevo", options: opciones }], headers: {} },
    ];
    const respuesta = await middleware(peticion("/panel"));
    expect(respuesta.cookies.get("sb-token")?.value).toBe("nuevo");
  });

  it("sin llamadas a setAll, no añade cookies ni cabeceras anti-caché", async () => {
    simulacion.usuario = { id: "u1" };
    const respuesta = await middleware(peticion("/login"));
    expect(respuesta.cookies.getAll()).toHaveLength(0);
    expect(respuesta.headers.get("cache-control")).toBeNull();
  });
});

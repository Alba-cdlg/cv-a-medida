import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseEnv } from "@/lib/supabase/env";

const RUTAS_PRIVADAS = ["/panel", "/informacion", "/versiones", "/candidaturas"];
const RUTAS_ACCESO = ["/login", "/registro"];

type CookieDeSesion = { name: string; value: string; options: CookieOptions };

export async function middleware(request: NextRequest) {
  // Todo lo que Supabase pide escribir en la respuesta durante esta petición. Se acumula
  // porque `setAll` puede llamarse varias veces y desde @supabase/ssr 0.12.6 las cabeceras
  // anti-caché solo llegan en la primera llamada.
  const cookiesDeSesion = new Map<string, CookieDeSesion>();
  const cabecerasDeSesion = new Map<string, string>();

  // Copia las cookies renovadas y las cabeceras anti-caché en cualquier respuesta
  // (la normal o una redirección), para no perder la sesión renovada.
  function conSesion<T extends NextResponse>(respuesta: T): T {
    cookiesDeSesion.forEach(({ name, value, options }) =>
      respuesta.cookies.set(name, value, options),
    );
    cabecerasDeSesion.forEach((valor, nombre) => respuesta.headers.set(nombre, valor));
    return respuesta;
  }

  const { url, key } = supabaseEnv();

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach((cookie) => {
          request.cookies.set(cookie.name, cookie.value);
          cookiesDeSesion.set(cookie.name, cookie);
        });
        // Cabeceras anti-caché para que ninguna CDN sirva la sesión de una persona a otra.
        Object.entries(headers).forEach(([nombre, valor]) => cabecerasDeSesion.set(nombre, valor));
      },
    },
  });

  // Refresca la sesión si ha caducado. No poner código entre crear el cliente y esta línea.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const ruta = request.nextUrl.pathname;
  const esPrivada = RUTAS_PRIVADAS.some((r) => ruta === r || ruta.startsWith(`${r}/`));
  // Con sesión iniciada, la portada y las páginas de acceso llevan directamente al panel.
  const esAcceso = ruta === "/" || RUTAS_ACCESO.includes(ruta);

  if (!user && esPrivada) {
    const destino = request.nextUrl.clone();
    destino.pathname = "/login";
    return conSesion(NextResponse.redirect(destino));
  }

  if (user && esAcceso) {
    const destino = request.nextUrl.clone();
    destino.pathname = "/panel";
    return conSesion(NextResponse.redirect(destino));
  }

  // Se crea al final para que lleve las cookies de la petición ya actualizadas.
  return conSesion(NextResponse.next({ request }));
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};

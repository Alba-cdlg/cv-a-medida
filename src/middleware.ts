import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseEnv } from "@/lib/supabase/env";

const RUTAS_PRIVADAS = ["/panel", "/informacion", "/versiones", "/candidaturas"];
const RUTAS_ACCESO = ["/login", "/registro"];

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });
  const { url, key } = supabaseEnv();

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
        // Cabeceras anti-caché que manda @supabase/ssr (>= 0.10) al escribir cookies de sesión,
        // para que ninguna CDN sirva la sesión de una persona a otra.
        Object.entries(headers).forEach(([nombre, valor]) => response.headers.set(nombre, valor));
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
    return NextResponse.redirect(destino);
  }

  if (user && esAcceso) {
    const destino = request.nextUrl.clone();
    destino.pathname = "/panel";
    return NextResponse.redirect(destino);
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};

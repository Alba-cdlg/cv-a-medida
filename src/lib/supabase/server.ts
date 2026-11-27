import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { supabaseEnv } from "./env";

/** Cliente de Supabase para componentes de servidor y Server Actions. */
export async function crearClienteSupabase() {
  const cookieStore = await cookies();
  const { url, key } = supabaseEnv();

  return createServerClient(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Desde un componente de servidor no se pueden escribir cookies;
          // el middleware ya se encarga de refrescar la sesión.
        }
      },
    },
  });
}

/** Devuelve el cliente y el usuario actual (o null si no hay sesión). */
export async function obtenerSesion() {
  const supabase = await crearClienteSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}

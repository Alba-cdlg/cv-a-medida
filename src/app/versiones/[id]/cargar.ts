import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { obtenerSesion } from "@/lib/supabase/server";
import type { CandidaturaDeVersion } from "@/lib/candidaturas";
import type { ElementoCv, PerfilCv, VersionCv } from "@/lib/cv";
import { esUuid } from "@/lib/validation";

export type DatosCv =
  | { ok: true; version: VersionCv; perfil: PerfilCv | null; elementos: ElementoCv[] }
  | { ok: false };

/**
 * Carga una versión de la persona con sesión, su perfil y los elementos incluidos. Sin
 * sesión lleva a `/login`. Filtra por el id de la persona además de la RLS. Si el id no es válido o la versión no existe
 * (o es de otra cuenta), muestra la página 404. Devuelve `{ ok: false }` si falla alguna
 * consulta. Va envuelta en `cache` para que la página y sus metadatos consulten una vez.
 */
export const cargarCv = cache(async (id: string): Promise<DatosCv> => {
  const { supabase, user } = await obtenerSesion();
  if (!user) redirect("/login");
  if (!esUuid(id)) notFound();
  const userId = user.id;

  const [version, perfil] = await Promise.all([
    supabase
      .from("versiones")
      .select("id, nombre, plantilla, titular, resumen, elementos")
      .eq("id", id)
      .eq("user_id", userId)
      .maybeSingle<VersionCv>(),
    supabase
      .from("perfiles")
      .select("nombre, titular, correo_contacto, telefono, ubicacion, resumen, linkedin, github, portfolio")
      .eq("user_id", userId)
      .maybeSingle<PerfilCv>(),
  ]);
  if (version.error || perfil.error) return { ok: false };
  if (!version.data) notFound();

  if (version.data.elementos.length === 0) {
    return { ok: true, version: version.data, perfil: perfil.data, elementos: [] };
  }
  const elementos = await supabase
    .from("elementos")
    .select("id, tipo, titulo, entidad, fecha_inicio, fecha_fin, descripcion, enlace")
    .eq("user_id", userId)
    .in("id", version.data.elementos)
    .overrideTypes<ElementoCv[], { merge: false }>();
  if (elementos.error) return { ok: false };

  return { ok: true, version: version.data, perfil: perfil.data, elementos: elementos.data ?? [] };
});

/**
 * Candidaturas de la persona con sesión vinculadas a la versión `id` (las más recientes
 * primero). Filtra por la versión y por el id de la persona además de la RLS. Devuelve `null`
 * si falla la consulta, para que la vista del CV siga funcionando y la página avise.
 */
export async function cargarCandidaturasDeVersion(
  id: string,
): Promise<CandidaturaDeVersion[] | null> {
  const { supabase, user } = await obtenerSesion();
  if (!user) redirect("/login");
  if (!esUuid(id)) notFound();

  const { data, error } = await supabase
    .from("candidaturas")
    .select("id, empresa, puesto, estado")
    .eq("version_id", id)
    .eq("user_id", user.id)
    .order("fecha", { ascending: false })
    .overrideTypes<CandidaturaDeVersion[], { merge: false }>();
  if (error) return null;
  return data ?? [];
}

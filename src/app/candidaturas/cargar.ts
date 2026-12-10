import { notFound } from "next/navigation";
import type { obtenerSesion } from "@/lib/supabase/server";
import type { Candidatura } from "@/lib/tipos";
import { esUuid } from "@/lib/validation";

type Supabase = Awaited<ReturnType<typeof obtenerSesion>>["supabase"];

export type CandidaturaEditable = Omit<Candidatura, "user_id" | "creado_en" | "actualizado_en">;

/**
 * Carga una candidatura de la persona para las páginas de editar y borrar. Filtra por id y
 * por el id de la persona con sesión (además de la RLS). Si el id no es válido o no existe
 * (o es de otra cuenta), muestra la página 404. Devuelve `null` si falla la consulta.
 */
export async function cargarCandidaturaPropia(
  supabase: Supabase,
  userId: string,
  id: string,
): Promise<CandidaturaEditable | null> {
  if (!esUuid(id)) notFound();
  const { data, error } = await supabase
    .from("candidaturas")
    .select("id, empresa, puesto, enlace, fecha, estado, version_id, notas")
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle<CandidaturaEditable>();
  if (error) return null;
  if (!data) notFound();
  return data;
}

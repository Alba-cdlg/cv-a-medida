import { notFound } from "next/navigation";
import type { obtenerSesion } from "@/lib/supabase/server";
import type { Elemento } from "@/lib/tipos";
import { esUuid } from "@/lib/validation";

type Supabase = Awaited<ReturnType<typeof obtenerSesion>>["supabase"];

export type ElementoEditable = Omit<Elemento, "user_id" | "creado_en" | "actualizado_en">;

/**
 * Carga un elemento de la persona para las páginas de editar y borrar. Filtra por id y por
 * el id de la persona con sesión (además de la RLS). Si el id no es válido o el elemento no
 * existe (o es de otra cuenta), muestra la página 404. Devuelve `null` si falla la consulta.
 */
export async function cargarElementoPropio(
  supabase: Supabase,
  userId: string,
  id: string,
): Promise<ElementoEditable | null> {
  if (!esUuid(id)) notFound();
  const { data, error } = await supabase
    .from("elementos")
    .select("id, tipo, titulo, entidad, fecha_inicio, fecha_fin, descripcion, enlace, etiquetas")
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle<ElementoEditable>();
  if (error) return null;
  if (!data) notFound();
  return data;
}

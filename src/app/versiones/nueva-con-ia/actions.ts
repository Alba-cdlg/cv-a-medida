"use server";

import { redirect } from "next/navigation";
import { dependenciasIA } from "@/lib/ia/cliente";
import { datosPersonaParaIA, promptAdaptarOferta, type DatosPersonaIA } from "@/lib/ia/prompts";
import { validarPropuestaVersion } from "@/lib/ia/respuestas";
import { pedirPropuestaIA } from "@/lib/ia/servicio";
import { obtenerSesion } from "@/lib/supabase/server";
import type { EstadoPropuestaOferta, Perfil } from "@/lib/tipos";
import { validarOferta } from "@/lib/validation";

type PerfilParaIA = Pick<Perfil, "titular" | "resumen">;
type ElementoParaIA = DatosPersonaIA["elementos"][number];

/**
 * Pide a la IA una propuesta de versión adaptada a la oferta pegada. No guarda nada: la
 * propuesta vuelve al formulario para que la persona la revise y pulse «Guardar versión».
 * Si algo falla, se mantiene la propuesta anterior (si la había) para no perder lo editado.
 */
export async function proponerVersion(
  previo: EstadoPropuestaOferta,
  formData: FormData,
): Promise<EstadoPropuestaOferta> {
  const anterior = { propuesta: previo.propuesta, n: previo.n };

  const r = validarOferta(formData.get("oferta"));
  if (!r.ok) return { ...anterior, error: "Revisa el texto de la oferta.", errores: r.errores };

  const { supabase, user } = await obtenerSesion();
  if (!user) redirect("/login");

  // Solo se leen las columnas que pueden ir a la IA: nunca teléfono ni dirección.
  const [perfil, elementos] = await Promise.all([
    supabase
      .from("perfiles")
      .select("titular, resumen")
      .eq("user_id", user.id)
      .maybeSingle<PerfilParaIA>(),
    supabase
      .from("elementos")
      .select("id, tipo, titulo, entidad, fecha_inicio, fecha_fin, descripcion, etiquetas")
      .eq("user_id", user.id)
      .overrideTypes<ElementoParaIA[], { merge: false }>(),
  ]);
  if (perfil.error || elementos.error) {
    return {
      ...anterior,
      error: "No hemos podido cargar tu información. Inténtalo de nuevo en un momento.",
    };
  }
  if ((elementos.data ?? []).length === 0) {
    return {
      ...anterior,
      error: "Para adaptar tu CV primero necesitas elementos en «Mi información».",
    };
  }

  const datosPersona = datosPersonaParaIA(perfil.data, elementos.data ?? []);
  const resultado = await pedirPropuestaIA(
    promptAdaptarOferta(datosPersona, r.datos),
    (json) => validarPropuestaVersion(json, { datosPersona, oferta: r.datos }),
    dependenciasIA(supabase, user.id),
  );
  if (!resultado.ok) return { ...anterior, error: resultado.error };

  return {
    propuesta: resultado.datos,
    n: (previo.n ?? 0) + 1,
    mensaje: "La IA ha preparado una propuesta. Revísala abajo antes de guardarla.",
  };
}

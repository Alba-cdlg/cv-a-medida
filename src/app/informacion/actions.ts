"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { obtenerSesion } from "@/lib/supabase/server";
import type { EstadoFormulario } from "@/lib/tipos";
import { texto, validarPerfil, type DatosPerfil } from "@/lib/validation";

const CAMPOS: (keyof DatosPerfil)[] = [
  "nombre",
  "titular",
  "correo_contacto",
  "telefono",
  "ubicacion",
  "resumen",
  "linkedin",
  "github",
  "portfolio",
];

export async function guardarPerfil(
  _previo: EstadoFormulario,
  formData: FormData,
): Promise<EstadoFormulario> {
  const valores = Object.fromEntries(CAMPOS.map((c) => [c, texto(formData.get(c))]));
  const r = validarPerfil(Object.fromEntries(CAMPOS.map((c) => [c, formData.get(c)])));
  if (!r.ok) {
    return { error: "Revisa los campos marcados.", errores: r.errores, valores };
  }

  const { supabase, user } = await obtenerSesion();
  if (!user) redirect("/login");

  const { error } = await supabase
    .from("perfiles")
    .upsert(
      { ...r.datos, user_id: user.id, actualizado_en: new Date().toISOString() },
      { onConflict: "user_id" },
    );
  if (error) {
    return { error: "No hemos podido guardar tu perfil. Inténtalo de nuevo en un momento.", valores };
  }

  revalidatePath("/informacion");
  // Se devuelven los datos ya normalizados (por ejemplo, enlaces con https://).
  const guardados = Object.fromEntries(CAMPOS.map((c) => [c, r.datos[c] ?? ""]));
  return { ok: true, mensaje: "Perfil guardado.", valores: guardados };
}

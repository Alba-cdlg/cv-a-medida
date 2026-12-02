"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { valoresFormularioElemento } from "@/lib/elementos";
import { obtenerSesion } from "@/lib/supabase/server";
import type { EstadoFormulario } from "@/lib/tipos";
import {
  esUuid,
  texto,
  validarElemento,
  validarPerfil,
  type DatosElemento,
  type DatosPerfil,
} from "@/lib/validation";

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
    // `actualizado_en` lo pone el trigger `perfiles_actualizado_en` de schema.sql.
    .upsert({ ...r.datos, user_id: user.id }, { onConflict: "user_id" });
  if (error) {
    return { error: "No hemos podido guardar tu perfil. Inténtalo de nuevo en un momento.", valores };
  }

  revalidatePath("/informacion");
  // Se devuelven los datos ya normalizados (por ejemplo, enlaces con https://).
  const guardados = Object.fromEntries(CAMPOS.map((c) => [c, r.datos[c] ?? ""]));
  return { ok: true, mensaje: "Perfil guardado.", valores: guardados };
}

const CAMPOS_ELEMENTO: (keyof DatosElemento)[] = [
  "tipo",
  "titulo",
  "entidad",
  "fecha_inicio",
  "fecha_fin",
  "descripcion",
  "enlace",
  "etiquetas",
];

export async function crearElemento(
  _previo: EstadoFormulario,
  formData: FormData,
): Promise<EstadoFormulario> {
  const valores = Object.fromEntries(CAMPOS_ELEMENTO.map((c) => [c, texto(formData.get(c))]));
  const r = validarElemento(Object.fromEntries(CAMPOS_ELEMENTO.map((c) => [c, formData.get(c)])));
  if (!r.ok) {
    return { error: "Revisa los campos marcados.", errores: r.errores, valores };
  }

  const { supabase, user } = await obtenerSesion();
  if (!user) redirect("/login");

  // El user_id sale siempre de la sesión, nunca del formulario.
  const { error } = await supabase.from("elementos").insert({ ...r.datos, user_id: user.id });
  if (error) {
    return {
      error: "No hemos podido guardar el elemento. Inténtalo de nuevo en un momento.",
      valores,
    };
  }

  revalidatePath("/informacion");
  // Se conserva el tipo elegido para poder añadir varios seguidos del mismo tipo.
  return { ok: true, mensaje: `«${r.datos.titulo}» añadido.`, valores: { tipo: r.datos.tipo } };
}

/** Mensaje fijo cuando el id no es válido o no hay ninguna fila de la persona con ese id. */
const NO_ENCONTRADO = "No hemos encontrado ese elemento en tu trayectoria. Puede que ya se haya borrado.";

export async function actualizarElemento(
  _previo: EstadoFormulario,
  formData: FormData,
): Promise<EstadoFormulario> {
  const valores = Object.fromEntries(CAMPOS_ELEMENTO.map((c) => [c, texto(formData.get(c))]));
  const id = formData.get("id");
  if (!esUuid(id)) return { error: NO_ENCONTRADO, valores };
  const r = validarElemento(Object.fromEntries(CAMPOS_ELEMENTO.map((c) => [c, formData.get(c)])));
  if (!r.ok) {
    return { error: "Revisa los campos marcados.", errores: r.errores, valores };
  }

  const { supabase, user } = await obtenerSesion();
  if (!user) redirect("/login");

  // Se filtra por id y por el user_id de la sesión (nunca del formulario), además de la RLS.
  const { data, error } = await supabase
    .from("elementos")
    .update(r.datos)
    .eq("id", id)
    .eq("user_id", user.id)
    .select("id");
  if (error) {
    return {
      error: "No hemos podido guardar los cambios. Inténtalo de nuevo en un momento.",
      valores,
    };
  }
  if (!data || data.length === 0) return { error: NO_ENCONTRADO, valores };

  revalidatePath("/informacion");
  revalidatePath(`/informacion/elementos/${id}`);
  // Se devuelven los datos ya normalizados (enlace con https://, etiquetas limpias...).
  return { ok: true, mensaje: "Cambios guardados.", valores: valoresFormularioElemento(r.datos) };
}

export async function borrarElemento(
  _previo: EstadoFormulario,
  formData: FormData,
): Promise<EstadoFormulario> {
  const id = formData.get("id");
  if (!esUuid(id)) return { error: NO_ENCONTRADO };

  const { supabase, user } = await obtenerSesion();
  if (!user) redirect("/login");

  const { data, error } = await supabase
    .from("elementos")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id)
    .select("id");
  if (error) {
    return { error: "No hemos podido borrar el elemento. Inténtalo de nuevo en un momento." };
  }
  if (!data || data.length === 0) return { error: NO_ENCONTRADO };

  revalidatePath("/informacion");
  redirect("/informacion?aviso=borrado");
}

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  CANDIDATURA_NO_ENCONTRADA,
  VERSION_NO_DISPONIBLE,
  valoresFormularioCandidatura,
} from "@/lib/candidaturas";
import { obtenerSesion } from "@/lib/supabase/server";
import type { EstadoFormulario } from "@/lib/tipos";
import {
  esUuid,
  texto,
  validarCandidatura,
  type DatosCandidatura,
} from "@/lib/validation";

const CAMPOS: (keyof DatosCandidatura)[] = [
  "empresa",
  "puesto",
  "enlace",
  "fecha",
  "estado",
  "version_id",
  "notas",
];

type Sesion = Awaited<ReturnType<typeof obtenerSesion>>;

/**
 * Comprueba que la versión elegida (si hay) es de la persona con sesión, además de la
 * política de schema.sql. Devuelve `true`, `false` (no es suya o no existe) o `null` si
 * falla la consulta.
 */
async function versionPropia(
  supabase: Sesion["supabase"],
  userId: string,
  versionId: string | null,
): Promise<boolean | null> {
  if (versionId === null) return true;
  const { data, error } = await supabase
    .from("versiones")
    .select("id")
    .eq("id", versionId)
    .eq("user_id", userId)
    .maybeSingle<{ id: string }>();
  if (error) return null;
  return data !== null;
}

export async function crearCandidatura(
  _previo: EstadoFormulario,
  formData: FormData,
): Promise<EstadoFormulario> {
  const valores = Object.fromEntries(CAMPOS.map((c) => [c, texto(formData.get(c))]));
  const r = validarCandidatura(Object.fromEntries(CAMPOS.map((c) => [c, formData.get(c)])));
  if (!r.ok) {
    return { error: "Revisa los campos marcados.", errores: r.errores, valores };
  }

  const { supabase, user } = await obtenerSesion();
  if (!user) redirect("/login");

  const propia = await versionPropia(supabase, user.id, r.datos.version_id);
  if (propia === false) {
    return {
      error: "Revisa los campos marcados.",
      errores: { version_id: VERSION_NO_DISPONIBLE },
      valores: { ...valores, version_id: "" },
    };
  }

  const fallo = {
    error: "No hemos podido guardar la candidatura. Inténtalo de nuevo en un momento.",
    valores,
  };
  if (propia === null) return fallo;

  // El user_id sale siempre de la sesión, nunca del formulario.
  const { error } = await supabase.from("candidaturas").insert({ ...r.datos, user_id: user.id });
  if (error) return fallo;

  revalidatePath("/candidaturas");
  // Se conservan la fecha y el estado para apuntar varias seguidas.
  return {
    ok: true,
    mensaje: `Candidatura a «${r.datos.puesto}» en «${r.datos.empresa}» guardada.`,
    valores: { fecha: r.datos.fecha, estado: r.datos.estado },
  };
}

export async function actualizarCandidatura(
  _previo: EstadoFormulario,
  formData: FormData,
): Promise<EstadoFormulario> {
  const valores = Object.fromEntries(CAMPOS.map((c) => [c, texto(formData.get(c))]));
  const id = formData.get("id");
  if (!esUuid(id)) return { error: CANDIDATURA_NO_ENCONTRADA, valores };
  const r = validarCandidatura(Object.fromEntries(CAMPOS.map((c) => [c, formData.get(c)])));
  if (!r.ok) {
    return { error: "Revisa los campos marcados.", errores: r.errores, valores };
  }

  const { supabase, user } = await obtenerSesion();
  if (!user) redirect("/login");

  const propia = await versionPropia(supabase, user.id, r.datos.version_id);
  if (propia === false) {
    return {
      error: "Revisa los campos marcados.",
      errores: { version_id: VERSION_NO_DISPONIBLE },
      valores: { ...valores, version_id: "" },
    };
  }
  const fallo = {
    error: "No hemos podido guardar los cambios. Inténtalo de nuevo en un momento.",
    valores,
  };
  if (propia === null) return fallo;

  // Se filtra por id y por el user_id de la sesión (nunca del formulario), además de la RLS.
  const { data, error } = await supabase
    .from("candidaturas")
    .update(r.datos)
    .eq("id", id)
    .eq("user_id", user.id)
    .select("id");
  if (error) return fallo;
  if (!data || data.length === 0) return { error: CANDIDATURA_NO_ENCONTRADA, valores };

  revalidatePath("/candidaturas");
  revalidatePath(`/candidaturas/${id}`);
  // Se devuelven los datos ya normalizados (enlace con https://...).
  return { ok: true, mensaje: "Cambios guardados.", valores: valoresFormularioCandidatura(r.datos) };
}

/**
 * Borra una candidatura de la persona con sesión. Filtra por id y por el user_id de la sesión
 * (nunca del formulario), además de la RLS. Si va bien, vuelve al listado con el aviso.
 */
export async function borrarCandidatura(
  _previo: EstadoFormulario,
  formData: FormData,
): Promise<EstadoFormulario> {
  const id = formData.get("id");
  if (!esUuid(id)) return { error: CANDIDATURA_NO_ENCONTRADA };

  const { supabase, user } = await obtenerSesion();
  if (!user) redirect("/login");

  const { data, error } = await supabase
    .from("candidaturas")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id)
    .select("id");
  if (error) {
    return { error: "No hemos podido borrar la candidatura. Inténtalo de nuevo en un momento." };
  }
  if (!data || data.length === 0) return { error: CANDIDATURA_NO_ENCONTRADA };

  revalidatePath("/candidaturas");
  redirect("/candidaturas?aviso=borrada");
}

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { dependenciasIA } from "@/lib/ia/cliente";
import { etiquetasParaIA, promptImportarCv, quitarDatosContacto } from "@/lib/ia/prompts";
import { validarPropuestaImportacion } from "@/lib/ia/respuestas";
import { pedirPropuestaIA } from "@/lib/ia/servicio";
import {
  leerSeleccionImportacion,
  mensajeImportacionGuardada,
  prepararRevision,
  type PerfilActual,
} from "@/lib/importar";
import { obtenerSesion } from "@/lib/supabase/server";
import type { Elemento, EstadoFormulario, EstadoImportacion } from "@/lib/tipos";
import { validarImportacion, validarTextoCv } from "@/lib/validation";

type ElementoExistente = Pick<Elemento, "tipo" | "titulo" | "entidad" | "etiquetas">;

/**
 * Pide a la IA una propuesta de perfil y elementos a partir del CV pegado. No guarda nada:
 * la propuesta vuelve a la página para que la persona marque qué guarda y pulse «Guardar
 * seleccionados». Antes de enviarlo, el texto pierde teléfonos, correos y direcciones (D10).
 * Si algo falla, se mantiene la propuesta anterior (si la había).
 */
export async function proponerImportacion(
  previo: EstadoImportacion,
  formData: FormData,
): Promise<EstadoImportacion> {
  const anterior = { revision: previo.revision, n: previo.n };

  const r = validarTextoCv(formData.get("texto"));
  if (!r.ok) return { ...anterior, error: "Revisa el texto del CV.", errores: r.errores };

  const { supabase, user } = await obtenerSesion();
  if (!user) redirect("/login");

  // Lo guardado se usa para la revisión (parecidos y valores actuales). A la IA solo van las
  // etiquetas de los elementos (UI2c), para que reutilice las que ya tiene la persona.
  const [perfil, elementos] = await Promise.all([
    supabase
      .from("perfiles")
      .select("nombre, titular, resumen, linkedin, github, portfolio")
      .eq("user_id", user.id)
      .maybeSingle<NonNullable<PerfilActual>>(),
    supabase
      .from("elementos")
      .select("tipo, titulo, entidad, etiquetas")
      .eq("user_id", user.id)
      .overrideTypes<ElementoExistente[], { merge: false }>(),
  ]);
  if (perfil.error || elementos.error) {
    return {
      ...anterior,
      error: "No hemos podido cargar tu información. Inténtalo de nuevo en un momento.",
    };
  }

  const textoParaIA = quitarDatosContacto(r.datos);
  const etiquetasExistentes = etiquetasParaIA((elementos.data ?? []).map((e) => e.etiquetas ?? []));
  const resultado = await pedirPropuestaIA(
    promptImportarCv(textoParaIA, etiquetasExistentes),
    (json) => validarPropuestaImportacion(json, { texto: textoParaIA, etiquetasExistentes }),
    dependenciasIA(supabase, user.id),
  );
  if (!resultado.ok) return { ...anterior, error: resultado.error };

  const revision = prepararRevision(resultado.datos, elementos.data ?? [], perfil.data);
  const vacia = revision.perfil.length === 0 && revision.grupos.length === 0;
  return {
    revision,
    n: (previo.n ?? 0) + 1,
    mensaje: vacia
      ? "La IA no ha encontrado nada que importar en el texto."
      : "La IA ha preparado una propuesta. Revísala abajo y marca lo que quieras guardar.",
  };
}

const ERROR_GUARDAR = "No hemos podido guardar lo marcado. Inténtalo de nuevo en un momento.";

/**
 * Guarda lo marcado en la revisión de una importación: inserta solo los elementos marcados y
 * actualiza solo los campos del perfil marcados (creándolo si no existe). Todo se vuelve a
 * validar aquí (D4) y siempre con el `user_id` de la sesión (además de la RLS).
 */
export async function guardarImportacion(
  _previo: EstadoFormulario,
  formData: FormData,
): Promise<EstadoFormulario> {
  const r = validarImportacion(leerSeleccionImportacion(formData));
  if (!r.ok) {
    return {
      error: r.errores.seleccion ?? r.errores.elementos ?? r.errores.perfil ?? "Revisa lo marcado.",
    };
  }
  const { elementos, perfil } = r.datos;
  const hayPerfil = Object.keys(perfil).length > 0;

  const { supabase, user } = await obtenerSesion();
  if (!user) redirect("/login");

  // Antes de escribir nada: ¿existe el perfil? Para crearlo hace falta el nombre.
  let perfilExiste = false;
  if (hayPerfil) {
    const actual = await supabase
      .from("perfiles")
      .select("user_id")
      .eq("user_id", user.id)
      .maybeSingle<{ user_id: string }>();
    if (actual.error) return { error: ERROR_GUARDAR };
    perfilExiste = actual.data !== null;
    if (!perfilExiste && perfil.nombre === undefined) {
      return {
        error:
          "Todavía no tienes perfil: para crearlo marca también el nombre (o desmarca los datos del perfil). No se ha guardado nada.",
      };
    }
  }

  if (elementos.length > 0) {
    // El user_id sale siempre de la sesión, nunca del formulario.
    const { error } = await supabase
      .from("elementos")
      .insert(elementos.map((e) => ({ ...e, user_id: user.id })));
    if (error) return { error: ERROR_GUARDAR };
  }

  let perfilGuardado = false;
  if (hayPerfil) {
    const { error } = perfilExiste
      ? await supabase.from("perfiles").update(perfil).eq("user_id", user.id)
      : await supabase.from("perfiles").insert({ ...perfil, user_id: user.id });
    perfilGuardado = !error;
    if (error && elementos.length === 0) return { error: ERROR_GUARDAR };
  }

  revalidatePath("/informacion");
  return {
    ok: true,
    mensaje: mensajeImportacionGuardada(elementos.length, perfilGuardado),
    // Los elementos ya están guardados: se avisa del perfil sin volver a mostrar la propuesta.
    error:
      hayPerfil && !perfilGuardado
        ? "No hemos podido actualizar tu perfil. Revísalo en «Mi información»."
        : undefined,
  };
}

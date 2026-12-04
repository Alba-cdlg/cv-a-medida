"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { obtenerSesion } from "@/lib/supabase/server";
import type { Elemento, EstadoFormulario } from "@/lib/tipos";
import { esUuid, texto, validarOrden, validarVersion } from "@/lib/validation";
import {
  contarElementos,
  ordenarIncluidos,
  ordenarSegun,
  VERSION_NO_ENCONTRADA,
} from "@/lib/versiones";

type ElementoOrdenable = Pick<Elemento, "id" | "tipo" | "fecha_inicio" | "fecha_fin" | "creado_en">;

export async function crearVersion(
  _previo: EstadoFormulario,
  formData: FormData,
): Promise<EstadoFormulario> {
  const valores = {
    nombre: texto(formData.get("nombre")),
    plantilla: texto(formData.get("plantilla")),
    titular: texto(formData.get("titular")),
    resumen: texto(formData.get("resumen")),
  };
  const r = validarVersion({
    nombre: formData.get("nombre"),
    plantilla: formData.get("plantilla"),
    etiquetas: formData.getAll("etiquetas"),
    titular: formData.get("titular"),
    resumen: formData.get("resumen"),
    elementos: formData.getAll("elementos"),
  });
  // Orden propuesto (solo lo envía el formulario de la versión adaptada a una oferta).
  const orden = validarOrden(formData.getAll("orden"));
  if (!r.ok || !orden.ok) {
    const errores = { ...(orden.ok ? {} : orden.errores), ...(r.ok ? {} : r.errores) };
    return { error: "Revisa los campos marcados.", errores, valores };
  }

  const { supabase, user } = await obtenerSesion();
  if (!user) redirect("/login");

  // Los ids del formulario no son de fiar: se comprueban contra la trayectoria de la
  // persona leída de la base de datos (además de la política de insert de schema.sql).
  const propios = await supabase
    .from("elementos")
    .select("id, tipo, fecha_inicio, fecha_fin, creado_en")
    .eq("user_id", user.id)
    .overrideTypes<ElementoOrdenable[], { merge: false }>();
  if (propios.error) {
    return {
      error: "No hemos podido guardar la versión. Inténtalo de nuevo en un momento.",
      valores,
    };
  }
  const incluidos = ordenarIncluidos(propios.data ?? [], r.datos.elementos);
  if (!incluidos.ok) {
    return {
      error:
        "Algún elemento elegido ya no está en tu trayectoria. Recarga la página y vuelve a elegirlos.",
      errores: { elementos: "Vuelve a elegir los elementos de la lista." },
      valores,
    };
  }

  // Con orden propuesto, los elementos lo siguen (en el CV, dentro de cada sección).
  const ids = ordenarSegun(incluidos.ids, orden.datos);

  // El user_id sale siempre de la sesión, nunca del formulario.
  const { data, error } = await supabase
    .from("versiones")
    .insert({ ...r.datos, elementos: ids, user_id: user.id })
    .select("id")
    .single<{ id: string }>();
  if (error || !data) {
    return {
      error: "No hemos podido guardar la versión. Inténtalo de nuevo en un momento.",
      valores,
    };
  }

  revalidatePath("/versiones");
  // El id de la versión nueva sirve para vaciar el formulario y empezar otra.
  return {
    ok: true,
    mensaje: `Versión «${r.datos.nombre}» creada con ${contarElementos(ids.length)}.`,
    valores: { id: data.id },
  };
}

/**
 * Borra una versión de la persona con sesión. Filtra por id y por el user_id de la sesión
 * (nunca del formulario), además de la RLS. Si no se borra ninguna fila (no existe o es de
 * otra cuenta), lo dice. Si va bien, vuelve al listado con el aviso de borrado.
 */
export async function borrarVersion(
  _previo: EstadoFormulario,
  formData: FormData,
): Promise<EstadoFormulario> {
  const id = formData.get("id");
  if (!esUuid(id)) return { error: VERSION_NO_ENCONTRADA };

  const { supabase, user } = await obtenerSesion();
  if (!user) redirect("/login");

  const { data, error } = await supabase
    .from("versiones")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id)
    .select("id");
  if (error) {
    return { error: "No hemos podido borrar la versión. Inténtalo de nuevo en un momento." };
  }
  if (!data || data.length === 0) return { error: VERSION_NO_ENCONTRADA };

  revalidatePath("/versiones");
  redirect("/versiones?aviso=borrada");
}

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { obtenerSesion } from "@/lib/supabase/server";
import type { Elemento, EstadoFormulario } from "@/lib/tipos";
import { texto, validarVersion } from "@/lib/validation";
import { contarElementos, ordenarIncluidos } from "@/lib/versiones";

type ElementoOrdenable = Pick<Elemento, "id" | "tipo" | "fecha_inicio" | "fecha_fin" | "creado_en">;

export async function crearVersion(
  _previo: EstadoFormulario,
  formData: FormData,
): Promise<EstadoFormulario> {
  const valores = {
    nombre: texto(formData.get("nombre")),
    plantilla: texto(formData.get("plantilla")),
    resumen: texto(formData.get("resumen")),
  };
  const r = validarVersion({
    nombre: formData.get("nombre"),
    plantilla: formData.get("plantilla"),
    etiquetas: formData.getAll("etiquetas"),
    resumen: formData.get("resumen"),
    elementos: formData.getAll("elementos"),
  });
  if (!r.ok) return { error: "Revisa los campos marcados.", errores: r.errores, valores };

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

  // El user_id sale siempre de la sesión, nunca del formulario.
  const { data, error } = await supabase
    .from("versiones")
    .insert({ ...r.datos, elementos: incluidos.ids, user_id: user.id })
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
    mensaje: `Versión «${r.datos.nombre}» creada con ${contarElementos(incluidos.ids.length)}.`,
    valores: { id: data.id },
  };
}

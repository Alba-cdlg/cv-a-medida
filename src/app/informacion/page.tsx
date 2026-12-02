import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FormularioElemento } from "@/components/FormularioElemento";
import { FormularioPerfil } from "@/components/FormularioPerfil";
import { ListaElementos, type ElementoListado } from "@/components/ListaElementos";
import { obtenerSesion } from "@/lib/supabase/server";
import type { Perfil } from "@/lib/tipos";

export const metadata: Metadata = { title: "Mi información · CV a Medida" };

export default async function PaginaInformacion() {
  const { supabase, user } = await obtenerSesion();
  if (!user) redirect("/login");

  const [perfil, trayectoria] = await Promise.all([
    supabase
      .from("perfiles")
      .select(
        "nombre, titular, correo_contacto, telefono, ubicacion, resumen, linkedin, github, portfolio",
      )
      .eq("user_id", user.id)
      .maybeSingle<Omit<Perfil, "user_id" | "creado_en" | "actualizado_en">>(),
    supabase
      .from("elementos")
      .select(
        "id, tipo, titulo, entidad, fecha_inicio, fecha_fin, descripcion, enlace, etiquetas, creado_en",
      )
      .eq("user_id", user.id)
      .overrideTypes<ElementoListado[], { merge: false }>(),
  ]);

  const { data, error } = perfil;
  const inicial: Record<string, string> = {};
  if (data) {
    for (const [campo, valor] of Object.entries(data)) inicial[campo] = valor ?? "";
  }

  return (
    <section>
      <h1>Mi información</h1>
      <h2>Perfil</h2>
      {error ? (
        <p role="alert" className="aviso aviso-error">
          No hemos podido cargar tu perfil. Recarga la página en un momento.
        </p>
      ) : (
        <>
          {!data && (
            <p className="vacio">
              Todavía no has rellenado tu perfil. Escribe al menos tu nombre y pulsa «Guardar
              perfil»: estos datos encabezarán todas las versiones de tu CV.
            </p>
          )}
          <FormularioPerfil inicial={inicial} />
        </>
      )}

      <h2>Trayectoria</h2>
      <p className="ayuda-campo">
        Guarda aquí, una sola vez, tu experiencia, formación, cursos, proyectos y aptitudes.
      </p>
      <h3>Añadir un elemento</h3>
      <FormularioElemento />
      {trayectoria.error ? (
        <p role="alert" className="aviso aviso-error">
          No hemos podido cargar tu trayectoria. Recarga la página en un momento.
        </p>
      ) : (
        <ListaElementos elementos={trayectoria.data ?? []} />
      )}
    </section>
  );
}

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FormularioElemento } from "@/components/FormularioElemento";
import { FormularioPerfil } from "@/components/FormularioPerfil";
import { ListaElementos, type ElementoListado } from "@/components/ListaElementos";
import Link from "next/link";
import { etiquetasDisponibles, filtrarPorEtiqueta } from "@/lib/elementos";
import { obtenerSesion } from "@/lib/supabase/server";
import type { Perfil } from "@/lib/tipos";
import { validarFiltroEtiqueta } from "@/lib/validation";

export const metadata: Metadata = { title: "Mi información · CV a Medida" };

type Parametros = Promise<Record<string, string | string[] | undefined>>;

export default async function PaginaInformacion({ searchParams }: { searchParams: Parametros }) {
  const { supabase, user } = await obtenerSesion();
  if (!user) redirect("/login");

  const parametros = await searchParams;
  // Filtro por etiqueta desde la URL (?etiqueta=IA): funciona sin JS y al recargar.
  const filtro = validarFiltroEtiqueta(parametros.etiqueta);
  const borrado = parametros.aviso === "borrado";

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

  const todos = trayectoria.data ?? [];
  const etiquetas = etiquetasDisponibles(todos);
  const visibles = filtrarPorEtiqueta(todos, filtro);
  // La etiqueta del filtro tal como la escribe la persona (si existe), para el desplegable.
  const seleccionada =
    filtro === null ? "" : (etiquetas.find((e) => e.toLowerCase() === filtro.toLowerCase()) ?? "");

  const { data, error } = perfil;
  const inicial: Record<string, string> = {};
  if (data) {
    for (const [campo, valor] of Object.entries(data)) inicial[campo] = valor ?? "";
  }

  return (
    <section>
      <h1>Mi información</h1>
      <p>
        ¿Ya tienes un CV escrito? <Link href="/informacion/importar">Importar desde un CV</Link>{" "}
        para que la IA te proponga tu perfil y tu trayectoria; tú eliges qué se guarda.
      </p>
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
      {borrado && (
        <p role="status" className="aviso aviso-ok">
          Elemento borrado de tu trayectoria.
        </p>
      )}
      <h3>Añadir un elemento</h3>
      <FormularioElemento />
      {trayectoria.error ? (
        <p role="alert" className="aviso aviso-error">
          No hemos podido cargar tu trayectoria. Recarga la página en un momento.
        </p>
      ) : (
        <>
          {etiquetas.length > 0 && (
            <form
              method="get"
              action="/informacion"
              className="filtro"
              role="search"
              aria-label="Filtrar la trayectoria por etiqueta"
            >
              <div className="campo">
                <label htmlFor="filtro-etiqueta">Ver solo los elementos con la etiqueta</label>
                <select id="filtro-etiqueta" name="etiqueta" defaultValue={seleccionada}>
                  <option value="">Todas las etiquetas</option>
                  {etiquetas.map((e) => (
                    <option key={e} value={e}>
                      {e}
                    </option>
                  ))}
                </select>
              </div>
              <div className="botones">
                <button type="submit" className="boton boton-secundario boton-pequeno">
                  Filtrar
                </button>
                {filtro !== null && <Link href="/informacion">Quitar filtro</Link>}
              </div>
            </form>
          )}
          {filtro !== null && visibles.length > 0 && (
            <p className="ayuda-campo">
              {visibles.length === 1 ? "1 elemento" : `${visibles.length} elementos`} con la
              etiqueta «{seleccionada || filtro}».
            </p>
          )}
          <ListaElementos elementos={visibles} filtro={filtro} />
        </>
      )}
    </section>
  );
}

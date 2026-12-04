import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { FormularioVersion } from "@/components/FormularioVersion";
import { etiquetasDisponibles } from "@/lib/elementos";
import { obtenerSesion } from "@/lib/supabase/server";
import type { Elemento, Version } from "@/lib/tipos";
import { contarElementos, gruposParaElegir, NOMBRES_PLANTILLA } from "@/lib/versiones";

export const metadata: Metadata = { title: "Versiones del CV · CV a Medida" };

type ElementoParaVersion = Omit<Elemento, "user_id" | "descripcion" | "enlace" | "actualizado_en">;
type VersionListada = Pick<Version, "id" | "nombre" | "plantilla" | "elementos" | "creado_en">;

type Parametros = Promise<Record<string, string | string[] | undefined>>;

export default async function PaginaVersiones({ searchParams }: { searchParams: Parametros }) {
  const { supabase, user } = await obtenerSesion();
  if (!user) redirect("/login");

  // Aviso tras borrar una versión (desde el listado o desde su vista).
  const borrada = (await searchParams).aviso === "borrada";

  const [trayectoria, versiones] = await Promise.all([
    supabase
      .from("elementos")
      .select("id, tipo, titulo, entidad, fecha_inicio, fecha_fin, etiquetas, creado_en")
      .eq("user_id", user.id)
      .overrideTypes<ElementoParaVersion[], { merge: false }>(),
    supabase
      .from("versiones")
      .select("id, nombre, plantilla, elementos, creado_en")
      .eq("user_id", user.id)
      .order("creado_en", { ascending: false })
      .overrideTypes<VersionListada[], { merge: false }>(),
  ]);

  const elementos = trayectoria.data ?? [];
  const grupos = gruposParaElegir(elementos);

  return (
    <section>
      <h1>Versiones del CV</h1>
      <p className="ayuda-campo">
        Cada versión es una selección de tu trayectoria pensada para un tipo de puesto. Elige
        etiquetas para marcar sus elementos y ajusta la lista a mano.
      </p>
      <p>
        <Link href="/versiones/nueva-con-ia" className="boton boton-secundario">
          Adaptar a una oferta con IA
        </Link>
      </p>

      <h2>Nueva versión</h2>
      {trayectoria.error ? (
        <p role="alert" className="aviso aviso-error">
          No hemos podido cargar tu trayectoria. Recarga la página en un momento.
        </p>
      ) : elementos.length === 0 ? (
        <p className="vacio">
          Para crear una versión primero necesitas elementos en tu trayectoria. Añádelos en{" "}
          <Link href="/informacion">Mi información</Link> y ponles etiquetas (por ejemplo «Web»).
        </p>
      ) : (
        <FormularioVersion grupos={grupos} etiquetas={etiquetasDisponibles(elementos)} />
      )}

      <h2>Tus versiones</h2>
      {borrada && (
        <p role="status" className="aviso aviso-ok">
          Versión borrada.
        </p>
      )}
      {versiones.error ? (
        <p role="alert" className="aviso aviso-error">
          No hemos podido cargar tus versiones. Recarga la página en un momento.
        </p>
      ) : (versiones.data ?? []).length === 0 ? (
        <p className="vacio">
          Todavía no has creado ninguna versión. Rellena el formulario de arriba para crear la
          primera.
        </p>
      ) : (
        <ul className="lista-elementos">
          {(versiones.data ?? []).map((v) => (
            <li key={v.id} className="tarjeta elemento">
              <p className="elemento-titulo">{v.nombre}</p>
              <p className="elemento-meta">
                Plantilla {NOMBRES_PLANTILLA[v.plantilla]} · {contarElementos(v.elementos.length)}
              </p>
              <p className="elemento-acciones">
                <Link href={`/versiones/${v.id}`}>
                  Ver el CV y descargar el PDF<span className="sr-only"> de «{v.nombre}»</span>
                </Link>
                <Link
                  href={`/versiones/${v.id}/borrar`}
                  className="peligro"
                  aria-label={`Borrar «${v.nombre}»`}
                >
                  Borrar
                </Link>
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { FormularioVersion, type GrupoParaElegir } from "@/components/FormularioVersion";
import { agruparElementos, etiquetasDisponibles, formatearPeriodo } from "@/lib/elementos";
import { obtenerSesion } from "@/lib/supabase/server";
import type { Elemento, Version } from "@/lib/tipos";
import { contarElementos, NOMBRES_PLANTILLA } from "@/lib/versiones";

export const metadata: Metadata = { title: "Versiones del CV · CV a Medida" };

type ElementoParaVersion = Omit<Elemento, "user_id" | "descripcion" | "enlace" | "actualizado_en">;
type VersionListada = Pick<Version, "id" | "nombre" | "plantilla" | "elementos" | "creado_en">;

export default async function PaginaVersiones() {
  const { supabase, user } = await obtenerSesion();
  if (!user) redirect("/login");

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
  const grupos: GrupoParaElegir[] = agruparElementos(elementos).map((g) => ({
    tipo: g.tipo,
    nombre: g.nombre,
    elementos: g.elementos.map((e) => ({
      id: e.id,
      titulo: e.titulo,
      meta: [e.entidad, formatearPeriodo(e.fecha_inicio, e.fecha_fin)].filter(Boolean).join(" · "),
      etiquetas: e.etiquetas,
    })),
  }));

  return (
    <section>
      <h1>Versiones del CV</h1>
      <p className="ayuda-campo">
        Cada versión es una selección de tu trayectoria pensada para un tipo de puesto. Elige
        etiquetas para marcar sus elementos y ajusta la lista a mano.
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
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

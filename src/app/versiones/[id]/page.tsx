import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BotonImprimir } from "@/components/BotonImprimir";
import { VistaCv } from "@/components/VistaCv";
import { obtenerSesion } from "@/lib/supabase/server";
import { NOMBRES_PLANTILLA } from "@/lib/versiones";
import { cargarCv } from "./cargar";

type Params = { params: Promise<{ id: string }> };

// El título de la página es el nombre que propone el navegador al guardar el PDF.
export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  const datos = await cargarCv(id);
  if (!datos.ok) return { title: "CV · CV a Medida" };
  const quien = datos.perfil?.nombre ?? "CV";
  return { title: `${quien} · ${datos.version.nombre}` };
}

export default async function PaginaVersion({ params }: Params) {
  const { user } = await obtenerSesion();
  if (!user) redirect("/login");

  const { id } = await params;
  const datos = await cargarCv(id);

  return (
    <section>
      <div className="no-imprimir barra-cv">
        <p>
          <Link href="/versiones">← Volver a mis versiones</Link>
        </p>
        {datos.ok && (
          <>
            <p className="ayuda-campo">
              Versión «{datos.version.nombre}» · Plantilla{" "}
              {NOMBRES_PLANTILLA[datos.version.plantilla]}
            </p>
            <div className="botones">
              <BotonImprimir />
              <p className="ayuda-campo">
                En el diálogo de imprimir, elige «Guardar como PDF» como destino.
              </p>
            </div>
            <p>
              <Link href={`/versiones/${datos.version.id}/borrar`} className="peligro">
                Borrar esta versión
              </Link>
            </p>
          </>
        )}
      </div>

      {!datos.ok ? (
        <p role="alert" className="aviso aviso-error">
          No hemos podido cargar esta versión. Recarga la página en un momento.
        </p>
      ) : (
        <>
          {datos.perfil === null && (
            <p className="aviso aviso-error no-imprimir">
              Aún no has rellenado tu perfil, así que el CV sale sin tu nombre ni tus datos de
              contacto. Complétalo en <Link href="/informacion">Mi información</Link>.
            </p>
          )}
          {datos.elementos.length === 0 && (
            <p className="vacio no-imprimir">
              Esta versión no tiene elementos de tu trayectoria. Crea otra versión en{" "}
              <Link href="/versiones">Versiones</Link> eligiendo los que quieras incluir.
            </p>
          )}
          <VistaCv version={datos.version} perfil={datos.perfil} elementos={datos.elementos} />
        </>
      )}
    </section>
  );
}

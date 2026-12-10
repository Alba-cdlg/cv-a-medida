import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ConfirmarBorrado } from "@/components/ConfirmarBorrado";
import { obtenerSesion } from "@/lib/supabase/server";
import { borrarCandidatura } from "../../actions";
import { cargarCandidaturaPropia } from "../../cargar";

export const metadata: Metadata = { title: "Borrar candidatura · CV a Medida" };

export default async function PaginaBorrarCandidatura({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { supabase, user } = await obtenerSesion();
  if (!user) redirect("/login");

  const { id } = await params;
  const candidatura = await cargarCandidaturaPropia(supabase, user.id, id);

  return (
    <section>
      <p>
        <Link href={`/candidaturas/${id}`}>← Volver a la candidatura</Link>
      </p>
      <h1>Borrar candidatura</h1>
      {candidatura === null ? (
        <p role="alert" className="aviso aviso-error">
          No hemos podido cargar esta candidatura. Recarga la página en un momento.
        </p>
      ) : (
        <ConfirmarBorrado
          id={candidatura.id}
          pregunta={`¿Seguro que quieres borrar la candidatura a «${candidatura.puesto}» en «${candidatura.empresa}»? La versión del CV vinculada no se borra.`}
          accion={borrarCandidatura}
          volver="/candidaturas"
        />
      )}
    </section>
  );
}

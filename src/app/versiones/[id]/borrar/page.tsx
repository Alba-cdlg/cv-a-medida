import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ConfirmarBorrado } from "@/components/ConfirmarBorrado";
import { obtenerSesion } from "@/lib/supabase/server";
import type { Version } from "@/lib/tipos";
import { esUuid } from "@/lib/validation";
import { borrarVersion } from "../../actions";

export const metadata: Metadata = { title: "Borrar versión · CV a Medida" };

export default async function PaginaBorrarVersion({ params }: { params: Promise<{ id: string }> }) {
  const { supabase, user } = await obtenerSesion();
  if (!user) redirect("/login");

  const { id } = await params;
  if (!esUuid(id)) notFound();
  // Filtra por id y por la persona con sesión (además de la RLS): la de otra cuenta da 404.
  const { data, error } = await supabase
    .from("versiones")
    .select("id, nombre")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle<Pick<Version, "id" | "nombre">>();
  if (!error && !data) notFound();

  return (
    <section>
      <p>
        <Link href={`/versiones/${id}`}>← Volver a la versión</Link>
      </p>
      <h1>Borrar versión</h1>
      {error || !data ? (
        <p role="alert" className="aviso aviso-error">
          No hemos podido cargar esta versión. Recarga la página en un momento.
        </p>
      ) : (
        <ConfirmarBorrado
          id={data.id}
          pregunta={`¿Seguro que quieres borrar la versión «${data.nombre}» de tu CV?`}
          accion={borrarVersion}
          volver="/versiones"
        />
      )}
    </section>
  );
}

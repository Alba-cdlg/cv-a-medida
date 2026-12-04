import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { borrarElemento } from "@/app/informacion/actions";
import { ConfirmarBorrado } from "@/components/ConfirmarBorrado";
import { obtenerSesion } from "@/lib/supabase/server";
import { cargarElementoPropio } from "../../cargar";

export const metadata: Metadata = { title: "Borrar elemento · CV a Medida" };

export default async function PaginaBorrarElemento({ params }: { params: Promise<{ id: string }> }) {
  const { supabase, user } = await obtenerSesion();
  if (!user) redirect("/login");

  const { id } = await params;
  const elemento = await cargarElementoPropio(supabase, user.id, id);

  return (
    <section>
      <p>
        <Link href="/informacion">← Volver a mi información</Link>
      </p>
      <h1>Borrar elemento</h1>
      {elemento === null ? (
        <p role="alert" className="aviso aviso-error">
          No hemos podido cargar este elemento. Recarga la página en un momento.
        </p>
      ) : (
        <ConfirmarBorrado
          id={elemento.id}
          pregunta={`¿Seguro que quieres borrar «${elemento.titulo}» de tu trayectoria?`}
          accion={borrarElemento}
          volver="/informacion"
        />
      )}
    </section>
  );
}

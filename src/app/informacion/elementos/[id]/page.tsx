import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { FormularioElemento } from "@/components/FormularioElemento";
import { NOMBRES_TIPO, valoresFormularioElemento } from "@/lib/elementos";
import { obtenerSesion } from "@/lib/supabase/server";
import { cargarElementoPropio } from "../cargar";

export const metadata: Metadata = { title: "Editar elemento · CV a Medida" };

export default async function PaginaEditarElemento({ params }: { params: Promise<{ id: string }> }) {
  const { supabase, user } = await obtenerSesion();
  if (!user) redirect("/login");

  const { id } = await params;
  const elemento = await cargarElementoPropio(supabase, user.id, id);

  return (
    <section>
      <p>
        <Link href="/informacion">← Volver a mi información</Link>
      </p>
      <h1>Editar elemento</h1>
      {elemento === null ? (
        <p role="alert" className="aviso aviso-error">
          No hemos podido cargar este elemento. Recarga la página en un momento.
        </p>
      ) : (
        <>
          <p className="ayuda-campo">
            {NOMBRES_TIPO[elemento.tipo].singular}: «{elemento.titulo}». Cambia lo que necesites y
            pulsa «Guardar cambios».
          </p>
          <FormularioElemento
            elemento={{ id: elemento.id, valores: valoresFormularioElemento(elemento) }}
          />
          <h2>Borrar</h2>
          <p>
            <Link href={`/informacion/elementos/${elemento.id}/borrar`} className="peligro">
              Borrar este elemento
            </Link>
          </p>
        </>
      )}
    </section>
  );
}

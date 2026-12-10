import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { FormularioCandidatura } from "@/components/FormularioCandidatura";
import { hoyEnEspana, nombreVersion, valoresFormularioCandidatura } from "@/lib/candidaturas";
import { obtenerSesion } from "@/lib/supabase/server";
import type { Version } from "@/lib/tipos";
import { cargarCandidaturaPropia } from "../cargar";

export const metadata: Metadata = { title: "Editar candidatura · CV a Medida" };

export default async function PaginaEditarCandidatura({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { supabase, user } = await obtenerSesion();
  if (!user) redirect("/login");

  const { id } = await params;
  const [candidatura, versiones] = await Promise.all([
    cargarCandidaturaPropia(supabase, user.id, id),
    supabase
      .from("versiones")
      .select("id, nombre")
      .eq("user_id", user.id)
      .order("creado_en", { ascending: false })
      .overrideTypes<Pick<Version, "id" | "nombre">[], { merge: false }>(),
  ]);
  const listaVersiones = versiones.data ?? [];

  return (
    <section>
      <p>
        <Link href="/candidaturas">← Volver a mis candidaturas</Link>
      </p>
      <h1>Editar candidatura</h1>
      {candidatura === null ? (
        <p role="alert" className="aviso aviso-error">
          No hemos podido cargar esta candidatura. Recarga la página en un momento.
        </p>
      ) : (
        <>
          <p className="ayuda-campo">
            «{candidatura.puesto}» en «{candidatura.empresa}». Cambia lo que necesites y pulsa
            «Guardar cambios».
          </p>
          {candidatura.version_id && nombreVersion(candidatura.version_id, listaVersiones) && (
            <p>
              <Link href={`/versiones/${candidatura.version_id}`}>
                Abrir la versión «{nombreVersion(candidatura.version_id, listaVersiones)}»
              </Link>
            </p>
          )}
          {versiones.error && (
            <p role="alert" className="aviso aviso-error">
              No hemos podido cargar tus versiones del CV. Recarga la página antes de guardar
              para no perder la versión vinculada.
            </p>
          )}
          <FormularioCandidatura
            versiones={listaVersiones}
            hoy={hoyEnEspana(new Date())}
            candidatura={{ id: candidatura.id, valores: valoresFormularioCandidatura(candidatura) }}
          />
          <h2>Borrar</h2>
          <p>
            <Link href={`/candidaturas/${candidatura.id}/borrar`} className="peligro">
              Borrar esta candidatura
            </Link>
          </p>
        </>
      )}
    </section>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { obtenerSesion } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Panel · CV a Medida" };

export default async function Panel() {
  const { user } = await obtenerSesion();
  if (!user) redirect("/login");

  return (
    <section>
      <h1>Tu panel</h1>
      {/* Cada tarea del PLAN añade aquí un acceso a su sección. */}
      <div className="accesos">
        <article className="tarjeta">
          <h2>Mi información</h2>
          <p>Tus datos de contacto, tu resumen y tus enlaces, guardados una sola vez.</p>
          <Link href="/informacion" className="boton boton-pequeno">
            Editar mi información
          </Link>
        </article>
        <article className="tarjeta">
          <h2>Versiones del CV</h2>
          <p>Elige qué partes de tu trayectoria entran en cada CV según el puesto.</p>
          <Link href="/versiones" className="boton boton-pequeno">
            Ver mis versiones
          </Link>
        </article>
        <article className="tarjeta">
          <h2>Candidaturas</h2>
          <p>Apunta a qué empresas te presentas, en qué estado está cada una y qué CV enviaste.</p>
          <Link href="/candidaturas" className="boton boton-pequeno">
            Ver mis candidaturas
          </Link>
        </article>
      </div>
    </section>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { estadoContador, type EstadoContador } from "@/lib/panel";
import { obtenerSesion } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Panel · CV a Medida" };

/** Número grande de la ficha, frase de primer paso con 0 o aviso si no se pudo cargar. */
function Contador({ estado }: { estado: EstadoContador }) {
  if (estado.tipo === "error") {
    return (
      <p role="alert" className="aviso aviso-error">
        {estado.aviso}
      </p>
    );
  }
  return (
    <>
      <p className="cifra">
        <span className="cifra-numero">{estado.numero}</span>{" "}
        <span className="cifra-etiqueta">{estado.etiqueta}</span>
      </p>
      {estado.tipo === "vacio" && <p className="vacio">{estado.frase}</p>}
    </>
  );
}

export default async function Panel() {
  const { supabase, user } = await obtenerSesion();
  if (!user) redirect("/login");

  // Solo se cuentan filas (head: true): no se descarga ningún dato.
  const [elementos, versiones, candidaturas] = await Promise.all([
    supabase.from("elementos").select("id", { count: "exact", head: true }).eq("user_id", user.id),
    supabase.from("versiones").select("id", { count: "exact", head: true }).eq("user_id", user.id),
    supabase
      .from("candidaturas")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id),
  ]);

  return (
    <section>
      <h1>Tu panel</h1>
      {/* Cada tarea del PLAN añade aquí un acceso a su sección. */}
      <div className="accesos">
        <article className="tarjeta">
          <h2>Mi información</h2>
          <Contador estado={estadoContador("elementos", elementos)} />
          <p>Tus datos de contacto, tu resumen y tu trayectoria, guardados una sola vez.</p>
          <Link href="/informacion" className="boton boton-pequeno">
            Editar mi información
          </Link>
        </article>
        <article className="tarjeta">
          <h2>Versiones del CV</h2>
          <Contador estado={estadoContador("versiones", versiones)} />
          <p>Elige qué partes de tu trayectoria entran en cada CV según el puesto.</p>
          <Link href="/versiones" className="boton boton-pequeno">
            Ver mis versiones
          </Link>
        </article>
        <article className="tarjeta">
          <h2>Candidaturas</h2>
          <Contador estado={estadoContador("candidaturas", candidaturas)} />
          <p>Apunta a qué empresas te presentas, en qué estado está cada una y qué CV enviaste.</p>
          <Link href="/candidaturas" className="boton boton-pequeno">
            Ver mis candidaturas
          </Link>
        </article>
      </div>
    </section>
  );
}

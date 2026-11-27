import type { Metadata } from "next";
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
      <p className="vacio">
        Aquí verás un resumen de tu información, tus versiones del CV y tus candidaturas.
      </p>
    </section>
  );
}

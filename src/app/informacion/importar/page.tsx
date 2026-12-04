import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ImportarCv } from "@/components/ImportarCv";
import { obtenerSesion } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Importar desde un CV · CV a Medida" };

// Duración máxima (en segundos) de esta ruta en Vercel, también para sus Server Actions, que
// llaman a Gemini. 60 s vale en el plan Hobby (con y sin Fluid compute) y deja margen sobre
// el presupuesto interno de 50 s de `TIEMPO_MAXIMO_MS` (más la lectura de Supabase).
export const maxDuration = 60;

export default async function PaginaImportar() {
  const { user } = await obtenerSesion();
  if (!user) redirect("/login");

  return (
    <section>
      <p>
        <Link href="/informacion">← Volver a mi información</Link>
      </p>
      <h1>Importar desde un CV</h1>
      <p className="ayuda-campo">
        Pega el texto de un CV que ya tengas y la IA te propondrá tu perfil y los elementos de tu
        trayectoria, con su tipo, sus fechas y unas etiquetas sugeridas. Solo usa lo que está en
        el texto: no inventa nada. Después marcas lo que quieres guardar; no se guarda nada hasta
        que pulses «Guardar seleccionados».
      </p>
      <ImportarCv />
    </section>
  );
}

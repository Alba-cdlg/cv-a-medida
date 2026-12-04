import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AdaptarOferta } from "@/components/AdaptarOferta";
import { etiquetasDisponibles } from "@/lib/elementos";
import { obtenerSesion } from "@/lib/supabase/server";
import type { Elemento } from "@/lib/tipos";
import { gruposParaElegir } from "@/lib/versiones";

export const metadata: Metadata = { title: "Adaptar a una oferta · CV a Medida" };

// Duración máxima (en segundos) de esta ruta en Vercel, también para sus Server Actions, que
// llaman a Gemini. 60 s vale en el plan Hobby (con y sin Fluid compute) y deja margen sobre
// el presupuesto interno de 50 s de `TIEMPO_MAXIMO_MS` (más la lectura de Supabase).
export const maxDuration = 60;

type ElementoParaVersion = Pick<
  Elemento,
  "id" | "tipo" | "titulo" | "entidad" | "fecha_inicio" | "fecha_fin" | "etiquetas" | "creado_en"
>;

export default async function PaginaNuevaConIA() {
  const { supabase, user } = await obtenerSesion();
  if (!user) redirect("/login");

  const trayectoria = await supabase
    .from("elementos")
    .select("id, tipo, titulo, entidad, fecha_inicio, fecha_fin, etiquetas, creado_en")
    .eq("user_id", user.id)
    .overrideTypes<ElementoParaVersion[], { merge: false }>();
  const elementos = trayectoria.data ?? [];

  return (
    <section>
      <p>
        <Link href="/versiones">← Volver a mis versiones</Link>
      </p>
      <h1>Adaptar el CV a una oferta</h1>
      <p className="ayuda-campo">
        Pega el texto de una oferta y la IA te propondrá un nombre, un resumen adaptado y qué
        elementos de tu trayectoria incluir y en qué orden. Solo usa tu información: no inventa
        nada. Después lo revisas, lo cambias si quieres y lo guardas como una versión más.
      </p>

      {trayectoria.error ? (
        <p role="alert" className="aviso aviso-error">
          No hemos podido cargar tu trayectoria. Recarga la página en un momento.
        </p>
      ) : elementos.length === 0 ? (
        <p className="vacio">
          Para adaptar tu CV a una oferta primero necesitas elementos en tu trayectoria. Añádelos
          en <Link href="/informacion">Mi información</Link>.
        </p>
      ) : (
        <AdaptarOferta
          grupos={gruposParaElegir(elementos)}
          etiquetas={etiquetasDisponibles(elementos)}
        />
      )}
    </section>
  );
}

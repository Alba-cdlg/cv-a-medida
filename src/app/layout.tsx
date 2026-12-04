import type { Metadata } from "next";
import Link from "next/link";
import { cerrarSesion } from "@/app/login/actions";
import { Pestanas } from "@/components/Pestanas";
import { obtenerSesion } from "@/lib/supabase/server";
import "./globals.css";

export const metadata: Metadata = {
  title: "CV a Medida · tu CV adaptado a cada oferta",
  description:
    "Guarda toda tu trayectoria una vez, genera un CV a medida para cada oferta y lleva el registro de tus candidaturas.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { user } = await obtenerSesion();

  return (
    <html lang="es">
      <body>
        <header className={user ? "cabecera cabecera-con-pestanas" : "cabecera"}>
          <div className="cabecera-superior">
            <Link href={user ? "/panel" : "/"} className="logo">
              CV a Medida<span aria-hidden="true">.</span>
            </Link>
            {user ? (
              <form action={cerrarSesion} className="nav">
                <button type="submit" className="boton-texto">
                  Salir
                </button>
              </form>
            ) : (
              <nav aria-label="Principal" className="nav">
                <Link href="/login">Entrar</Link>
                <Link href="/registro" className="boton boton-pequeno">
                  Crear cuenta
                </Link>
              </nav>
            )}
          </div>
          {/* Las secciones del menú se definen en `SECCIONES` (src/lib/navegacion.ts). */}
          {user && <Pestanas />}
        </header>
        <main className="contenido">{children}</main>
        <footer className="pie">
          Hecho con Next.js, Supabase y Gemini por un equipo de tres agentes.
        </footer>
      </body>
    </html>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { cerrarSesion } from "@/app/login/actions";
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
        <header className="cabecera">
          <Link href={user ? "/panel" : "/"} className="logo">
            CV a Medida<span aria-hidden="true">.</span>
          </Link>
          <nav aria-label="Principal">
            {user ? (
              <form action={cerrarSesion} className="nav">
                {/* Cada tarea del PLAN añade aquí el enlace a su sección cuando exista. */}
                <Link href="/panel">Panel</Link>
                <Link href="/informacion">Mi información</Link>
                <Link href="/versiones">Versiones</Link>
                <button type="submit" className="boton-texto">
                  Salir
                </button>
              </form>
            ) : (
              <div className="nav">
                <Link href="/login">Entrar</Link>
                <Link href="/registro" className="boton boton-pequeno">
                  Crear cuenta
                </Link>
              </div>
            )}
          </nav>
        </header>
        <main className="contenido">{children}</main>
        <footer className="pie">
          Hecho con Next.js, Supabase y Gemini por un equipo de tres agentes.
        </footer>
      </body>
    </html>
  );
}

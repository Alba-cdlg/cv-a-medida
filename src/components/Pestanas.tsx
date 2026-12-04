"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SECCIONES, seccionActiva } from "@/lib/navegacion";

/** Menú de secciones con aspecto de pestañas de archivador. Solo necesita la ruta actual. */
export function Pestanas() {
  const activa = seccionActiva(usePathname());

  return (
    <nav aria-label="Secciones" className="pestanas">
      <ul className="pestanas-lista">
        {SECCIONES.map(({ href, nombre }) => (
          <li key={href}>
            <Link
              href={href}
              className={href === activa ? "pestana pestana-activa" : "pestana"}
              aria-current={href === activa ? "page" : undefined}
            >
              {nombre}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

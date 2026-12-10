/** Una sección de la app con su pestaña en el menú de arriba. */
export type Seccion = { href: string; nombre: string };

/**
 * Pestañas del menú, en orden. Para añadir una sección nueva (por ejemplo, Candidaturas),
 * basta con añadirla aquí (y su ruta en `RUTAS_PRIVADAS` de `src/middleware.ts`).
 */
export const SECCIONES: readonly Seccion[] = [
  { href: "/panel", nombre: "Panel" },
  { href: "/informacion", nombre: "Mi información" },
  { href: "/versiones", nombre: "Versiones" },
  { href: "/candidaturas", nombre: "Candidaturas" },
];

/**
 * ¿La ruta es la de la sección o una de sus subpáginas? Compara por segmentos completos:
 * `/versiones/abc` pertenece a `/versiones`, pero `/versionesx` no.
 */
export function rutaPerteneceA(ruta: string, base: string): boolean {
  if (!ruta.startsWith("/") || !base.startsWith("/") || base === "/") return false;
  const baseLimpia = base.replace(/\/+$/, "");
  return ruta === baseLimpia || ruta.startsWith(`${baseLimpia}/`);
}

/**
 * `href` de la sección activa para la ruta actual, o `null` si no corresponde a ninguna.
 * Si varias encajan (secciones anidadas), gana la más específica.
 */
export function seccionActiva(
  ruta: string | null | undefined,
  secciones: readonly Seccion[] = SECCIONES,
): string | null {
  if (!ruta) return null;
  let mejor: string | null = null;
  for (const { href } of secciones) {
    if (rutaPerteneceA(ruta, href) && (mejor === null || href.length > mejor.length)) {
      mejor = href;
    }
  }
  return mejor;
}

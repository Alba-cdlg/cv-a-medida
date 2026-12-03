// Preparación de los datos de una versión para mostrarla como CV. Funciones puras: sin
// Supabase ni Next.

import { NOMBRES_TIPO } from "@/lib/elementos";
import type { Elemento, Perfil, Version } from "@/lib/tipos";
import { TIPOS_ELEMENTO, type TipoElemento } from "@/lib/validation";

/** Datos de cada tabla que necesita la vista del CV. */
export type VersionCv = Pick<
  Version,
  "id" | "nombre" | "plantilla" | "titular" | "resumen" | "elementos"
>;

/** Texto propio si tiene algo más que espacios; si no, el de respaldo; si tampoco, null. */
function textoPropioORespaldo(propio: string | null, respaldo: string | null): string | null {
  if (propio !== null && propio.trim() !== "") return propio;
  if (respaldo !== null && respaldo.trim() !== "") return respaldo;
  return null;
}
export type PerfilCv = Omit<Perfil, "user_id" | "creado_en" | "actualizado_en">;
export type ElementoCv = Pick<
  Elemento,
  "id" | "tipo" | "titulo" | "entidad" | "fecha_inicio" | "fecha_fin" | "descripcion" | "enlace"
>;

/**
 * Resumen que se muestra en el CV: el propio de la versión si tiene texto; si no, el del
 * perfil; si ninguno tiene texto, `null` (el CV se muestra sin resumen).
 */
export function elegirResumen(
  resumenVersion: string | null,
  resumenPerfil: string | null,
): string | null {
  return textoPropioORespaldo(resumenVersion, resumenPerfil);
}

/**
 * Titular que se muestra en el CV (C2.6a): el propio de la versión si tiene texto; si no, el
 * del perfil; si ninguno tiene texto, `null` (el CV se muestra sin titular).
 */
export function elegirTitular(
  titularVersion: string | null,
  titularPerfil: string | null,
): string | null {
  return textoPropioORespaldo(titularVersion, titularPerfil);
}

export type SeccionCv<T> = { tipo: TipoElemento; nombre: string; elementos: T[] };

/**
 * Secciones del CV a partir de la lista ordenada de ids guardada en la versión. Cada tipo
 * forma una sección (en el orden de TIPOS_ELEMENTO) y, dentro de ella, los elementos
 * conservan el orden guardado. Los ids que no están en `elementos` (por ejemplo, borrados)
 * se ignoran, igual que los repetidos. Solo devuelve secciones con algún elemento.
 */
export function seccionesDelCv<T extends Pick<Elemento, "id" | "tipo">>(
  ids: string[],
  elementos: T[],
): SeccionCv<T>[] {
  const porId = new Map(elementos.map((e) => [e.id.toLowerCase(), e]));
  const vistos = new Set<string>();
  const enOrden: T[] = [];
  for (const id of ids) {
    const clave = id.toLowerCase();
    const elemento = porId.get(clave);
    if (!elemento || vistos.has(clave)) continue;
    vistos.add(clave);
    enOrden.push(elemento);
  }
  return TIPOS_ELEMENTO.map((tipo) => ({
    tipo,
    nombre: NOMBRES_TIPO[tipo].plural,
    elementos: enOrden.filter((e) => e.tipo === tipo),
  })).filter((s) => s.elementos.length > 0);
}

/**
 * Texto visible de un enlace en el CV impreso: sin protocolo, sin "www." y sin la barra
 * final ("https://www.linkedin.com/in/ana/" → "linkedin.com/in/ana").
 */
export function textoEnlace(url: string): string {
  return url
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .replace(/\/+$/, "");
}

export type DatoContacto = { tipo: string; texto: string; href: string | null };

type ContactoPerfil = Pick<
  Perfil,
  "correo_contacto" | "telefono" | "ubicacion" | "linkedin" | "github" | "portfolio"
>;

/**
 * Datos de contacto del CV, en orden fijo (correo, teléfono, ubicación, LinkedIn, GitHub,
 * portfolio), saltando los vacíos. Correo y teléfono llevan enlace `mailto:` / `tel:`.
 */
export function contactoDelCv(perfil: ContactoPerfil): DatoContacto[] {
  const lleno = (v: string | null): v is string => v !== null && v.trim() !== "";
  const datos: DatoContacto[] = [];
  if (lleno(perfil.correo_contacto)) {
    const correo = perfil.correo_contacto.trim();
    datos.push({ tipo: "Correo", texto: correo, href: `mailto:${correo}` });
  }
  if (lleno(perfil.telefono)) {
    const telefono = perfil.telefono.trim();
    datos.push({ tipo: "Teléfono", texto: telefono, href: `tel:${telefono.replace(/[^\d+]/g, "")}` });
  }
  if (lleno(perfil.ubicacion)) {
    datos.push({ tipo: "Ubicación", texto: perfil.ubicacion.trim(), href: null });
  }
  const enlaces: [string, string | null][] = [
    ["LinkedIn", perfil.linkedin],
    ["GitHub", perfil.github],
    ["Portfolio", perfil.portfolio],
  ];
  for (const [tipo, url] of enlaces) {
    if (lleno(url)) datos.push({ tipo, texto: textoEnlace(url), href: url.trim() });
  }
  return datos;
}

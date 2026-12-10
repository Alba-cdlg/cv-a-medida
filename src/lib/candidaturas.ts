// Lógica de las candidaturas. Funciones puras: sin Supabase ni Next.

import type { Candidatura } from "@/lib/tipos";
import {
  ESTADOS_CANDIDATURA,
  type DatosCandidatura,
  type EstadoCandidatura,
} from "@/lib/validation";

/** Nombre visible de cada estado. */
export const NOMBRES_ESTADO: Record<EstadoCandidatura, string> = {
  pendiente: "Pendiente de enviar",
  enviada: "Enviada",
  entrevista: "Entrevista",
  oferta: "Oferta",
  descartada: "Descartada",
};

/** Mensaje fijo cuando el id no es válido o no hay ninguna candidatura propia con ese id. */
export const CANDIDATURA_NO_ENCONTRADA =
  "No hemos encontrado esa candidatura entre las tuyas. Puede que ya se haya borrado.";

/** Mensaje cuando la versión elegida no es de la persona (o ya no existe). */
export const VERSION_NO_DISPONIBLE =
  "Esa versión ya no está entre las tuyas. Recarga la página y elige otra (o ninguna).";

type ConEstado = Pick<Candidatura, "estado">;

/** Cuántas candidaturas hay en cada estado (todos los estados, aunque sea con 0). */
export function contarPorEstado(candidaturas: ConEstado[]): Record<EstadoCandidatura, number> {
  const cuenta = Object.fromEntries(ESTADOS_CANDIDATURA.map((e) => [e, 0])) as Record<
    EstadoCandidatura,
    number
  >;
  for (const c of candidaturas) {
    if (c.estado in cuenta) cuenta[c.estado] += 1;
  }
  return cuenta;
}

/** Candidaturas con el estado elegido, en el mismo orden. Sin filtro (null), todas. */
export function filtrarPorEstado<T extends ConEstado>(
  candidaturas: T[],
  estado: EstadoCandidatura | null,
): T[] {
  return estado === null ? candidaturas : candidaturas.filter((c) => c.estado === estado);
}

/** "3 candidaturas", "1 candidatura", "0 candidaturas". */
export function contarCandidaturas(n: number): string {
  return n === 1 ? "1 candidatura" : `${n} candidaturas`;
}

/** "2026-03-15" → "15/03/2026". Devuelve "" si la fecha no tiene el formato esperado. */
export function formatearDia(fecha: string): string {
  const partes = /^(\d{4})-(\d{2})-(\d{2})/.exec(fecha);
  return partes ? `${partes[3]}/${partes[2]}/${partes[1]}` : "";
}

/**
 * Fecha de hoy en España como `AAAA-MM-DD` (para rellenar la fecha de una candidatura nueva).
 * Recibe el momento actual para poder probarla.
 */
export function hoyEnEspana(ahora: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Madrid",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(ahora);
}

/** Valores del formulario a partir de una candidatura guardada (vacíos = ""). */
export function valoresFormularioCandidatura(c: DatosCandidatura): Record<string, string> {
  return {
    empresa: c.empresa,
    puesto: c.puesto,
    enlace: c.enlace ?? "",
    fecha: c.fecha,
    estado: c.estado,
    version_id: c.version_id ?? "",
    notas: c.notas ?? "",
  };
}

/**
 * Nombre de la versión vinculada, buscándola entre las versiones de la persona. Devuelve
 * `null` si no hay versión vinculada o ya no está en la lista.
 */
export function nombreVersion(
  versionId: string | null,
  versiones: { id: string; nombre: string }[],
): string | null {
  if (versionId === null) return null;
  return versiones.find((v) => v.id === versionId)?.nombre ?? null;
}

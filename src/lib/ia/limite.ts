import type { SupabaseClient } from "@supabase/supabase-js";
import { describirErrorBd, registrarErrorIA } from "./registro";

// Límite diario de usos de la IA por persona, contado en la tabla `usos_ia`.
//
// Decisión: cuenta cada intento que llega a llamar a Gemini, salga bien o mal
// (cuota, tiempo agotado o respuesta no válida). Así reintentar sin parar no gasta la
// cuota gratuita. No cuentan los intentos que se paran antes (límite superado o falta
// de clave). El día es el día natural en UTC, igual que en la política de `usos_ia`.

/** Máximo de usos de la IA por persona y día. Igual que en `supabase/schema.sql`. */
export const LIMITE_DIARIO_IA = 10;

/** Medianoche UTC del día de `ahora` (inicio del día que cuenta para el límite). */
export function inicioDelDiaUtc(ahora: Date): Date {
  return new Date(Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth(), ahora.getUTCDate()));
}

/** true si con `usosHoy` ya no se puede usar la IA otra vez hoy. */
export function limiteSuperado(usosHoy: number): boolean {
  return usosHoy >= LIMITE_DIARIO_IA;
}

/** Cliente de Supabase con la sesión de la persona (el de `obtenerSesion()`). */
export type ClienteUsos = SupabaseClient;

/** Usos de la IA de la persona en el día de `ahora`, o null si no se han podido contar. */
export async function contarUsosHoy(
  cliente: ClienteUsos,
  userId: string,
  ahora: Date = new Date(),
): Promise<number | null> {
  try {
    const { count, error } = await cliente
      .from("usos_ia")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .gte("creado_en", inicioDelDiaUtc(ahora).toISOString());
    if (error || count === null) {
      registrarErrorIA(
        `No se han podido contar los usos de hoy: ${error ? describirErrorBd(error) : "sin conteo"}`,
      );
      return null;
    }
    return count;
  } catch (error) {
    registrarErrorIA(`No se han podido contar los usos de hoy: ${describirErrorBd(error)}`);
    return null;
  }
}

/** Apunta un uso de la IA. Devuelve false si no se ha podido (p. ej., límite en la base de datos). */
export async function registrarUsoIA(cliente: ClienteUsos, userId: string): Promise<boolean> {
  try {
    const { error } = await cliente.from("usos_ia").insert({ user_id: userId });
    if (error) {
      registrarErrorIA(`No se ha podido apuntar el uso: ${describirErrorBd(error)}`);
      return false;
    }
    return true;
  } catch (error) {
    registrarErrorIA(`No se ha podido apuntar el uso: ${describirErrorBd(error)}`);
    return false;
  }
}

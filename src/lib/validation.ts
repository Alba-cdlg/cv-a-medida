// Validación de datos de entrada. Funciones puras: sin Supabase, sin IA y sin Next.
// Los límites deben coincidir con los `check` de supabase/schema.sql.
// El equipo añade aquí la validación de cada nueva entidad (perfil, elementos, versiones...).

export const LIMITES = {
  passwordMinima: 8,
} as const;

export type Errores = Record<string, string>;
export type Resultado<T> = { ok: true; datos: T } | { ok: false; errores: Errores };

/** Convierte un valor de FormData (string, File o null) en texto sin espacios sobrantes. */
export function texto(valor: unknown): string {
  return typeof valor === "string" ? valor.trim() : "";
}

const PATRON_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function esUuid(valor: unknown): valor is string {
  return typeof valor === "string" && PATRON_UUID.test(valor);
}

export type DatosAcceso = { email: string; password: string };

const PATRON_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validarAcceso(
  entrada: { email?: unknown; password?: unknown },
  modo: "entrar" | "registro",
): Resultado<DatosAcceso> {
  const errores: Errores = {};
  const email = texto(entrada.email).toLowerCase();
  const password = typeof entrada.password === "string" ? entrada.password : "";

  if (!PATRON_EMAIL.test(email)) errores.email = "Escribe un correo electrónico válido.";

  if (password === "") errores.password = "Escribe tu contraseña.";
  else if (modo === "registro" && password.length < LIMITES.passwordMinima)
    errores.password = `La contraseña debe tener al menos ${LIMITES.passwordMinima} caracteres.`;

  if (Object.keys(errores).length > 0) return { ok: false, errores };
  return { ok: true, datos: { email, password } };
}

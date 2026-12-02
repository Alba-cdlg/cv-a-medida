// Validación de datos de entrada. Funciones puras: sin Supabase, sin IA y sin Next.
// Los límites deben coincidir con los `check` de supabase/schema.sql.
// El equipo añade aquí la validación de cada nueva entidad (perfil, elementos, versiones...).

export const LIMITES = {
  passwordMinima: 8,
} as const;

export type Errores = Record<string, string>;
export type Resultado<T> = { ok: true; datos: T } | { ok: false; errores: Errores };

/**
 * Convierte un valor de FormData (string, File o null) en texto sin espacios sobrantes.
 * Los saltos de línea `\r\n` y `\r` (como los envía un `<textarea>`) se dejan en `\n`,
 * para que la longitud validada coincida con la que cuenta el navegador y con la guardada.
 */
export function texto(valor: unknown): string {
  return typeof valor === "string" ? valor.replace(/\r\n?/g, "\n").trim() : "";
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

// ---------------------------------------------------------------------------
// Perfil (tabla `perfiles`)
// ---------------------------------------------------------------------------

/** Límites del perfil. Iguales a los `check` de la tabla `perfiles` en schema.sql. */
export const LIMITES_PERFIL = {
  nombre: 100,
  titular: 150,
  correo: 254,
  telefonoMinimo: 6,
  telefono: 30,
  ubicacion: 100,
  resumen: 2000,
  enlace: 300,
} as const;

/** Datos del perfil ya validados. Los campos opcionales vacíos son `null`. */
export type DatosPerfil = {
  nombre: string;
  titular: string | null;
  correo_contacto: string | null;
  telefono: string | null;
  ubicacion: string | null;
  resumen: string | null;
  linkedin: string | null;
  github: string | null;
  portfolio: string | null;
};

export type EntradaPerfil = Partial<Record<keyof DatosPerfil, unknown>>;

/** Longitud en caracteres reales (igual que `char_length` de Postgres). */
export function longitud(valor: string): number {
  return Array.from(valor).length;
}

const PATRON_TELEFONO = /^[0-9+() .-]+$/;

/**
 * Normaliza un enlace: si no lleva protocolo se le añade `https://`.
 * Devuelve `null` si no es una dirección web válida (http o https con dominio).
 */
export function normalizarEnlace(valor: string): string | null {
  const conProtocolo = /^https?:\/\//i.test(valor) ? valor : `https://${valor}`;
  if (/\s/.test(conProtocolo)) return null;
  try {
    const url = new URL(conProtocolo);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (!url.hostname.includes(".")) return null;
    return conProtocolo;
  } catch {
    return null;
  }
}

export function validarPerfil(entrada: EntradaPerfil): Resultado<DatosPerfil> {
  const errores: Errores = {};
  const opcional = (v: string) => (v === "" ? null : v);

  const nombre = texto(entrada.nombre);
  if (nombre === "") errores.nombre = "Escribe tu nombre.";
  else if (longitud(nombre) > LIMITES_PERFIL.nombre)
    errores.nombre = `El nombre no puede pasar de ${LIMITES_PERFIL.nombre} caracteres.`;

  const titular = texto(entrada.titular);
  if (longitud(titular) > LIMITES_PERFIL.titular)
    errores.titular = `El titular no puede pasar de ${LIMITES_PERFIL.titular} caracteres.`;

  const correo = texto(entrada.correo_contacto);
  if (correo !== "" && (!PATRON_EMAIL.test(correo) || longitud(correo) > LIMITES_PERFIL.correo))
    errores.correo_contacto = "Escribe un correo electrónico válido.";

  const telefono = texto(entrada.telefono);
  if (
    telefono !== "" &&
    (!PATRON_TELEFONO.test(telefono) ||
      telefono.length < LIMITES_PERFIL.telefonoMinimo ||
      telefono.length > LIMITES_PERFIL.telefono)
  )
    errores.telefono = `Escribe un teléfono válido: entre ${LIMITES_PERFIL.telefonoMinimo} y ${LIMITES_PERFIL.telefono} caracteres, solo números, espacios y + ( ) - .`;

  const ubicacion = texto(entrada.ubicacion);
  if (longitud(ubicacion) > LIMITES_PERFIL.ubicacion)
    errores.ubicacion = `La ubicación no puede pasar de ${LIMITES_PERFIL.ubicacion} caracteres.`;

  const resumen = texto(entrada.resumen);
  if (longitud(resumen) > LIMITES_PERFIL.resumen)
    errores.resumen = `El resumen no puede pasar de ${LIMITES_PERFIL.resumen} caracteres.`;

  const enlaces = { linkedin: "", github: "", portfolio: "" };
  for (const campo of ["linkedin", "github", "portfolio"] as const) {
    const valor = texto(entrada[campo]);
    if (valor === "") continue;
    const normalizado = normalizarEnlace(valor);
    if (normalizado === null)
      errores[campo] = "Escribe una dirección web válida, por ejemplo https://ejemplo.com.";
    else if (longitud(normalizado) > LIMITES_PERFIL.enlace)
      errores[campo] = `El enlace no puede pasar de ${LIMITES_PERFIL.enlace} caracteres.`;
    else enlaces[campo] = normalizado;
  }

  if (Object.keys(errores).length > 0) return { ok: false, errores };
  return {
    ok: true,
    datos: {
      nombre,
      titular: opcional(titular),
      correo_contacto: opcional(correo),
      telefono: opcional(telefono),
      ubicacion: opcional(ubicacion),
      resumen: opcional(resumen),
      linkedin: opcional(enlaces.linkedin),
      github: opcional(enlaces.github),
      portfolio: opcional(enlaces.portfolio),
    },
  };
}

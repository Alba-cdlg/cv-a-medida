/** Secciones del panel que muestran un contador. */
export type SeccionContador = "elementos" | "versiones" | "candidaturas";

/** Lo que devuelve un conteo de Supabase (`select(..., { count: "exact", head: true })`). */
export type ResultadoConteo = { count: number | null; error: unknown };

/** Qué enseña la ficha del panel según el resultado del conteo. */
export type EstadoContador =
  | { tipo: "error"; aviso: string }
  | { tipo: "vacio"; numero: 0; etiqueta: string; frase: string }
  | { tipo: "numero"; numero: number; etiqueta: string };

const TEXTOS: Record<
  SeccionContador,
  { singular: string; plural: string; vacio: string; aviso: string }
> = {
  elementos: {
    singular: "elemento guardado",
    plural: "elementos guardados",
    vacio: "Aún no has guardado nada: empieza por añadir tu experiencia en Mi información.",
    aviso: "No hemos podido cargar cuántos elementos tienes. Recarga la página en un momento.",
  },
  versiones: {
    singular: "versión del CV",
    plural: "versiones del CV",
    vacio:
      "Aún no tienes versiones: cuando tengas tu trayectoria guardada, crea la primera eligiendo qué partes entran.",
    aviso: "No hemos podido cargar cuántas versiones tienes. Recarga la página en un momento.",
  },
  candidaturas: {
    singular: "candidatura registrada",
    plural: "candidaturas registradas",
    vacio: "Aún no has registrado candidaturas: apunta la primera cuando envíes un CV.",
    aviso: "No hemos podido cargar cuántas candidaturas tienes. Recarga la página en un momento.",
  },
};

/**
 * Decide qué muestra la ficha de una sección del panel. Si el conteo ha fallado o no es un
 * entero válido, devuelve un aviso (sin datos técnicos) en lugar de un número falso.
 */
export function estadoContador(seccion: SeccionContador, conteo: ResultadoConteo): EstadoContador {
  const textos = TEXTOS[seccion];
  const { count, error } = conteo;
  if (error || typeof count !== "number" || !Number.isInteger(count) || count < 0) {
    return { tipo: "error", aviso: textos.aviso };
  }
  if (count === 0) {
    return { tipo: "vacio", numero: 0, etiqueta: textos.plural, frase: textos.vacio };
  }
  return { tipo: "numero", numero: count, etiqueta: count === 1 ? textos.singular : textos.plural };
}

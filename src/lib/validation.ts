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

// ---------------------------------------------------------------------------
// Elementos de la trayectoria (tabla `elementos`)
// ---------------------------------------------------------------------------

/** Tipos de elemento. Iguales al `check` de `elementos.tipo` en schema.sql. */
export const TIPOS_ELEMENTO = ["experiencia", "formacion", "curso", "proyecto", "aptitud"] as const;
export type TipoElemento = (typeof TIPOS_ELEMENTO)[number];

/** Límites de los elementos. Iguales a los `check` de la tabla `elementos` en schema.sql. */
export const LIMITES_ELEMENTO = {
  titulo: 150,
  entidad: 150,
  descripcion: 2000,
  enlace: 300,
  etiquetas: 15,
  etiqueta: 40,
  anioMinimo: 1900,
  anioMaximo: 2100,
} as const;

/**
 * Datos de un elemento ya validados. Las fechas son el día 1 del mes (`AAAA-MM-01`):
 * en un CV basta con mes y año. `fecha_fin` null con `fecha_inicio` = "actualidad".
 */
export type DatosElemento = {
  tipo: TipoElemento;
  titulo: string;
  entidad: string | null;
  fecha_inicio: string | null;
  fecha_fin: string | null;
  descripcion: string | null;
  enlace: string | null;
  etiquetas: string[];
};

export type EntradaElemento = Partial<Record<keyof DatosElemento, unknown>>;

export function esTipoElemento(valor: unknown): valor is TipoElemento {
  return typeof valor === "string" && (TIPOS_ELEMENTO as readonly string[]).includes(valor);
}

/**
 * Convierte el texto del formulario ("IA, Python , ia,,") en una lista de etiquetas:
 * separadas por comas, sin espacios en los extremos (y los interiores repetidos en uno),
 * sin vacías y sin duplicadas sin distinguir mayúsculas (se queda la primera que aparece).
 */
export function parsearEtiquetas(valor: unknown): string[] {
  const vistas = new Set<string>();
  const etiquetas: string[] = [];
  for (const trozo of texto(valor).split(",")) {
    const etiqueta = trozo.replace(/\s+/g, " ").trim();
    if (etiqueta === "") continue;
    const clave = etiqueta.toLowerCase();
    if (vistas.has(clave)) continue;
    vistas.add(clave);
    etiquetas.push(etiqueta);
  }
  return etiquetas;
}

/**
 * Indica si una etiqueta lleva «y» o «e» como palabra suelta entre otras palabras
 * («Datos y Web», «Diseño e ilustración»): puede que sean dos etiquetas sin separar.
 * Solo sirve para avisar; no se parte nunca, porque hay etiquetas legítimas así
 * («Atención al cliente y ventas»).
 */
export function pareceVariasEtiquetas(etiqueta: string): boolean {
  return /\S\s+[ye]\s+\S/i.test(etiqueta);
}

export type VistaEtiqueta = { texto: string; conConjuncion: boolean; demasiadoLarga: boolean };

/** Vista previa de lo que se guardará en el campo de etiquetas, con sus avisos. */
export type VistaEtiquetas = {
  etiquetas: VistaEtiqueta[];
  superaMaximo: boolean;
  hayConjuncion: boolean;
  hayLargas: boolean;
};

/**
 * Prepara la vista previa del campo de etiquetas con la misma función que usa el servidor
 * (`parsearEtiquetas`), para que lo que se ve sea exactamente lo que se guarda.
 */
export function vistaPreviaEtiquetas(valor: unknown): VistaEtiquetas {
  const etiquetas = parsearEtiquetas(valor).map((e) => ({
    texto: e,
    conConjuncion: pareceVariasEtiquetas(e),
    demasiadoLarga: longitud(e) > LIMITES_ELEMENTO.etiqueta,
  }));
  return {
    etiquetas,
    superaMaximo: etiquetas.length > LIMITES_ELEMENTO.etiquetas,
    hayConjuncion: etiquetas.some((e) => e.conConjuncion),
    hayLargas: etiquetas.some((e) => e.demasiadoLarga),
  };
}

/**
 * Convierte un mes escrito como `AAAA-MM` (lo que envía `<input type="month">`) o `MM/AAAA`
 * en la fecha `AAAA-MM-01`. Devuelve `null` si no es un mes válido dentro de los límites.
 */
export function parsearMes(valor: string): string | null {
  let anio: number;
  let mes: number;
  const iso = /^(\d{4})-(\d{1,2})$/.exec(valor);
  const espanol = /^(\d{1,2})\/(\d{4})$/.exec(valor);
  if (iso) {
    anio = Number(iso[1]);
    mes = Number(iso[2]);
  } else if (espanol) {
    anio = Number(espanol[2]);
    mes = Number(espanol[1]);
  } else return null;
  if (mes < 1 || mes > 12) return null;
  if (anio < LIMITES_ELEMENTO.anioMinimo || anio > LIMITES_ELEMENTO.anioMaximo) return null;
  return `${anio}-${String(mes).padStart(2, "0")}-01`;
}

export function validarElemento(entrada: EntradaElemento): Resultado<DatosElemento> {
  const errores: Errores = {};
  const opcional = (v: string) => (v === "" ? null : v);

  const tipo = texto(entrada.tipo);
  if (!esTipoElemento(tipo)) errores.tipo = "Elige un tipo de la lista.";

  const titulo = texto(entrada.titulo);
  if (titulo === "") errores.titulo = "Escribe un título.";
  else if (longitud(titulo) > LIMITES_ELEMENTO.titulo)
    errores.titulo = `El título no puede pasar de ${LIMITES_ELEMENTO.titulo} caracteres.`;

  const entidad = texto(entrada.entidad);
  if (longitud(entidad) > LIMITES_ELEMENTO.entidad)
    errores.entidad = `La entidad no puede pasar de ${LIMITES_ELEMENTO.entidad} caracteres.`;

  const formatoMes = `Escribe el mes como AAAA-MM (por ejemplo 2023-09), entre ${LIMITES_ELEMENTO.anioMinimo} y ${LIMITES_ELEMENTO.anioMaximo}.`;
  const inicioTexto = texto(entrada.fecha_inicio);
  const finTexto = texto(entrada.fecha_fin);
  const fechaInicio = inicioTexto === "" ? null : parsearMes(inicioTexto);
  const fechaFin = finTexto === "" ? null : parsearMes(finTexto);
  if (inicioTexto !== "" && fechaInicio === null) errores.fecha_inicio = formatoMes;
  if (finTexto !== "" && fechaFin === null) errores.fecha_fin = formatoMes;
  else if (fechaFin !== null && inicioTexto === "")
    errores.fecha_fin = "Si pones fecha de fin, pon también la de inicio.";
  else if (fechaFin !== null && fechaInicio !== null && fechaFin < fechaInicio)
    errores.fecha_fin = "La fecha de fin no puede ser anterior a la de inicio.";

  const descripcion = texto(entrada.descripcion);
  if (longitud(descripcion) > LIMITES_ELEMENTO.descripcion)
    errores.descripcion = `La descripción no puede pasar de ${LIMITES_ELEMENTO.descripcion} caracteres.`;

  let enlace: string | null = null;
  const enlaceTexto = texto(entrada.enlace);
  if (enlaceTexto !== "") {
    enlace = normalizarEnlace(enlaceTexto);
    if (enlace === null)
      errores.enlace = "Escribe una dirección web válida, por ejemplo https://ejemplo.com.";
    else if (longitud(enlace) > LIMITES_ELEMENTO.enlace)
      errores.enlace = `El enlace no puede pasar de ${LIMITES_ELEMENTO.enlace} caracteres.`;
  }

  const etiquetas = parsearEtiquetas(entrada.etiquetas);
  if (etiquetas.length > LIMITES_ELEMENTO.etiquetas)
    errores.etiquetas = `Puedes poner como máximo ${LIMITES_ELEMENTO.etiquetas} etiquetas.`;
  else if (etiquetas.some((e) => longitud(e) > LIMITES_ELEMENTO.etiqueta))
    errores.etiquetas = `Cada etiqueta puede tener como máximo ${LIMITES_ELEMENTO.etiqueta} caracteres.`;

  if (Object.keys(errores).length > 0 || !esTipoElemento(tipo)) return { ok: false, errores };
  return {
    ok: true,
    datos: {
      tipo,
      titulo,
      entidad: opcional(entidad),
      fecha_inicio: fechaInicio,
      fecha_fin: fechaFin,
      descripcion: opcional(descripcion),
      enlace,
      etiquetas,
    },
  };
}

/**
 * Lee la etiqueta del filtro del listado (parámetro `?etiqueta=` de la URL). Acepta el valor
 * tal cual llega de `searchParams` (texto, lista o nada; de una lista usa el primero).
 * Devuelve la etiqueta limpia como la guarda `parsearEtiquetas`, o `null` si no hay filtro
 * válido: vacía, con comas o más larga que una etiqueta guardada.
 */
export function validarFiltroEtiqueta(valor: unknown): string | null {
  const bruto = Array.isArray(valor) ? valor[0] : valor;
  const etiqueta = texto(bruto).replace(/\s+/g, " ");
  if (etiqueta === "" || etiqueta.includes(",")) return null;
  if (longitud(etiqueta) > LIMITES_ELEMENTO.etiqueta) return null;
  return etiqueta;
}

// ---------------------------------------------------------------------------
// Versiones del CV (tabla `versiones`)
// ---------------------------------------------------------------------------

/** Plantillas del CV. Iguales al `check` de `versiones.plantilla` en schema.sql. */
export const PLANTILLAS = ["clasica", "moderna", "ats"] as const;
export type Plantilla = (typeof PLANTILLAS)[number];

/**
 * Límites de las versiones. Iguales a los `check` de la tabla `versiones` en schema.sql
 * (las etiquetas usan los mismos límites que las de los elementos). La base de datos admite
 * una lista de elementos vacía (al borrar elementos se quitan de las versiones), pero al
 * crear una versión la app pide al menos uno.
 */
export const LIMITES_VERSION = {
  nombre: 100,
  titular: LIMITES_PERFIL.titular,
  resumen: 2000,
  etiquetas: LIMITES_ELEMENTO.etiquetas,
  etiqueta: LIMITES_ELEMENTO.etiqueta,
  elementosMinimo: 1,
  elementos: 200,
} as const;

/** Datos de una versión ya validados. `elementos` son ids únicos, en el orden recibido. */
export type DatosVersion = {
  nombre: string;
  plantilla: Plantilla;
  etiquetas: string[];
  titular: string | null;
  resumen: string | null;
  elementos: string[];
};

/** Entrada de una versión: `etiquetas` y `elementos` como llegan de `formData.getAll()`. */
export type EntradaVersion = {
  nombre?: unknown;
  plantilla?: unknown;
  etiquetas?: unknown[];
  titular?: unknown;
  resumen?: unknown;
  elementos?: unknown[];
};

export function esPlantilla(valor: unknown): valor is Plantilla {
  return typeof valor === "string" && (PLANTILLAS as readonly string[]).includes(valor);
}

export function validarVersion(entrada: EntradaVersion): Resultado<DatosVersion> {
  const errores: Errores = {};

  const nombre = texto(entrada.nombre);
  if (nombre === "") errores.nombre = "Escribe un nombre para la versión.";
  else if (longitud(nombre) > LIMITES_VERSION.nombre)
    errores.nombre = `El nombre no puede pasar de ${LIMITES_VERSION.nombre} caracteres.`;

  const plantilla = texto(entrada.plantilla);
  if (!esPlantilla(plantilla)) errores.plantilla = "Elige una plantilla de la lista.";

  // Cada etiqueta llega en un valor aparte; se limpian igual que las de los elementos.
  const etiquetas = parsearEtiquetas(
    (entrada.etiquetas ?? []).map((e) => (typeof e === "string" ? e : "")).join(","),
  );
  if (etiquetas.length > LIMITES_VERSION.etiquetas)
    errores.etiquetas = `Puedes elegir como máximo ${LIMITES_VERSION.etiquetas} etiquetas.`;
  else if (etiquetas.some((e) => longitud(e) > LIMITES_VERSION.etiqueta))
    errores.etiquetas = `Cada etiqueta puede tener como máximo ${LIMITES_VERSION.etiqueta} caracteres.`;

  const titular = texto(entrada.titular);
  if (longitud(titular) > LIMITES_VERSION.titular)
    errores.titular = `El titular no puede pasar de ${LIMITES_VERSION.titular} caracteres.`;

  const resumen = texto(entrada.resumen);
  if (longitud(resumen) > LIMITES_VERSION.resumen)
    errores.resumen = `El resumen no puede pasar de ${LIMITES_VERSION.resumen} caracteres.`;

  // Ids en minúsculas (como los devuelve Postgres) y sin repetir, en el orden recibido.
  const brutos = entrada.elementos ?? [];
  const elementos = [...new Set(brutos.filter(esUuid).map((id) => id.toLowerCase()))];
  if (!brutos.every(esUuid))
    errores.elementos = "Algún elemento elegido no es válido. Recarga la página y vuelve a elegirlos.";
  else if (elementos.length < LIMITES_VERSION.elementosMinimo)
    errores.elementos = "Elige al menos un elemento de tu trayectoria.";
  else if (elementos.length > LIMITES_VERSION.elementos)
    errores.elementos = `Puedes incluir como máximo ${LIMITES_VERSION.elementos} elementos.`;

  if (Object.keys(errores).length > 0 || !esPlantilla(plantilla)) return { ok: false, errores };
  return {
    ok: true,
    datos: {
      nombre,
      plantilla,
      etiquetas,
      titular: titular === "" ? null : titular,
      resumen: resumen === "" ? null : resumen,
      elementos,
    },
  };
}

/**
 * Orden propuesto para los elementos de una versión (campo `orden` del formulario de la
 * versión adaptada a una oferta). Opcional: sin valores, la versión usa el orden del CV.
 * Ids en minúsculas y sin repetir, en el orden recibido. Solo indica el orden: los elementos
 * incluidos son los de `validarVersion`, y los ids que no estén entre ellos se ignoran.
 */
export function validarOrden(valores: unknown[]): Resultado<string[]> {
  if (!valores.every(esUuid))
    return {
      ok: false,
      errores: { elementos: "El orden de los elementos no es válido. Recarga la página y vuelve a probar." },
    };
  const orden = [...new Set(valores.map((id) => id.toLowerCase()))];
  if (orden.length > LIMITES_VERSION.elementos)
    return {
      ok: false,
      errores: { elementos: `Puedes incluir como máximo ${LIMITES_VERSION.elementos} elementos.` },
    };
  return { ok: true, datos: orden };
}

// ---------------------------------------------------------------------------
// Oferta de empleo para adaptar una versión con IA (no se guarda)
// ---------------------------------------------------------------------------

/** Límites del texto de una oferta pegada para la IA. */
export const LIMITES_OFERTA = {
  minimo: 30,
  maximo: 10000,
} as const;

/**
 * Texto de la oferta pegado por la persona. Normaliza los saltos de línea (como `texto`)
 * para que la longitud coincida con la que cuenta el `maxLength` del navegador.
 */
export function validarOferta(valor: unknown): Resultado<string> {
  const oferta = texto(valor);
  if (oferta === "")
    return { ok: false, errores: { oferta: "Pega el texto de la oferta de empleo." } };
  const n = longitud(oferta);
  if (n < LIMITES_OFERTA.minimo)
    return {
      ok: false,
      errores: {
        oferta: `El texto es demasiado corto para una oferta: pega al menos ${LIMITES_OFERTA.minimo} caracteres.`,
      },
    };
  if (n > LIMITES_OFERTA.maximo)
    return {
      ok: false,
      errores: { oferta: `La oferta no puede pasar de ${LIMITES_OFERTA.maximo} caracteres.` },
    };
  return { ok: true, datos: oferta };
}

// ---------------------------------------------------------------------------
// Importar un CV con IA (C3): texto pegado (no se guarda) y lo que se marca para guardar
// ---------------------------------------------------------------------------

/** Límites del texto de un CV pegado para importarlo con la IA. */
export const LIMITES_TEXTO_CV = {
  minimo: 50,
  maximo: 15000,
} as const;

/**
 * Texto del CV pegado por la persona. Normaliza los saltos de línea (como `texto`) para que
 * la longitud coincida con la que cuenta el `maxLength` del navegador.
 */
export function validarTextoCv(valor: unknown): Resultado<string> {
  const cv = texto(valor);
  if (cv === "") return { ok: false, errores: { texto: "Pega el texto de tu CV." } };
  const n = longitud(cv);
  if (n < LIMITES_TEXTO_CV.minimo)
    return {
      ok: false,
      errores: {
        texto: `El texto es demasiado corto para un CV: pega al menos ${LIMITES_TEXTO_CV.minimo} caracteres.`,
      },
    };
  if (n > LIMITES_TEXTO_CV.maximo)
    return {
      ok: false,
      errores: { texto: `El texto del CV no puede pasar de ${LIMITES_TEXTO_CV.maximo} caracteres.` },
    };
  return { ok: true, datos: cv };
}

/**
 * Campos del perfil que puede proponer la importación. Nunca correo, teléfono ni ubicación
 * (D10: no se mandan a la IA ni se le piden).
 */
export const CAMPOS_PERFIL_IMPORTABLES = [
  "nombre",
  "titular",
  "resumen",
  "linkedin",
  "github",
  "portfolio",
] as const;
export type CampoPerfilImportable = (typeof CAMPOS_PERFIL_IMPORTABLES)[number];

/** Máximo de elementos que se pueden guardar de una importación. */
export const LIMITES_IMPORTACION = { elementos: 100 } as const;

/** Lo que llega al pulsar «Guardar seleccionados». */
export type EntradaImportacion = {
  /** Un texto JSON por elemento marcado (valores como los del formulario de elemento). */
  elementos: unknown[];
  /** Solo los campos del perfil marcados. */
  perfil: Partial<Record<CampoPerfilImportable, unknown>>;
};

export type DatosImportacion = {
  elementos: DatosElemento[];
  /** Solo los campos marcados y con valor, ya validados y normalizados. */
  perfil: Partial<Pick<DatosPerfil, CampoPerfilImportable>>;
};

function leerObjetoJson(valor: unknown): Record<string, unknown> | null {
  if (typeof valor !== "string") return null;
  try {
    const json: unknown = JSON.parse(valor);
    return typeof json === "object" && json !== null && !Array.isArray(json)
      ? (json as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/**
 * Vuelve a validar en el servidor lo marcado en la revisión de una importación (D4: no se
 * confía en lo que vuelve del navegador). Cada elemento pasa por `validarElemento` y los
 * campos del perfil por `validarPerfil` (mismas reglas y límites que al editarlos a mano).
 * Un campo del perfil marcado pero vacío se ignora. Si no hay nada marcado, o algo no es
 * válido, no se devuelve nada para guardar.
 */
export function validarImportacion(entrada: EntradaImportacion): Resultado<DatosImportacion> {
  const errores: Errores = {};

  const elementos: DatosElemento[] = [];
  if (entrada.elementos.length > LIMITES_IMPORTACION.elementos)
    errores.elementos = `Puedes guardar como máximo ${LIMITES_IMPORTACION.elementos} elementos a la vez.`;
  else
    for (const valor of entrada.elementos) {
      const objeto = leerObjetoJson(valor);
      const r = objeto === null ? null : validarElemento(objeto);
      if (r === null || !r.ok) {
        errores.elementos =
          "Algún elemento marcado no es válido. Vuelve a pedir la propuesta e inténtalo de nuevo.";
        break;
      }
      elementos.push(r.datos);
    }

  // Solo los campos marcados con valor. Se validan con `validarPerfil` (el nombre es
  // obligatorio allí: si no se ha marcado, se pasa uno provisional que no se usa).
  const presentes = CAMPOS_PERFIL_IMPORTABLES.filter((c) => texto(entrada.perfil[c]) !== "");
  const perfil: Partial<Pick<DatosPerfil, CampoPerfilImportable>> = {};
  if (presentes.length > 0) {
    const r = validarPerfil({
      nombre: "-",
      ...Object.fromEntries(presentes.map((c) => [c, entrada.perfil[c]])),
    });
    if (!r.ok)
      errores.perfil =
        "Algún dato del perfil marcado no es válido. Vuelve a pedir la propuesta e inténtalo de nuevo.";
    else
      for (const c of presentes) {
        const valor = r.datos[c];
        if (valor !== null) perfil[c] = valor;
      }
  }

  if (Object.keys(errores).length > 0) return { ok: false, errores };
  if (elementos.length === 0 && presentes.length === 0)
    return {
      ok: false,
      errores: { seleccion: "Marca al menos un elemento o un dato del perfil para guardarlo." },
    };
  return { ok: true, datos: { elementos, perfil } };
}

// ---------------------------------------------------------------------------
// Candidaturas (tabla `candidaturas`)
// ---------------------------------------------------------------------------

/** Estados de una candidatura, en orden. Iguales al `check` de `candidaturas.estado`. */
export const ESTADOS_CANDIDATURA = [
  "pendiente",
  "enviada",
  "entrevista",
  "oferta",
  "descartada",
] as const;
export type EstadoCandidatura = (typeof ESTADOS_CANDIDATURA)[number];

/** Límites de las candidaturas. Iguales a los `check` de la tabla `candidaturas` en schema.sql. */
export const LIMITES_CANDIDATURA = {
  empresa: 150,
  puesto: 150,
  enlace: 300,
  notas: 2000,
  anioMinimo: 1900,
  anioMaximo: 2100,
} as const;

/** Datos de una candidatura ya validados. `fecha` es `AAAA-MM-DD`; opcionales vacíos = null. */
export type DatosCandidatura = {
  empresa: string;
  puesto: string;
  enlace: string | null;
  fecha: string;
  estado: EstadoCandidatura;
  version_id: string | null;
  notas: string | null;
};

export type EntradaCandidatura = Partial<Record<keyof DatosCandidatura, unknown>>;

export function esEstadoCandidatura(valor: unknown): valor is EstadoCandidatura {
  return typeof valor === "string" && (ESTADOS_CANDIDATURA as readonly string[]).includes(valor);
}

/**
 * Comprueba un día escrito como `AAAA-MM-DD` (lo que envía `<input type="date">`): que exista
 * de verdad (nada de 30 de febrero) y que esté entre los años de LIMITES_CANDIDATURA.
 * Devuelve la fecha tal cual o `null` si no es válida.
 */
export function parsearDia(valor: string): string | null {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor);
  if (!partes) return null;
  const anio = Number(partes[1]);
  const mes = Number(partes[2]);
  const dia = Number(partes[3]);
  if (anio < LIMITES_CANDIDATURA.anioMinimo || anio > LIMITES_CANDIDATURA.anioMaximo) return null;
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  if (fecha.getUTCMonth() !== mes - 1 || fecha.getUTCDate() !== dia) return null;
  return valor;
}

export function validarCandidatura(entrada: EntradaCandidatura): Resultado<DatosCandidatura> {
  const errores: Errores = {};
  const opcional = (v: string) => (v === "" ? null : v);

  const empresa = texto(entrada.empresa);
  if (empresa === "") errores.empresa = "Escribe el nombre de la empresa.";
  else if (longitud(empresa) > LIMITES_CANDIDATURA.empresa)
    errores.empresa = `La empresa no puede pasar de ${LIMITES_CANDIDATURA.empresa} caracteres.`;

  const puesto = texto(entrada.puesto);
  if (puesto === "") errores.puesto = "Escribe el puesto.";
  else if (longitud(puesto) > LIMITES_CANDIDATURA.puesto)
    errores.puesto = `El puesto no puede pasar de ${LIMITES_CANDIDATURA.puesto} caracteres.`;

  let enlace: string | null = null;
  const enlaceTexto = texto(entrada.enlace);
  if (enlaceTexto !== "") {
    enlace = normalizarEnlace(enlaceTexto);
    if (enlace === null)
      errores.enlace = "Escribe una dirección web válida, por ejemplo https://ejemplo.com/oferta.";
    else if (longitud(enlace) > LIMITES_CANDIDATURA.enlace)
      errores.enlace = `El enlace no puede pasar de ${LIMITES_CANDIDATURA.enlace} caracteres.`;
  }

  const fechaTexto = texto(entrada.fecha);
  const fecha = fechaTexto === "" ? null : parsearDia(fechaTexto);
  if (fechaTexto === "") errores.fecha = "Escribe la fecha de la candidatura.";
  else if (fecha === null)
    errores.fecha = `Escribe una fecha válida como AAAA-MM-DD (por ejemplo 2026-03-15), entre ${LIMITES_CANDIDATURA.anioMinimo} y ${LIMITES_CANDIDATURA.anioMaximo}.`;

  const estado = texto(entrada.estado);
  if (!esEstadoCandidatura(estado)) errores.estado = "Elige un estado de la lista.";

  // Versión opcional: vacío = sin versión. Que sea de la persona lo comprueba la acción
  // (y la política de schema.sql).
  const versionTexto = texto(entrada.version_id);
  if (versionTexto !== "" && !esUuid(versionTexto))
    errores.version_id = "Elige una versión de la lista.";

  const notas = texto(entrada.notas);
  if (longitud(notas) > LIMITES_CANDIDATURA.notas)
    errores.notas = `Las notas no pueden pasar de ${LIMITES_CANDIDATURA.notas} caracteres.`;

  if (Object.keys(errores).length > 0 || !esEstadoCandidatura(estado) || fecha === null)
    return { ok: false, errores };
  return {
    ok: true,
    datos: {
      empresa,
      puesto,
      enlace,
      fecha,
      estado,
      version_id: versionTexto === "" ? null : versionTexto.toLowerCase(),
      notas: opcional(notas),
    },
  };
}

/**
 * Lee el estado del filtro del listado (parámetro `?estado=` de la URL). Acepta el valor tal
 * cual llega de `searchParams` (de una lista usa el primero). Devuelve el estado o `null` si
 * no hay filtro válido.
 */
export function validarFiltroEstado(valor: unknown): EstadoCandidatura | null {
  const bruto = Array.isArray(valor) ? valor[0] : valor;
  const estado = texto(bruto);
  return esEstadoCandidatura(estado) ? estado : null;
}

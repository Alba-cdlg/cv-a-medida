// Validación de lo que devuelve la IA (funciones puras). Nada de la IA se usa sin pasar
// por aquí; si no es válido, se muestra un error amable y no se guarda nada.

import { LIMITES_VERSION } from "@/lib/validation";
import type { DatosPersonaIA } from "./prompts";

/** Convierte el texto de la IA en JSON. Acepta que venga dentro de ```json ... ```. null si no es JSON. */
export function extraerJson(texto: string): unknown {
  let limpio = texto.trim();
  const bloque = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(limpio);
  if (bloque) limpio = bloque[1];
  if (limpio === "") return null;
  try {
    return JSON.parse(limpio) as unknown;
  } catch {
    return null;
  }
}

/** true si es un objeto JSON (no null ni array). */
export function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

/**
 * Lee un texto opcional de la respuesta: recorta espacios; vacío o que no sea texto = null.
 * Si pasa de `maximo` caracteres se corta (la persona lo revisa antes de guardar).
 */
export function leerTexto(valor: unknown, maximo: number): string | null {
  if (typeof valor !== "string") return null;
  const limpio = valor.trim();
  if (limpio === "") return null;
  return Array.from(limpio).slice(0, maximo).join("");
}

/**
 * Lee una lista de textos: ignora lo que no sea texto, vacíos y repetidos (sin distinguir
 * mayúsculas) y se queda con los `maximo` primeros, cada uno de `maximoLongitud` como mucho.
 */
export function leerListaTextos(valor: unknown, maximo: number, maximoLongitud: number): string[] {
  if (!Array.isArray(valor)) return [];
  const vistos = new Set<string>();
  const lista: string[] = [];
  for (const item of valor) {
    if (lista.length >= maximo) break;
    const texto = leerTexto(item, maximoLongitud);
    if (texto === null) continue;
    const clave = texto.toLocaleLowerCase("es");
    if (vistos.has(clave)) continue;
    vistos.add(clave);
    lista.push(texto);
  }
  return lista;
}

/**
 * Valor de un campo de la respuesta de la IA por su nombre corto (C2.5, el del esquema) o,
 * si no viene, por su nombre largo (forma anterior). undefined si no está ninguno.
 */
export function leerCampo(json: Record<string, unknown>, corto: string, largo: string): unknown {
  return json[corto] !== undefined ? json[corto] : json[largo];
}

/**
 * Interpreta el texto de la IA con el validador concreto de cada tarea (C2, C3...).
 * Devuelve null si no es JSON o si el validador lo rechaza.
 */
export function validarRespuesta<T>(texto: string, validar: (json: unknown) => T | null): T | null {
  const json = extraerJson(texto);
  if (json === null) return null;
  return validar(json);
}

/** Texto en minúsculas y sin tildes, para buscar palabras sin que importen esos detalles. */
function normalizarParaBuscar(valor: string): string {
  return valor.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("es");
}

/**
 * true si `palabra` aparece en `texto` como palabra o expresión completa, sin distinguir
 * mayúsculas ni tildes ("Java" no aparece en "JavaScript"; "node.js" sí en "Node.js").
 */
export function apareceEn(palabra: string, texto: string): boolean {
  const buscada = normalizarParaBuscar(palabra.trim());
  if (buscada === "") return false;
  const escapada = buscada.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^\\p{L}\\p{N}])${escapada}(?=$|[^\\p{L}\\p{N}])`, "u").test(
    normalizarParaBuscar(texto),
  );
}

/** Todo el texto de los datos de la persona enviados a la IA, para buscar palabras en él. */
export function textoDeLaPersona(datos: DatosPersonaIA): string {
  const partes: string[] = [];
  if (datos.perfil) partes.push(datos.perfil.titular ?? "", datos.perfil.resumen ?? "");
  for (const e of datos.elementos)
    partes.push(e.titulo, e.entidad ?? "", e.descripcion ?? "", ...e.etiquetas);
  return partes.filter((p) => p !== "").join("\n");
}

/** Niveles del MCER de menor a mayor. */
const NIVELES_MCER = ["a1", "a2", "b1", "b2", "c1", "c2"] as const;
const NIVEL = "(a1|a2|b1|b2|c1|c2)";
/** En los datos de la persona, estas expresiones cuentan como el nivel más alto (C2). */
const NIVEL_NATIVO = "(nativ[oa]|bilingue|lengua materna)";
/** Delante de un nivel indican una meta, no un nivel que la persona ya tiene. */
const META_ANTES = /(?:^|[^\p{L}\p{N}])(?:preparando|preparar|preparo|llegar a|alcanzar|objetivo|obtener|conseguir|sacar)(?: (?:el|la|un|una|al|nivel|del))*[ :]*$/u;
/** Detrás de un nivel indican que todavía no se tiene. */
const META_DESPUES = /^ ?\(?(?:en preparacion|en curso|pendiente)/u;

/** 0 = A1 … 5 = C2; «nativo/a», «bilingüe» y «lengua materna» = 5; cualquier otra cosa = -1. */
function valorNivel(nivel: string): number {
  if (new RegExp(`^${NIVEL_NATIVO}$`, "u").test(nivel)) return NIVELES_MCER.length - 1;
  return (NIVELES_MCER as readonly string[]).indexOf(nivel);
}

/**
 * Lee una palabra clave de idioma con nivel MCER (A1–C2). Formatos admitidos, sin distinguir
 * mayúsculas ni tildes: «Inglés B1», «inglés nivel B1», «Inglés: B1», «Inglés (B1)»,
 * «B1 de inglés», «nivel B1 de inglés». Devuelve el idioma normalizado (minúsculas, sin
 * tildes) y el nivel (0 = A1 … 5 = C2), o null si la palabra no tiene ese formato.
 */
export function leerIdiomaConNivel(palabra: string): { idioma: string; nivel: number } | null {
  const texto = normalizarParaBuscar(palabra.trim()).replace(/\s+/g, " ");
  const directo = new RegExp(`^(\\p{L}+)[\\s:,(-]*(?:nivel[\\s:]*)?${NIVEL}\\)?$`, "u").exec(texto);
  const inverso = new RegExp(`^(?:nivel )?${NIVEL} (?:de )?(\\p{L}+)$`, "u").exec(texto);
  const idioma = directo ? directo[1] : inverso ? inverso[2] : null;
  const nivel = directo ? directo[2] : inverso ? inverso[1] : null;
  if (idioma === null || nivel === null || idioma === "nivel") return null;
  return { idioma, nivel: valorNivel(nivel) };
}

/** Niveles (primer grupo con valor) de las coincidencias que no son una meta. */
function nivelesReales(texto: string, patron: RegExp): string[] {
  const niveles: string[] = [];
  for (const m of texto.matchAll(patron)) {
    const fin = m.index + m[0].length;
    if (META_ANTES.test(texto.slice(Math.max(0, m.index - 40), m.index + 1))) continue;
    if (META_DESPUES.test(texto.slice(fin))) continue;
    const nivel = m[1] ?? m[2];
    if (nivel !== undefined) niveles.push(nivel);
  }
  return niveles;
}

/**
 * Nivel (0 = A1 … 5 = C2) que tiene la persona en `idioma` según sus datos, o -1 si no
 * consta. Ante la duda prefiere «no consta» (la palabra clave sigue en la lista). Cuenta:
 * - el idioma seguido de su nivel en la misma línea: «Inglés B2», «Inglés: nivel C1»,
 *   «Inglés (B2)» (no se une un campo con el siguiente);
 *   «nativo/a», «bilingüe» o «lengua materna» valen C2, pero solo separados por espacio,
 *   «:» o «(» («Inglés, nativa en español» no cuenta);
 * - el nivel seguido de «de» y el idioma: «B2 de inglés», «nivel C1 de inglés»;
 * - en un elemento cuyo título es exactamente el idioma («Inglés»), el nivel MCER más bajo
 *   que aparezca en él («Nivel B1, preparando el C1» → B1).
 * Se ignoran los niveles que son una meta («preparando el C1», «llegar a C1», «C1 en curso»).
 */
function nivelDeLaPersona(idioma: string, datos: DatosPersonaIA): number {
  const directo = new RegExp(
    `(?:^|[^\\p{L}\\p{N}])${idioma}(?:[ \\t:,(-]*(?:nivel[ \\t:]*)?${NIVEL}|(?: ?[:(] ?| )(?:nivel:? ?)?${NIVEL_NATIVO})(?![\\p{L}\\p{N}])`,
    "gu",
  );
  const inverso = new RegExp(
    `(?:^|[^\\p{L}\\p{N}])(?:nivel )?${NIVEL} de ${idioma}(?![\\p{L}\\p{N}])`,
    "gu",
  );
  const suelto = new RegExp(`(?:^|[^\\p{L}\\p{N}])${NIVEL}(?![\\p{L}\\p{N}])`, "gu");

  const fragmentos: { texto: string; titulo: string | null }[] = [];
  if (datos.perfil)
    fragmentos.push({
      texto: [datos.perfil.titular ?? "", datos.perfil.resumen ?? ""].join("\n"),
      titulo: null,
    });
  for (const e of datos.elementos)
    fragmentos.push({
      texto: [e.titulo, e.entidad ?? "", e.descripcion ?? "", ...e.etiquetas].join("\n"),
      titulo: e.titulo,
    });

  let maximo = -1;
  for (const fragmento of fragmentos) {
    const texto = normalizarParaBuscar(fragmento.texto).replace(/[ \t]+/g, " ");
    const niveles = [...nivelesReales(texto, directo), ...nivelesReales(texto, inverso)].map(
      valorNivel,
    );
    if (fragmento.titulo !== null && normalizarParaBuscar(fragmento.titulo.trim()) === idioma) {
      const sueltos = nivelesReales(texto, suelto).map(valorNivel);
      if (sueltos.length > 0) niveles.push(Math.min(...sueltos));
    }
    for (const nivel of niveles) maximo = Math.max(maximo, nivel);
  }
  return maximo;
}

/**
 * Red de seguridad para las palabras clave que faltan: true si `palabra` es un idioma con
 * nivel MCER (ver `leerIdiomaConNivel`) y los datos de la persona tienen ese mismo idioma
 * con un nivel igual o superior. Si la persona tiene un nivel inferior, no consta nivel o es
 * otro idioma, devuelve false (la palabra sigue faltando). No cubre otros formatos de nivel
 * en la oferta (por ejemplo «inglés avanzado»): de esos se encarga la instrucción del prompt.
 */
export function idiomaConNivelCubierto(palabra: string, datos: DatosPersonaIA): boolean {
  const pedido = leerIdiomaConNivel(palabra);
  if (pedido === null) return false;
  return nivelDeLaPersona(pedido.idioma, datos) >= pedido.nivel;
}

/** Máximos de la lista de palabras clave que faltan (C2). */
export const LIMITES_PALABRAS_CLAVE = { cantidad: 30, longitud: 60 } as const;

/** Longitud máxima (en caracteres) del motivo de cada elemento propuesto (C2.4). */
export const LONGITUD_MAXIMA_MOTIVO = 200;

/** Elemento elegido por la IA, con la frase de por qué lo incluye (null si no la trae). */
export type ElementoPropuesto = { id: string; motivo: string | null };

/**
 * Lee la lista de elementos que propone la IA: cada uno como `{ "id": "...", "m": "..." }`
 * (C2.5) o `{ "id": "...", "motivo": "..." }` (C2.4). Por compatibilidad también acepta un id
 * suelto (forma anterior a la C2.4), que queda sin motivo. Comprobación de no-invención: se descartan los
 * ids que no existen en `existentes` (y con ellos su motivo), los repetidos (se queda el
 * primero, con su motivo) y lo que no tenga esa forma. El motivo se recorta a
 * `LONGITUD_MAXIMA_MOTIVO`; si falta, está vacío o no es texto, el elemento se mantiene con
 * motivo null (el motivo es solo informativo; la elección del elemento es lo que importa).
 */
export function leerElementosPropuestos(
  valor: unknown,
  existentes: Iterable<string>,
): ElementoPropuesto[] {
  if (!Array.isArray(valor)) return [];
  const validos = new Set(existentes);
  const vistos = new Set<string>();
  const resultado: ElementoPropuesto[] = [];
  for (const item of valor) {
    const crudo = typeof item === "string" ? item : esObjeto(item) ? item.id : null;
    if (typeof crudo !== "string") continue;
    const id = crudo.trim();
    if (!validos.has(id) || vistos.has(id)) continue;
    vistos.add(id);
    const motivo = esObjeto(item)
      ? leerTexto(leerCampo(item, "m", "motivo"), LONGITUD_MAXIMA_MOTIVO)
      : null;
    resultado.push({ id, motivo });
  }
  return resultado;
}

/** Propuesta de versión adaptada a una oferta (C2), ya validada. La persona la revisa. */
export type PropuestaVersion = {
  nombre: string;
  /** Titular adaptado a la oferta (C2.6a); "" si la IA no lo trae (se usará el del perfil). */
  titular: string;
  /** Resumen adaptado a la oferta; "" si la IA no lo trae (se usará el del perfil). */
  resumen: string;
  /** Ids de elementos que existen, sin repetir, en el orden propuesto. */
  elementos: string[];
  /**
   * Por qué la IA incluye cada elemento (id → frase breve). Solo los elementos propuestos
   * que traen motivo. Solo informativo: no se guarda en la versión.
   */
  motivos: Record<string, string>;
  /** Palabras clave de la oferta que no están en la información de la persona. Solo informativas. */
  palabrasQueFaltan: string[];
};

/**
 * Valida la respuesta de la IA para la C2. Lee los campos cortos del esquema (`n`, `t`, `r`,
 * `e`, `k`; ver `ESQUEMA_ADAPTAR_OFERTA`) o, si no vienen, los largos (`nombre`, `titular`,
 * `resumen`, `elementos`, `palabras_clave_que_faltan`). Devuelve null si no tiene la forma pedida
 * (sin nombre o sin lista de elementos). Además:
 * - descarta los ids de elementos que no existen en los datos enviados y los repetidos, con
 *   su motivo (no-invención, ver `leerElementosPropuestos`);
 * - recorta nombre, titular y resumen a los límites de una versión; titular y resumen son
 *   opcionales (si faltan, por ejemplo en respuestas sin esquema, quedan en "");
 * - de las palabras clave, se queda solo con las que aparecen en la oferta y no aparecen
 *   en la información de la persona, y descarta los idiomas con nivel MCER que la persona
 *   tiene con un nivel igual o superior (`idiomaConNivelCubierto`).
 */
export function validarPropuestaVersion(
  json: unknown,
  contexto: { datosPersona: DatosPersonaIA; oferta: string },
): PropuestaVersion | null {
  if (!esObjeto(json)) return null;
  const nombre = leerTexto(leerCampo(json, "n", "nombre"), LIMITES_VERSION.nombre);
  const elementos = leerCampo(json, "e", "elementos");
  if (nombre === null || !Array.isArray(elementos)) return null;

  const existentes = contexto.datosPersona.elementos.map((e) => e.id);
  const propuestos = leerElementosPropuestos(elementos, existentes).slice(
    0,
    LIMITES_VERSION.elementos,
  );
  const motivos: Record<string, string> = {};
  for (const { id, motivo } of propuestos) if (motivo !== null) motivos[id] = motivo;

  const textoPersona = textoDeLaPersona(contexto.datosPersona);
  const palabrasQueFaltan = leerListaTextos(
    leerCampo(json, "k", "palabras_clave_que_faltan"),
    LIMITES_PALABRAS_CLAVE.cantidad,
    LIMITES_PALABRAS_CLAVE.longitud,
  ).filter(
    (p) =>
      apareceEn(p, contexto.oferta) &&
      !apareceEn(p, textoPersona) &&
      !idiomaConNivelCubierto(p, contexto.datosPersona),
  );

  return {
    nombre,
    titular: leerTexto(leerCampo(json, "t", "titular"), LIMITES_VERSION.titular) ?? "",
    resumen: leerTexto(leerCampo(json, "r", "resumen"), LIMITES_VERSION.resumen) ?? "",
    elementos: propuestos.map((e) => e.id),
    motivos,
    palabrasQueFaltan,
  };
}

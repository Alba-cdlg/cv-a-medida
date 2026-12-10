// Validación de lo que devuelve la IA (funciones puras). Nada de la IA se usa sin pasar
// por aquí; si no es válido, se muestra un error amable y no se guarda nada.

import {
  CAMPOS_PERFIL_IMPORTABLES,
  LIMITES_ELEMENTO,
  LIMITES_IMPORTACION,
  LIMITES_PERFIL,
  LIMITES_VERSION,
  TIPOS_ELEMENTO,
  normalizarEnlace,
  parsearEtiquetas,
  parsearMes,
  type CampoPerfilImportable,
  type DatosElemento,
  type TipoElemento,
} from "@/lib/validation";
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

/** Elemento tal como se mira para la red de seguridad y el orden de aptitudes (C2.6b). */
type ElementoParaRevisar = Pick<
  DatosPersonaIA["elementos"][number],
  "id" | "tipo" | "titulo" | "etiquetas"
>;

/**
 * Palabras que no cuentan como «algo que la oferta nombra» en la red de seguridad (C2.6b),
 * escritas en minúsculas y sin tildes. Desde la C2.7 la oferta también se recorta por
 * encabezados («Ofrecemos», «Protección de datos»; ver `quitarPartesQueNoCuentan`), pero la
 * lista se mantiene porque las ofertas pegadas de los portales pierden a menudo los saltos
 * de línea y los encabezados, y una lista es determinista y fácil de ampliar. Tampoco se exige mayúscula en el elemento,
 * porque en los CV en español es habitual escribir los títulos con mayúsculas («Grado en
 * Trabajo Social») y se perderían términos válidos al inicio («Inglés B2», «Figma avanzado»).
 * Grupos:
 * - palabras vacías de 3 o más letras (artículos, preposiciones...), en español e inglés;
 * - genéricas de cualquier oferta o CV («gestión», «equipo», «experiencia»...). «atención»
 *   y «cliente(s)» están aquí porque «atención al detalle» u «orientación al cliente» no
 *   indican relación con «Atención al cliente» (de esos casos se encarga el prompt);
 * - lo que suele ir en «Ofrecemos…» (beneficios, contrato, modalidad, horario...);
 * - las cláusulas de protección de datos (RGPD) y de igualdad y diversidad;
 * - ciudades y comunidades autónomas habituales (ubicación del puesto, no una competencia);
 * - encabezados y verbos con los que se abren las secciones («Funciones», «Requisitos»...);
 * - direcciones («Calle», «Avenida»...);
 * - prefijos de marca (Google, Microsoft, Adobe...): cuenta el producto, no la marca.
 * Además (C2.6b, ronda 3), una palabra del título solo cuenta si en la oferta aparece con
 * mayúscula inicial, salvo excepciones (ver `terminoNombradoEnOferta`): así las palabras de
 * condiciones y cláusulas, que van en minúscula («obra», «turno», «sexo»), no entran aunque
 * falten en esta lista.
 */
export const PALABRAS_IGNORADAS: ReadonlySet<string> = new Set([
  // Palabras vacías.
  "con", "del", "las", "los", "una", "uno", "unos", "unas", "por", "para", "sin", "sobre",
  "entre", "desde", "hasta", "como", "que", "sus", "mis", "tus", "este", "esta", "estos",
  "estas", "ese", "esa", "muy", "mas", "and", "the", "for", "with", "from", "your", "our",
  // Genéricas.
  "gestion", "equipo", "equipos", "experiencia", "trabajo", "trabajos", "desarrollo",
  "formacion", "curso", "cursos", "nivel", "atencion", "conocimiento", "conocimientos",
  "basico", "basica", "intermedio", "intermedia", "avanzado", "avanzada", "uso", "manejo",
  "herramienta", "herramientas", "proyecto", "proyectos", "practica", "practicas", "practico",
  "tecnico", "tecnica", "profesional", "profesionales", "empresa", "empresas", "puesto",
  "area", "perfil", "capacidad", "habilidad", "habilidades", "competencia", "competencias",
  "introduccion", "fundamentos", "grado", "master", "titulo", "certificado", "certificacion",
  "ano", "anos", "online", "presencial", "general", "nuevo", "nueva", "buen", "buena", "alto",
  "alta", "datos", "informacion", "persona", "personas", "personal", "empleo", "oferta",
  "cliente", "clientes", "orientacion", "comunicacion", "seleccion", "proceso", "procesos",
  "departamento", "sector", "responsable", "responsables", "direccion", "recursos", "humanos",
  "rrhh", "social", "sociales", "compania", "grupo", "sede", "oficina", "oficinas",
  // «Ofrecemos…»: contrato, beneficios, modalidad.
  "contrato", "salario", "sueldo", "retribucion", "jornada", "horario", "beneficios",
  "seguridad", "seguro", "seguros", "salud", "medico", "teletrabajo", "remoto", "remota",
  "hibrido", "hibrida", "flexible", "flexibilidad", "conciliacion", "ambiente", "laboral",
  "laborales", "indefinido", "indefinida", "incorporacion", "inmediata", "estabilidad",
  "crecimiento", "carrera", "plan", "vacaciones", "restaurante", "transporte", "guarderia",
  "productividad",
  // Condiciones del puesto (requisitos de contrato, horario, desplazamiento...).
  "superior", "inferior", "obra", "servicio", "servicios", "turno", "turnos", "horas",
  "semanales", "semana", "manana", "tarde", "noche", "convenio", "vehiculo", "propio",
  "disponibilidad", "desplazamiento", "desplazarse", "cargo", "actualizado", "minima", "minimo",
  "verano", "invierno", "primavera", "otono", "temporada", "centro", "centros", "sesion",
  "sesiones", "dia", "dias", "mes", "meses", "semanal", "mensual",
  // Encabezados y verbos con los que se abren las secciones de una oferta.
  "funciones", "requisitos", "ofrecemos", "valoramos", "valorara", "valorable", "buscamos",
  "imprescindible", "incorporamos", "garantizamos", "promovemos",
  // Cláusulas de protección de datos y de igualdad y diversidad.
  "proteccion", "privacidad", "rgpd", "ue", "tratamiento", "reglamento", "acceso", "derecho",
  "derechos", "finalidad", "legitimacion", "consentimiento", "conservacion", "supresion",
  "rectificacion", "oposicion", "portabilidad", "postal", "correo", "contacto", "igualdad",
  "oportunidades", "diversidad", "inclusion", "discriminacion", "genero", "discapacidad",
  "candidatura", "candidaturas", "sexo", "edad", "origen", "religion", "raza", "trato",
  "normativa", "vigente", "fichero", "titularidad", "delegado", "plataforma",
  // Prefijos de marca: solo cuenta el producto («Office», «Workspace», «Photoshop», «Ads»),
  // para que «Google Ads» no entre por «Google Workspace».
  "google", "microsoft", "adobe", "amazon", "apple", "meta",
  // Direcciones (de la empresa o del centro de trabajo).
  "calle", "avenida", "plaza", "paseo",
  // Ciudades y comunidades autónomas.
  "espana", "madrid", "barcelona", "valencia", "sevilla", "bilbao", "malaga", "zaragoza",
  "murcia", "palma", "alicante", "cordoba", "valladolid", "vigo", "gijon", "granada",
  "coruna", "vitoria", "pamplona", "santander", "oviedo", "salamanca", "cadiz", "toledo",
  "burgos", "cataluna", "andalucia", "galicia", "asturias", "cantabria", "navarra", "aragon",
  "extremadura", "canarias", "baleares", "euskadi", "castilla", "mancha", "rioja",
]);

/** Longitud máxima de una sigla sin cifras («IA», «SQL», «HTML»...). Ver `esSigla`. */
export const LONGITUD_MAXIMA_SIGLA = 5;

/** Longitud mínima (en letras) de un término normal de la red de seguridad. */
export const LONGITUD_MINIMA_TERMINO = 3;

/** Palabras sueltas de un título o etiqueta («Node.js», «C++» y «e-commerce» quedan enteras). */
function palabrasDe(texto: string): string[] {
  return texto.match(/[\p{L}\p{N}]+(?:[.-][\p{L}\p{N}]+)*[+#]*/gu) ?? [];
}

/** true si `sigla` aparece en `texto` tal cual (mayúsculas incluidas) como palabra suelta. */
function siglaApareceEn(sigla: string, texto: string): boolean {
  return new RegExp(`(^|[^\\p{L}\\p{N}])${sigla}(?=$|[^\\p{L}\\p{N}])`, "u").test(texto);
}

/** true si es una sigla: 2 o más mayúsculas y cifras, con alguna letra («IA», «SQL», «SSCE0110»). */
function esSigla(palabra: string): boolean {
  if (!/^[\p{Lu}\p{N}]{2,}$/u.test(palabra) || !/\p{L}/u.test(palabra)) return false;
  // Una palabra larga en mayúsculas sin cifras («DEPENDIENTA», de un título escrito todo en
  // mayúsculas) no es una sigla: como mucho 5 letras («IA», «SQL», «RRHH») o con cifras.
  return /\p{N}/u.test(palabra) || Array.from(palabra).length <= LONGITUD_MAXIMA_SIGLA;
}

/** Texto sin tildes pero conservando mayúsculas y minúsculas. */
function quitarTildes(valor: string): string {
  return valor.normalize("NFD").replace(/\p{M}/gu, "");
}

/**
 * true si `palabra` aparece en `texto` como palabra completa (sin distinguir tildes) y al
 * menos una vez con la primera letra en mayúscula («Figma», «Moodle», «Pedagogía»). Cuenta
 * también al inicio de una frase o de una línea (las herramientas suelen ir en listas:
 * «- Figma», «• Figma»), pero NO cuentan las apariciones que solo van en mayúscula por su
 * posición: la primera palabra de todo el texto (suele ser el puesto o la empresa:
 * «Academia líder…») y la palabra seguida de «:» (un encabezado: «Funciones:»).
 */
function apareceConMayuscula(palabra: string, texto: string): boolean {
  const buscada = quitarTildes(palabra.trim());
  if (buscada === "") return false;
  const escapada = buscada.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const patron = new RegExp(`(^|[^\\p{L}\\p{N}])(${escapada})(?=$|[^\\p{L}\\p{N}])`, "giu");
  const limpio = quitarTildes(texto);
  for (const m of limpio.matchAll(patron)) {
    if (!/^\p{Lu}/u.test(m[2])) continue;
    const inicio = m.index + m[1].length;
    const fin = inicio + m[2].length;
    if (limpio.slice(0, inicio).trim() === "") continue;
    if (/^[ \t]*:/.test(limpio.slice(fin))) continue;
    return true;
  }
  return false;
}

/**
 * Palabras del título, cada una con su prioridad para citarla en el motivo (menor = más
 * específica): 0 = siglas («IA», «SQL», «SSCE0110», ver `esSigla`); 1 = con mayúscula y no al
 * inicio («Figma», «Claude», «React»); 2 = el resto. Las etiquetas no se miran (C2.7): son
 * categorías amplias («IA», «docencia») y colaban elementos sin relación con la oferta.
 */
function palabrasConPrioridad(
  elemento: Pick<ElementoParaRevisar, "titulo">,
): { palabra: string; prioridad: number }[] {
  return palabrasDe(elemento.titulo).map((palabra, i) => ({
    palabra,
    prioridad: esSigla(palabra) ? 0 : i > 0 && /^\p{Lu}/u.test(palabra) ? 1 : 2,
  }));
}

/** true si `palabra` (del título del elemento) cuenta como nombrada en la oferta (ver abajo). */
function palabraNombradaEnOferta(palabra: string, oferta: string): boolean {
  const normalizada = normalizarParaBuscar(palabra);
  if (PALABRAS_IGNORADAS.has(normalizada)) return false;
  if (/^\p{Lu}{2}$/u.test(palabra)) return siglaApareceEn(palabra, oferta);
  if (Array.from(normalizada).length < LONGITUD_MINIMA_TERMINO) return false;
  if (!/\p{L}/u.test(normalizada)) return false;
  if (!apareceEn(palabra, oferta)) return false;
  if (esSigla(palabra) || IDIOMAS.has(normalizada)) return true;
  return apareceConMayuscula(palabra, oferta);
}

/**
 * Red de seguridad (C2.6b): término del título del elemento que la oferta nombra
 * literalmente, tal como está escrito en el elemento, o null si no hay ninguno.
 * Criterio conservador, para no meter ruido:
 * - se mira solo el título (C2.7: ni las etiquetas, ni la descripción, ni la entidad);
 * - cada palabra se compara como `apareceEn` (palabra completa, sin mayúsculas ni tildes);
 * - el término debe tener al menos `LONGITUD_MINIMA_TERMINO` caracteres, alguna letra (no
 *   vale un número suelto) y no estar en `PALABRAS_IGNORADAS`;
 * - excepción para siglas de 2 letras («IA», «UX», «QA»): cuentan solo si están en
 *   mayúsculas en el elemento y aparecen también en mayúsculas, como palabra suelta, en la
 *   oferta («ia» en minúsculas o «Ia» no cuentan);
 * - filtro de mayúscula (ronda 3): una palabra del título solo cuenta si en la oferta aparece
 *   al menos una vez con mayúscula inicial («prototipos en Figma», «Grado en Pedagogía»). Las
 *   palabras de condiciones y cláusulas van en minúscula («contrato por obra», «turno de
 *   tarde», «sexo, edad») y quedan fuera de raíz. Excepciones, que cuentan aunque la oferta
 *   las escriba en minúscula: las siglas del elemento («AWS» frente a «aws») y los idiomas de
 *   `IDIOMAS` («inglés alto»).
 *   Coste asumido: un requisito escrito solo en minúscula («carnet de conducir B», «figma»)
 *   no entra por la red; de eso se encarga el prompt (regla prioritaria).
 * Esta función recibe la oferta tal cual; `completarConLaOferta` le quita antes las partes
 * que no cuentan (`quitarPartesQueNoCuentan`).
 * Si coinciden varios, se cita el más específico y, a igualdad, el primero (ver
 * `palabrasConPrioridad`): en «Diseño de interfaces con Figma», «Figma» antes que «Diseño»;
 * en «Certificado de Profesionalidad SSCE0110», «SSCE0110»; en «Inglés B2», «Inglés».
 */
export function terminoNombradoEnOferta(
  elemento: Pick<ElementoParaRevisar, "titulo">,
  oferta: string,
): string | null {
  const coinciden = palabrasConPrioridad(elemento).filter((p) =>
    palabraNombradaEnOferta(p.palabra, oferta),
  );
  let mejor: (typeof coinciden)[number] | null = null;
  for (const p of coinciden) if (mejor === null || p.prioridad < mejor.prioridad) mejor = p;
  return mejor?.palabra ?? null;
}

/** Encabezado de beneficios («Ofrecemos», «Qué te ofrecemos», «Beneficios»...), sin el final. */
const BENEFICIOS = String.raw`(?:(?:lo )?que )?(?:te |os |le |les )?ofrecemos|(?:nuestros |tus |sus )?beneficios`;

/** «Beneficios» solo (con «:» opcional) o seguido de «:» y texto: abre el apartado. */
const BENEFICIOS_ENCABEZADO = new RegExp(String.raw`^(?:${BENEFICIOS}) ?:`, "u");
const BENEFICIOS_SOLO = new RegExp(String.raw`^(?:${BENEFICIOS}) ?:?$`, "u");
/** «Ofrecemos …» seguido de texto en la misma frase: solo se quita esa frase. */
const BENEFICIOS_CON_TEXTO = new RegExp(String.raw`^(?:${BENEFICIOS})(?![\p{L}\p{N}])`, "u");
/**
 * «Ofrecemos un puesto de diseñador/a…», «una vacante como…», «una oportunidad laboral
 * como…»: presenta el puesto, no es un beneficio. Solo cuenta si el sustantivo va seguido de
 * «de» o «como» y el puesto; con cualquier otra cosa detrás («un puesto estable», «una
 * oportunidad de crecimiento», «un puesto de trabajo estable») es «Ofrecemos» + texto.
 * «Oportunidad» solo vale con «como» («oportunidad de» suele ser un beneficio).
 */
const OFRECEMOS_PUESTO =
  /^(?:te |os |le |les )?ofrecemos (?:un|una|la) (?:(?:puesto|vacante|posicion|empleo|trabajo)(?: laboral| profesional)? (?:como |de (?!(?:trabajo|empleo|larga|futuro|calidad|crecimiento|desarrollo|estabilidad|formacion)(?![\p{L}\p{N}])))|oportunidad(?: laboral| profesional)? como )/u;

/** Inicio de la cláusula de protección de datos («Información básica sobre protección de datos»...). */
const INICIO_PROTECCION_DATOS =
  /^(?:(?:informacion|clausula|aviso|politica|nota)(?: \p{L}+)? (?:de|sobre) (?:la )?(?:proteccion de datos|privacidad)|proteccion de datos|privacidad|rgpd|lopd|responsable del tratamiento|en cumplimiento del?|de conformidad con|(?:sus|tus|los) datos(?: personales)? (?:seran|se incorporaran|se trataran|se tratan|forman))(?![\p{L}\p{N}])/u;

/**
 * Núcleo de los encabezados claros del puesto, sin palabras de más («Requisitos»,
 * «Funciones», «Tu perfil», «Lo que buscamos», «Qué esperamos de ti», «Se requiere», «Tu rol»...).
 */
const NUCLEO_CLARO = String.raw`(?:(?:tus |sus |las |principales )?(?:funciones|responsabilidades|tareas)|(?:que )?requisitos|(?:(?:lo )?que )?(?:buscamos|necesitamos|pedimos)|(?:tu |el |nuestro )?(?:perfil|puesto|rol)|que esperamos de ti|se requieren?|requerimos|se valora(?:ra)?|valorable|valoramos|imprescindible|(?:descripcion|sobre)(?: del?| el| la| tu)? (?:puesto|empleo|oferta|vacante|rol)|que haras|tu dia a dia)`;

/** Núcleo de los encabezados genéricos («Formación», «Experiencia», «Conocimientos»...). */
const NUCLEO_GENERICO = String.raw`(?:conocimientos|experiencia|formacion|herramientas|habilidades|competencias|aptitudes|idiomas|titulacion|estudios)`;

/** Calificativos habituales detrás del núcleo («Requisitos mínimos», «Funciones del puesto»). */
const CALIFICATIVO = String.raw`(?: (?:minimos|minimas|deseables|deseados|imprescindibles|valorables|obligatorios|necesarios|principales|del puesto))?`;

/** Núcleo (con calificativo opcional) que ocupa el trozo entero, con «:» opcional. */
const CLARO_SOLO = new RegExp(String.raw`^${NUCLEO_CLARO}${CALIFICATIVO} ?:?$`, "u");
const GENERICO_SOLO = new RegExp(String.raw`^${NUCLEO_GENERICO}${CALIFICATIVO} ?:?$`, "u");
/** Encabezado con hasta 3 palabras de más que termina en «:» («Funciones del día a día:»). */
const CLARO_TERMINA_EN_DOS_PUNTOS = new RegExp(String.raw`^${NUCLEO_CLARO}(?: \p{L}+){0,3} ?:$`, "u");
const GENERICO_TERMINA_EN_DOS_PUNTOS = new RegExp(
  String.raw`^${NUCLEO_GENERICO}(?: \p{L}+){0,3} ?:$`,
  "u",
);
/** Núcleo claro (con calificativo opcional) seguido de «:» y texto («Requisitos: Figma»). */
const CLARO_DOS_PUNTOS_TEXTO = new RegExp(String.raw`^${NUCLEO_CLARO}${CALIFICATIVO} ?:`, "u");

/**
 * true si el trozo cierra un apartado que no cuenta. Un encabezado claro («Requisitos»,
 * «Tu perfil»...) cierra, con o sin viñeta, si:
 * - es el núcleo, con un calificativo de la lista corta y «:» opcionales («Requisitos»,
 *   «Tu perfil», «**Requisitos mínimos**», «- Requisitos»);
 * - lleva pocas palabras de más y termina en «:» («Requisitos para el puesto:»);
 * - y, solo sin viñeta, si es el núcleo seguido de «:» y texto («Requisitos: Figma»).
 * Uno genérico («Experiencia», «Formación»...) cierra solo sin viñeta y en los dos primeros
 * casos («Experiencia:», «Formación académica:»).
 * Así no cierran las líneas de «Ofrecemos» que empiezan por esas palabras pero siguen con
 * texto («Puesto estable e indefinido», «Rol con proyección», «Tareas variadas»,
 * «Experiencia internacional», «- Formación:», «Formación: plan de carrera»).
 */
function cierraApartado(texto: string, conVineta: boolean): boolean {
  if (CLARO_SOLO.test(texto) || CLARO_TERMINA_EN_DOS_PUNTOS.test(texto)) return true;
  if (conVineta) return false;
  return (
    CLARO_DOS_PUNTOS_TEXTO.test(texto) ||
    GENERICO_SOLO.test(texto) ||
    GENERICO_TERMINA_EN_DOS_PUNTOS.test(texto)
  );
}

/** Viñetas de lista al inicio de una línea («- », «• », «* », «1. »). */
const VINETA = /^(?:[-–—•·▪◦]+|\*(?=\s)|\d+[.)])\s*/u;
/** Marcas de Markdown al inicio de una línea («## », «> »): no son viñetas. */
const MARCA = /^[#>]+\s*/u;

/** Texto de un trozo de la oferta listo para comparar con los encabezados. */
function paraComparar(trozo: string): { texto: string; conVineta: boolean } {
  let texto = trozo.trim();
  let conVineta = false;
  for (;;) {
    if (VINETA.test(texto)) {
      conVineta = true;
      texto = texto.replace(VINETA, "");
    } else if (MARCA.test(texto)) texto = texto.replace(MARCA, "");
    else break;
  }
  texto = normalizarParaBuscar(texto.replace(/[*_¿?¡!]/g, ""))
    .replace(/\s+/g, " ")
    .replace(/ :/g, ":")
    .trim();
  return { texto, conVineta };
}

/**
 * C2.7: quita de la oferta las partes que no describen el puesto: los apartados de
 * beneficios («Ofrecemos», «Qué ofrecemos», «Beneficios»...) y la cláusula de protección de
 * datos / RGPD. La oferta se recorre por trozos (cada línea y, dentro de una línea, cada
 * frase). Sin distinguir mayúsculas ni tildes, y con o sin marcas de Markdown («##», «**»):
 * - un encabezado de beneficios solo («Ofrecemos», «- Qué ofrecemos:») o seguido de «:» y
 *   texto sin viñeta («Ofrecemos: contrato…») abre una parte que no cuenta;
 * - «Ofrecemos» seguido de texto en la misma frase («Ofrecemos contrato indefinido.») quita
 *   solo esa frase; en viñeta («- Beneficios fiscales: …») no quita nada, y «Ofrecemos un
 *   puesto / una vacante…» tampoco (presenta el puesto);
 * - el inicio de la cláusula de protección de datos abre una parte que no cuenta, salvo en
 *   viñeta (esa cláusula no va en listas; «- RGPD: conocimientos» es un requisito);
 * - la parte que no cuenta llega hasta el siguiente encabezado del puesto
 *   (`cierraApartado`: «Requisitos», «## Requisitos», «- Requisitos:», «Tu perfil»…) o hasta
 *   el final.
 * Los trozos quitados se dejan vacíos y se conservan los saltos de línea y espacios que los
 * separan.
 */
export function quitarPartesQueNoCuentan(oferta: string): string {
  const partes = oferta.split(/(\r?\n|(?<=[.!?;])[ \t]+)/);
  let fuera = false;
  for (let i = 0; i < partes.length; i += 2) {
    const { texto, conVineta } = paraComparar(partes[i]);
    let quitarSoloEste = false;
    if (!conVineta && INICIO_PROTECCION_DATOS.test(texto)) fuera = true;
    else if (OFRECEMOS_PUESTO.test(texto)) {
      // Presenta el puesto: no es un beneficio.
    } else if (BENEFICIOS_SOLO.test(texto) || (!conVineta && BENEFICIOS_ENCABEZADO.test(texto))) {
      fuera = true;
    } else if (!conVineta && BENEFICIOS_CON_TEXTO.test(texto)) quitarSoloEste = true;
    else if (cierraApartado(texto, conVineta)) fuera = false;
    if (fuera || quitarSoloEste) partes[i] = "";
  }
  return partes.join("");
}

/**
 * Red de seguridad (C2.6b), porque la IA no siempre obedece la regla de incluir lo que la
 * oferta nombra: añade al final de `propuestos`, en el orden de `elementos`, los que no
 * estaban ya y tienen un término nombrado en la oferta (`terminoNombradoEnOferta`), sin
 * pasar de `maximo` elementos en total. Solo se mira la oferta sin las partes que no cuentan
 * (C2.7, `quitarPartesQueNoCuentan`: «Ofrecemos», «Beneficios», protección de datos). El motivo de cada añadido se genera sin IA y solo
 * cita el término literal: «La oferta menciona «Figma».». No quita ni reordena lo propuesto
 * por la IA, y todo sigue siendo una propuesta que la persona revisa antes de guardar.
 */
export function completarConLaOferta(
  propuestos: ElementoPropuesto[],
  elementos: Pick<ElementoParaRevisar, "id" | "titulo">[],
  oferta: string,
  maximo: number,
): ElementoPropuesto[] {
  const queCuenta = quitarPartesQueNoCuentan(oferta);
  const resultado = propuestos.slice(0, Math.max(0, maximo));
  const ya = new Set(resultado.map((e) => e.id));
  for (const elemento of elementos) {
    if (resultado.length >= maximo) break;
    if (ya.has(elemento.id)) continue;
    const termino = terminoNombradoEnOferta(elemento, queCuenta);
    if (termino === null) continue;
    ya.add(elemento.id);
    resultado.push({ id: elemento.id, motivo: `La oferta menciona «${termino}».` });
  }
  return resultado;
}

/** Idiomas que se reconocen como primera palabra del título de una aptitud (minúsculas y sin tildes). */
export const IDIOMAS: ReadonlySet<string> = new Set([
  "espanol", "castellano", "ingles", "frances", "aleman", "italiano", "portugues", "catalan",
  "valenciano", "gallego", "euskera", "chino", "mandarin", "japones", "coreano", "arabe",
  "ruso", "neerlandes", "holandes", "sueco", "noruego", "danes", "finlandes", "polaco",
  "rumano", "griego", "turco", "hindi", "hebreo", "ucraniano", "checo", "hungaro",
]);

/** Etiquetas que marcan un elemento como idioma (minúsculas y sin tildes). */
const ETIQUETAS_IDIOMA = new Set(["idioma", "idiomas", "lenguas", "language", "languages"]);

/**
 * true si una aptitud es un idioma (C2.6b). Criterio: su título es un idioma con nivel MCER
 * («Inglés B2», `leerIdiomaConNivel` de la C2.2), o la primera palabra del título es un
 * idioma de `IDIOMAS` («Inglés», «Francés (intermedio)»), o el título empieza por «Lengua de
 * signos», o tiene la etiqueta «idioma(s)». «Lengua» sola no basta («Lengua y Literatura»
 * es una materia, no un idioma).
 */
export function esIdioma(elemento: Pick<ElementoParaRevisar, "titulo" | "etiquetas">): boolean {
  if (leerIdiomaConNivel(elemento.titulo) !== null) return true;
  const palabras = palabrasDe(normalizarParaBuscar(elemento.titulo));
  if (palabras[0] !== undefined && IDIOMAS.has(palabras[0])) return true;
  if (palabras.slice(0, 3).join(" ") === "lengua de signos") return true;
  return elemento.etiquetas.some((e) => ETIQUETAS_IDIOMA.has(normalizarParaBuscar(e.trim())));
}

/**
 * Orden de las aptitudes en la propuesta (C2.6b). Dentro del tipo «aptitud»: primero las que
 * no son idiomas y propuso la IA (en su orden), luego el resto de aptitudes que no son
 * idiomas (por ejemplo, las añadidas por la red de seguridad) y al final los idiomas (ver
 * `esIdioma`). Las aptitudes ocupan los mismos huecos de la lista que antes; los demás
 * elementos no se mueven. No añade ni quita ids. La persona puede reordenar después a mano.
 */
export function ordenarAptitudes(
  ids: string[],
  elementos: Pick<ElementoParaRevisar, "id" | "tipo" | "titulo" | "etiquetas">[],
  deLaIA: readonly string[],
): string[] {
  const porId = new Map(elementos.map((e) => [e.id, e]));
  const esAptitud = (id: string) => porId.get(id)?.tipo === "aptitud";
  const propuestaIA = new Set(deLaIA);
  const grupo = (id: string): number => {
    const elemento = porId.get(id);
    if (elemento !== undefined && esIdioma(elemento)) return 2;
    return propuestaIA.has(id) ? 0 : 1;
  };
  const aptitudes = ids
    .filter(esAptitud)
    .map((id, i) => ({ id, i, g: grupo(id) }))
    .sort((a, b) => a.g - b.g || a.i - b.i)
    .map((x) => x.id);
  let siguiente = 0;
  return ids.map((id) => (esAptitud(id) ? aptitudes[siguiente++] : id));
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
   * Por qué se incluye cada elemento (id → frase breve; de la IA o, en los añadidos por la red
   * de seguridad de la C2.6b, generada sin IA). Solo los elementos propuestos
   * que traen motivo. Solo informativo: no se guarda en la versión.
   */
  motivos: Record<string, string>;
  /** Palabras clave de la oferta que no están en la información de la persona. Solo informativas. */
  palabrasQueFaltan: string[];
};

/** Si es texto, lo deja en una sola línea (cualquier espacio en blanco → un espacio). */
function unaLinea(valor: unknown): unknown {
  return typeof valor === "string" ? valor.replace(/\s+/g, " ") : valor;
}

/**
 * Valida la respuesta de la IA para la C2. Lee los campos cortos del esquema (`n`, `t`, `r`,
 * `e`, `k`; ver `ESQUEMA_ADAPTAR_OFERTA`) o, si no vienen, los largos (`nombre`, `titular`,
 * `resumen`, `elementos`, `palabras_clave_que_faltan`). Devuelve null si no tiene la forma pedida
 * (sin nombre o sin lista de elementos). Además:
 * - descarta los ids de elementos que no existen en los datos enviados y los repetidos, con
 *   su motivo (no-invención, ver `leerElementosPropuestos`);
 * - red de seguridad (C2.6b): añade los elementos cuyo título nombra la oferta (sin
 *   «Ofrecemos» ni la cláusula de protección de datos, C2.7) y la IA no propuso
 *   (`completarConLaOferta`), sin pasar del límite de elementos;
 * - ordena las aptitudes: técnicas propuestas por la IA, resto e idiomas al final
 *   (`ordenarAptitudes`);
 * - recorta nombre, titular y resumen a los límites de una versión; el titular se pasa antes a
 *   una sola línea; titular y resumen son opcionales (si faltan, por ejemplo en respuestas
 *   sin esquema, quedan en "");
 * - de las palabras clave, se queda solo con las que aparecen en la oferta (sin las partes que
 *   no cuentan, C2.7: `quitarPartesQueNoCuentan`) y no aparecen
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
  const deLaIA = leerElementosPropuestos(elementos, existentes).slice(
    0,
    LIMITES_VERSION.elementos,
  );
  const propuestos = completarConLaOferta(
    deLaIA,
    contexto.datosPersona.elementos,
    contexto.oferta,
    LIMITES_VERSION.elementos,
  );
  const motivos: Record<string, string> = {};
  for (const { id, motivo } of propuestos) if (motivo !== null) motivos[id] = motivo;

  const textoPersona = textoDeLaPersona(contexto.datosPersona);
  const ofertaQueCuenta = quitarPartesQueNoCuentan(contexto.oferta);
  const palabrasQueFaltan = leerListaTextos(
    leerCampo(json, "k", "palabras_clave_que_faltan"),
    LIMITES_PALABRAS_CLAVE.cantidad,
    LIMITES_PALABRAS_CLAVE.longitud,
  ).filter(
    (p) =>
      apareceEn(p, ofertaQueCuenta) &&
      !apareceEn(p, textoPersona) &&
      !idiomaConNivelCubierto(p, contexto.datosPersona),
  );

  return {
    nombre,
    titular: leerTexto(unaLinea(leerCampo(json, "t", "titular")), LIMITES_VERSION.titular) ?? "",
    resumen: leerTexto(leerCampo(json, "r", "resumen"), LIMITES_VERSION.resumen) ?? "",
    elementos: ordenarAptitudes(
      propuestos.map((e) => e.id),
      contexto.datosPersona.elementos,
      deLaIA.map((e) => e.id),
    ),
    motivos,
    palabrasQueFaltan,
  };
}

// ---------------------------------------------------------------------------
// C3: importar un CV pegado
// ---------------------------------------------------------------------------

/** Perfil propuesto al importar un CV: solo estos campos (nunca correo, teléfono ni ubicación). */
export type PerfilImportado = Record<CampoPerfilImportable, string | null>;

/** Propuesta de la IA al importar un CV (C3), ya validada. La persona la revisa y marca qué guarda. */
export type PropuestaImportacion = {
  perfil: PerfilImportado;
  /** Elementos con el mismo formato que los guardados (fechas `AAAA-MM-01`, sin enlace). */
  elementos: DatosElemento[];
};

/**
 * Tipo de elemento propuesto: uno de `TIPOS_ELEMENTO`, sin distinguir mayúsculas, tildes ni
 * espacios en los extremos («Formación» → "formacion"). null si no es ninguno.
 */
export function leerTipoImportado(valor: unknown): TipoElemento | null {
  if (typeof valor !== "string") return null;
  const tipo = normalizarParaBuscar(valor.trim());
  return (TIPOS_ELEMENTO as readonly string[]).includes(tipo) ? (tipo as TipoElemento) : null;
}

/**
 * Fecha propuesta en el formato de los elementos (`AAAA-MM-01`). Acepta `AAAA-MM`, `MM/AAAA`
 * (como `parsearMes`) y `AAAA-MM-DD` (se queda con el mes). Lo demás (solo el año, texto,
 * meses imposibles o fuera de los límites) se queda vacío: null.
 */
export function leerFechaImportada(valor: unknown): string | null {
  if (typeof valor !== "string") return null;
  const limpio = valor.trim();
  const conDia = /^(\d{4}-\d{1,2})-\d{1,2}$/.exec(limpio);
  return parsearMes(conDia ? conDia[1] : limpio);
}

/** Palabras con las que un CV indica que algo sigue en curso (sin tildes y en minúsculas). */
const EN_CURSO = new Set(["actualidad", "presente", "actualmente", "hoy", "en curso", "actual"]);

/**
 * Periodo de un elemento importado, con la regla de la app (`fecha_fin` null con inicio =
 * actualidad):
 * - si sigue en curso (`ac` = true, o la fecha de fin es «actualidad», «presente»…) y hay
 *   inicio: inicio y fin null; sin inicio no se puede guardar «actualidad» y quedan vacías;
 * - si solo hay una fecha (inicio o fin) es un momento concreto: inicio = fin = esa fecha
 *   (así no se guarda como «actualidad» algo que el CV no dice que siga);
 * - si la fin es anterior al inicio, las dos se quedan vacías.
 */
export function leerPeriodoImportado(
  inicio: unknown,
  fin: unknown,
  enCurso: unknown,
): { fecha_inicio: string | null; fecha_fin: string | null } {
  const desde = leerFechaImportada(inicio);
  const hasta = leerFechaImportada(fin);
  const sigue =
    enCurso === true ||
    (typeof fin === "string" && EN_CURSO.has(normalizarParaBuscar(fin.trim())));
  if (sigue && hasta === null) return { fecha_inicio: desde, fecha_fin: null };
  if (desde === null && hasta === null) return { fecha_inicio: null, fecha_fin: null };
  if (desde === null || hasta === null) {
    const unica = desde ?? hasta;
    return { fecha_inicio: unica, fecha_fin: unica };
  }
  if (hasta < desde) return { fecha_inicio: null, fecha_fin: null };
  return { fecha_inicio: desde, fecha_fin: hasta };
}

/**
 * Etiquetas sugeridas, normalizadas con las mismas reglas que `parsearEtiquetas` (sin
 * espacios sobrantes, sin vacías ni repetidas sin distinguir mayúsculas; una etiqueta con
 * comas se parte). Se descartan las de más de `LIMITES_ELEMENTO.etiqueta` caracteres y se
 * queda con las `LIMITES_ELEMENTO.etiquetas` primeras. Acepta una lista o un texto con comas.
 */
export function leerEtiquetasImportadas(valor: unknown): string[] {
  const lista = Array.isArray(valor) ? valor : [valor];
  const texto = lista.filter((v): v is string => typeof v === "string").join(",");
  return parsearEtiquetas(texto)
    .filter((e) => Array.from(e).length <= LIMITES_ELEMENTO.etiqueta)
    .slice(0, LIMITES_ELEMENTO.etiquetas);
}

/**
 * Clave para comparar etiquetas: sin mayúsculas, sin tildes ni otras marcas (la «ñ» cuenta
 * como «n») y sin espacios. «Desarrollo  web», «desarrolloweb» y «DESARROLLO WEB» comparten
 * clave; «Diseño» y «diseno», también.
 */
export function claveEtiqueta(etiqueta: string): string {
  return normalizarParaBuscar(etiqueta).replace(/\s+/g, "");
}

/**
 * UI2c: red de seguridad tras validar la propuesta de la C3. Cada etiqueta sugerida que solo
 * difiere de una existente en mayúsculas, tildes o espacios (`claveEtiqueta`) se cambia por la
 * existente, escrita como la tiene la persona («desarrollo  web» → «Desarrollo web», «diseno» →
 * «Diseño»); después se quitan las repetidas que resultan en el mismo elemento (sin distinguir
 * mayúsculas, como `parsearEtiquetas`). Las demás se quedan
 * igual: aquí no se buscan sinónimos (eso lo pide el prompt). Si hay varias existentes con la
 * misma clave, gana la primera de `existentes`. Sin existentes, devuelve las mismas etiquetas.
 */
export function unificarEtiquetas(
  sugeridas: readonly string[],
  existentes: readonly string[],
): string[] {
  const porClave = new Map<string, string>();
  for (const e of existentes) {
    const clave = claveEtiqueta(e);
    if (clave !== "" && !porClave.has(clave)) porClave.set(clave, e.replace(/\s+/g, " ").trim());
  }
  const vistas = new Set<string>();
  const resultado: string[] = [];
  for (const sugerida of sugeridas) {
    const clave = claveEtiqueta(sugerida);
    if (clave === "") continue;
    const etiqueta = porClave.get(clave) ?? sugerida;
    // Repetidas como en `parsearEtiquetas` (sin distinguir mayúsculas): sin existentes, el
    // resultado es el mismo que antes de la UI2c.
    const vista = etiqueta.toLowerCase();
    if (vistas.has(vista)) continue;
    vistas.add(vista);
    resultado.push(etiqueta);
  }
  return resultado;
}

/** Dirección sin protocolo, sin «www.» y sin «/» final, en minúsculas, para buscarla en el texto. */
function urlParaBuscar(url: string): string {
  return url
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/+$/, "");
}

/** Dominio al que debe pertenecer cada enlace del perfil (el portfolio puede ser cualquiera). */
const DOMINIO_ENLACE: Partial<Record<CampoPerfilImportable, string>> = {
  linkedin: "linkedin.com",
  github: "github.com",
};

/**
 * Enlace del perfil propuesto: dirección web válida (`normalizarEnlace`, `https://` si no
 * lo lleva), de como mucho `LIMITES_PERFIL.enlace` caracteres, del dominio que toca
 * (LinkedIn o GitHub) y que aparezca escrita en el texto del CV (no-invención). null si no.
 */
export function leerEnlaceImportado(
  valor: unknown,
  campo: "linkedin" | "github" | "portfolio",
  texto: string,
): string | null {
  if (typeof valor !== "string" || valor.trim() === "") return null;
  const enlace = normalizarEnlace(valor.trim());
  if (enlace === null || Array.from(enlace).length > LIMITES_PERFIL.enlace) return null;
  const dominio = DOMINIO_ENLACE[campo];
  const host = new URL(enlace).hostname.toLowerCase();
  if (dominio && host !== dominio && !host.endsWith(`.${dominio}`)) return null;
  const buscada = urlParaBuscar(enlace);
  if (buscada === "" || !texto.toLowerCase().includes(buscada)) return null;
  return enlace;
}

/** Nombre corto (esquema de la C3) y largo de cada campo del perfil. */
const CORTO_PERFIL: Record<CampoPerfilImportable, string> = {
  nombre: "n",
  titular: "t",
  resumen: "r",
  linkedin: "li",
  github: "gh",
  portfolio: "pf",
};

/** Lee el perfil propuesto; lo que falte o no sea válido queda null. */
function leerPerfilImportado(valor: unknown, texto: string): PerfilImportado {
  const json = esObjeto(valor) ? valor : {};
  const campo = (c: CampoPerfilImportable) => leerCampo(json, CORTO_PERFIL[c], c);
  const perfil = Object.fromEntries(
    CAMPOS_PERFIL_IMPORTABLES.map((c) => [c, null]),
  ) as PerfilImportado;
  perfil.nombre = leerTexto(unaLinea(campo("nombre")), LIMITES_PERFIL.nombre);
  perfil.titular = leerTexto(unaLinea(campo("titular")), LIMITES_PERFIL.titular);
  perfil.resumen = leerTexto(campo("resumen"), LIMITES_PERFIL.resumen);
  for (const c of ["linkedin", "github", "portfolio"] as const)
    perfil[c] = leerEnlaceImportado(campo(c), c, texto);
  return perfil;
}

/** Clave para no repetir el mismo elemento en una propuesta (tipo, título y entidad). */
function claveElementoImportado(e: Pick<DatosElemento, "tipo" | "titulo" | "entidad">): string {
  const limpio = (v: string | null) => (v ?? "").toLocaleLowerCase("es").replace(/\s+/g, "");
  return `${e.tipo}|${limpio(e.titulo)}|${limpio(e.entidad)}`;
}

/** Lee un elemento propuesto; null si no tiene un tipo permitido o no tiene título. */
function leerElementoImportado(valor: unknown): DatosElemento | null {
  if (!esObjeto(valor)) return null;
  const tipo = leerTipoImportado(leerCampo(valor, "ti", "tipo"));
  const titulo = leerTexto(unaLinea(leerCampo(valor, "t", "titulo")), LIMITES_ELEMENTO.titulo);
  if (tipo === null || titulo === null) return null;
  return {
    tipo,
    titulo,
    entidad: leerTexto(unaLinea(leerCampo(valor, "en", "entidad")), LIMITES_ELEMENTO.entidad),
    ...leerPeriodoImportado(
      leerCampo(valor, "i", "fecha_inicio"),
      leerCampo(valor, "f", "fecha_fin"),
      leerCampo(valor, "ac", "actualidad"),
    ),
    descripcion: leerTexto(leerCampo(valor, "d", "descripcion"), LIMITES_ELEMENTO.descripcion),
    enlace: null,
    etiquetas: leerEtiquetasImportadas(leerCampo(valor, "k", "etiquetas")),
  };
}

/**
 * Valida la respuesta de la IA para la C3. Lee los campos cortos del esquema (`p`, `e`; ver
 * `ESQUEMA_IMPORTAR_CV`) o, si no vienen, los largos (`perfil`, `elementos`). Devuelve null si
 * no es un objeto o no trae la lista de elementos (la respuesta entera no vale). Además:
 * - perfil: solo nombre, titular, resumen y enlaces (nunca correo, teléfono ni ubicación),
 *   recortados a los límites del perfil; los enlaces solo si son válidos y aparecen en el
 *   texto (`leerEnlaceImportado`);
 * - elementos: descarta los de tipo no permitido o sin título y los repetidos (mismo tipo,
 *   título y entidad); recorta los textos a los límites de los elementos; fechas no válidas
 *   vacías (`leerPeriodoImportado`); etiquetas normalizadas (`leerEtiquetasImportadas`);
 *   como mucho `LIMITES_IMPORTACION.elementos`;
 * - etiquetas: si se pasan `etiquetasExistentes`, las que solo difieren de una existente en
 *   mayúsculas, tildes o espacios se cambian por ella (`unificarEtiquetas`, UI2c).
 * `texto` es el CV tal como se envió a la IA (ya sin datos de contacto).
 */
export function validarPropuestaImportacion(
  json: unknown,
  contexto: { texto: string; etiquetasExistentes?: readonly string[] },
): PropuestaImportacion | null {
  const existentes = contexto.etiquetasExistentes ?? [];
  if (!esObjeto(json)) return null;
  const lista = leerCampo(json, "e", "elementos");
  if (!Array.isArray(lista)) return null;

  const vistos = new Set<string>();
  const elementos: DatosElemento[] = [];
  for (const item of lista) {
    if (elementos.length >= LIMITES_IMPORTACION.elementos) break;
    const leido = leerElementoImportado(item);
    if (leido === null) continue;
    const elemento = { ...leido, etiquetas: unificarEtiquetas(leido.etiquetas, existentes) };
    const clave = claveElementoImportado(elemento);
    if (vistos.has(clave)) continue;
    vistos.add(clave);
    elementos.push(elemento);
  }

  return { perfil: leerPerfilImportado(leerCampo(json, "p", "perfil"), contexto.texto), elementos };
}

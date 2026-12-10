import { describe, expect, it } from "vitest";
import {
  ESTADOS_CANDIDATURA,
  LIMITES_CANDIDATURA,
  LIMITES_ELEMENTO,
  LIMITES_IMPORTACION,
  LIMITES_OFERTA,
  LIMITES_TEXTO_CV,
  LIMITES_PERFIL,
  LIMITES_VERSION,
  esEstadoCandidatura,
  esPlantilla,
  esTipoElemento,
  esUuid,
  longitud,
  normalizarEnlace,
  parsearDia,
  parsearEtiquetas,
  parsearMes,
  pareceVariasEtiquetas,
  texto,
  validarAcceso,
  validarCandidatura,
  validarElemento,
  validarFiltroEstado,
  validarFiltroEtiqueta,
  validarImportacion,
  validarOferta,
  validarOrden,
  validarPerfil,
  validarTextoCv,
  validarVersion,
  vistaPreviaEtiquetas,
} from "./validation";

describe("texto", () => {
  it("quita espacios de los extremos", () => expect(texto("  hola ")).toBe("hola"));
  it("devuelve cadena vacía si no es texto", () => {
    expect(texto(null)).toBe("");
    expect(texto(42)).toBe("");
  });
  it("una cadena solo de espacios queda vacía", () => expect(texto("   ")).toBe(""));
  it("convierte los saltos \\r\\n y \\r sueltos en \\n", () =>
    expect(texto("uno\r\ndos\rtres\n\ncuatro")).toBe("uno\ndos\ntres\n\ncuatro"));
  it("un texto solo de saltos de línea queda vacío", () => expect(texto("\r\n\r\n")).toBe(""));
});

describe("esUuid", () => {
  it("acepta un uuid válido", () =>
    expect(esUuid("3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b")).toBe(true));
  it("rechaza texto cualquiera", () => expect(esUuid("123")).toBe(false));
  it("rechaza un uuid con caracteres de más", () =>
    expect(esUuid("3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b'; drop table")).toBe(false));
  it("acepta mayúsculas y rechaza vacío, null o un carácter de menos", () => {
    expect(esUuid("3F2B8C1E-9A4D-4E6F-8B2A-1C3D5E7F9A0B")).toBe(true);
    expect(esUuid("")).toBe(false);
    expect(esUuid(null)).toBe(false);
    expect(esUuid("3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0")).toBe(false);
  });
});

describe("validarAcceso", () => {
  it("acepta credenciales válidas y pasa el correo a minúsculas", () =>
    expect(validarAcceso({ email: " Ana@Correo.ES ", password: "secreta123" }, "registro")).toEqual({
      ok: true,
      datos: { email: "ana@correo.es", password: "secreta123" },
    }));

  it("rechaza un correo mal escrito", () =>
    expect(validarAcceso({ email: "ana@correo", password: "secreta123" }, "entrar").ok).toBe(false));

  it("exige 8 caracteres solo al registrarse", () => {
    expect(validarAcceso({ email: "a@b.es", password: "corta" }, "entrar").ok).toBe(true);
    expect(validarAcceso({ email: "a@b.es", password: "corta" }, "registro").ok).toBe(false);
    expect(validarAcceso({ email: "a@b.es", password: "12345678" }, "registro").ok).toBe(true);
  });

  it("rechaza contraseña vacía", () =>
    expect(validarAcceso({ email: "a@b.es", password: "" }, "entrar").ok).toBe(false));
});

describe("longitud", () => {
  it("cuenta caracteres normales", () => expect(longitud("hola")).toBe(4));
  it("una cadena vacía mide 0", () => expect(longitud("")).toBe(0));
  it("cuenta un emoji como un solo carácter, igual que Postgres", () =>
    expect(longitud("a\u{1F600}")).toBe(2));
});

describe("normalizarEnlace", () => {
  it("deja igual un enlace con https://", () =>
    expect(normalizarEnlace("https://github.com/ana")).toBe("https://github.com/ana"));
  it("añade https:// si falta el protocolo", () =>
    expect(normalizarEnlace("linkedin.com/in/ana")).toBe("https://linkedin.com/in/ana"));
  it("acepta http:// en mayúsculas sin duplicar el protocolo", () =>
    expect(normalizarEnlace("HTTP://ana.es")).toBe("HTTP://ana.es"));
  it("rechaza texto que no es una dirección web", () => {
    expect(normalizarEnlace("mi web")).toBeNull();
    expect(normalizarEnlace("localhost")).toBeNull();
    expect(normalizarEnlace("javascript:alert(1)")).toBeNull();
  });
});

describe("validarPerfil", () => {
  const completo = {
    nombre: "  Ana Pérez ",
    titular: "Desarrolladora web junior",
    correo_contacto: "ana@correo.es",
    telefono: "+34 600 12 34 56",
    ubicacion: "Sevilla",
    resumen: "Me gusta construir interfaces accesibles.",
    linkedin: "linkedin.com/in/ana",
    github: "https://github.com/ana",
    portfolio: "https://ana.dev",
  };

  it("acepta un perfil completo y normaliza los enlaces", () =>
    expect(validarPerfil(completo)).toEqual({
      ok: true,
      datos: {
        ...completo,
        nombre: "Ana Pérez",
        linkedin: "https://linkedin.com/in/ana",
      },
    }));

  it("con solo el nombre, el resto queda en null", () =>
    expect(validarPerfil({ nombre: "Ana", titular: "   ", linkedin: "" })).toEqual({
      ok: true,
      datos: {
        nombre: "Ana",
        titular: null,
        correo_contacto: null,
        telefono: null,
        ubicacion: null,
        resumen: null,
        linkedin: null,
        github: null,
        portfolio: null,
      },
    }));

  it("exige el nombre", () => {
    const r = validarPerfil({ nombre: "   " });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errores.nombre).toBe("Escribe tu nombre.");
  });

  it("rechaza correo, teléfono y enlaces mal escritos", () => {
    const r = validarPerfil({
      nombre: "Ana",
      correo_contacto: "ana@correo",
      telefono: "llámame",
      github: "no es una web",
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errores).sort()).toEqual(["correo_contacto", "github", "telefono"]);
  });

  it("respeta los límites exactos de longitud", () => {
    const enElLimite = {
      nombre: "a".repeat(LIMITES_PERFIL.nombre),
      titular: "a".repeat(LIMITES_PERFIL.titular),
      ubicacion: "a".repeat(LIMITES_PERFIL.ubicacion),
      resumen: "a".repeat(LIMITES_PERFIL.resumen),
      telefono: "1".repeat(LIMITES_PERFIL.telefono),
    };
    expect(validarPerfil(enElLimite).ok).toBe(true);

    const r = validarPerfil({
      nombre: "a".repeat(LIMITES_PERFIL.nombre + 1),
      titular: "a".repeat(LIMITES_PERFIL.titular + 1),
      ubicacion: "a".repeat(LIMITES_PERFIL.ubicacion + 1),
      resumen: "a".repeat(LIMITES_PERFIL.resumen + 1),
      telefono: "1".repeat(LIMITES_PERFIL.telefono + 1),
    });
    expect(r.ok).toBe(false);
    if (!r.ok)
      expect(Object.keys(r.errores).sort()).toEqual([
        "nombre",
        "resumen",
        "telefono",
        "titular",
        "ubicacion",
      ]);
  });

  it("teléfono: acepta el mínimo y rechaza uno más corto", () => {
    expect(validarPerfil({ nombre: "Ana", telefono: "1".repeat(LIMITES_PERFIL.telefonoMinimo) }).ok).toBe(true);
    expect(validarPerfil({ nombre: "Ana", telefono: "1".repeat(LIMITES_PERFIL.telefonoMinimo - 1) }).ok).toBe(false);
  });

  it("enlace: acepta 300 caracteres y rechaza 301 (contando el https:// añadido)", () => {
    const base = "https://a.es/";
    const justo = base + "x".repeat(LIMITES_PERFIL.enlace - base.length);
    expect(validarPerfil({ nombre: "Ana", portfolio: justo }).ok).toBe(true);
    const sinProtocolo = justo.slice("https://".length) + "x".repeat("https://".length - 7);
    expect(validarPerfil({ nombre: "Ana", portfolio: sinProtocolo }).ok).toBe(false);
  });

  it("correo: acepta 254 caracteres y rechaza 255", () => {
    const dominio = "@correo.es";
    const justo = "a".repeat(LIMITES_PERFIL.correo - dominio.length) + dominio;
    expect(validarPerfil({ nombre: "Ana", correo_contacto: justo }).ok).toBe(true);
    expect(validarPerfil({ nombre: "Ana", correo_contacto: "a" + justo }).ok).toBe(false);
  });

  it("resumen con párrafos: 2000 caracteres con \\r\\n se acepta y se guarda con \\n", () => {
    // Cuatro párrafos separados por "\r\n\r\n": 3 separadores × 2 saltos = 6 caracteres tras normalizar.
    const parrafo = "a".repeat(500);
    const ultimo = "a".repeat(LIMITES_PERFIL.resumen - 6 - 3 * 500);
    const enviado = [parrafo, parrafo, parrafo, ultimo].join("\r\n\r\n");
    expect(enviado.length).toBe(LIMITES_PERFIL.resumen + 6); // lo que llega del formulario
    const r = validarPerfil({ nombre: "Ana", resumen: enviado });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.datos.resumen).toBe([parrafo, parrafo, parrafo, ultimo].join("\n\n"));
      expect(longitud(r.datos.resumen ?? "")).toBe(LIMITES_PERFIL.resumen);
      expect(r.datos.resumen).not.toContain("\r");
    }
  });

  it("resumen con párrafos: 2001 caracteres (contando \\r\\n como uno) se rechaza", () => {
    const parrafo = "a".repeat(500);
    const ultimo = "a".repeat(LIMITES_PERFIL.resumen - 6 - 3 * 500 + 1);
    const enviado = [parrafo, parrafo, parrafo, ultimo].join("\r\n\r\n");
    const r = validarPerfil({ nombre: "Ana", resumen: enviado });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errores)).toEqual(["resumen"]);
  });

  it("ignora valores que no son texto (por ejemplo, un archivo)", () =>
    expect(validarPerfil({ nombre: 42 }).ok).toBe(false));
});

describe("esTipoElemento", () => {
  it("acepta los cinco tipos", () => {
    for (const t of ["experiencia", "formacion", "curso", "proyecto", "aptitud"])
      expect(esTipoElemento(t)).toBe(true);
  });
  it("rechaza otros valores", () => {
    expect(esTipoElemento("hobby")).toBe(false);
    expect(esTipoElemento(null)).toBe(false);
  });
  it("distingue mayúsculas y tildes (el valor debe ser exacto)", () => {
    expect(esTipoElemento("Curso")).toBe(false);
    expect(esTipoElemento("formación")).toBe(false);
  });
});

describe("parsearEtiquetas", () => {
  it("separa por comas y quita espacios de los extremos", () =>
    expect(parsearEtiquetas(" IA ,Python")).toEqual(["IA", "Python"]));
  it("quita vacías y duplicadas sin distinguir mayúsculas (se queda la primera)", () =>
    expect(parsearEtiquetas("IA, , ia,Python,,PYTHON, IA")).toEqual(["IA", "Python"]));
  it("deja en uno los espacios interiores repetidos", () =>
    expect(parsearEtiquetas("Machine   learning, machine learning")).toEqual(["Machine learning"]));
  it("sin texto devuelve una lista vacía", () => {
    expect(parsearEtiquetas("")).toEqual([]);
    expect(parsearEtiquetas(" , ,")).toEqual([]);
    expect(parsearEtiquetas(null)).toEqual([]);
  });
});

describe("pareceVariasEtiquetas", () => {
  it("detecta «y» o «e» sueltas entre palabras", () => {
    expect(pareceVariasEtiquetas("Datos y Web")).toBe(true);
    expect(pareceVariasEtiquetas("Diseño e ilustración")).toBe(true);
    expect(pareceVariasEtiquetas("Web Y React")).toBe(true);
  });
  it("no avisa si la «y» o la «e» forman parte de una palabra", () => {
    expect(pareceVariasEtiquetas("Python")).toBe(false);
    expect(pareceVariasEtiquetas("Yoga")).toBe(false);
    expect(pareceVariasEtiquetas("Energía eólica")).toBe(false);
  });
  it("límite: «y» o «e» en un extremo o solas no cuentan", () => {
    expect(pareceVariasEtiquetas("Vitamina E")).toBe(false);
    expect(pareceVariasEtiquetas("y React")).toBe(false);
    expect(pareceVariasEtiquetas("y")).toBe(false);
    expect(pareceVariasEtiquetas("")).toBe(false);
  });
});

describe("vistaPreviaEtiquetas", () => {
  it("muestra lo mismo que guarda parsearEtiquetas", () => {
    const valor = " IA ,python, ia, Datos y Web,,";
    const vista = vistaPreviaEtiquetas(valor);
    expect(vista.etiquetas.map((e) => e.texto)).toEqual(parsearEtiquetas(valor));
    expect(vista.etiquetas.map((e) => e.texto)).toEqual(["IA", "python", "Datos y Web"]);
    expect(vista.hayConjuncion).toBe(true);
    expect(vista.etiquetas[2].conConjuncion).toBe(true);
    expect(vista.etiquetas[0].conConjuncion).toBe(false);
    expect(vista.superaMaximo).toBe(false);
    expect(vista.hayLargas).toBe(false);
  });
  it("sin texto no hay etiquetas ni avisos", () => {
    expect(vistaPreviaEtiquetas(null)).toEqual({
      etiquetas: [],
      superaMaximo: false,
      hayConjuncion: false,
      hayLargas: false,
    });
  });
  it("límite: avisa a partir de una etiqueta más que el máximo", () => {
    const lista = (n: number) => Array.from({ length: n }, (_, i) => `e${i}`).join(",");
    expect(vistaPreviaEtiquetas(lista(LIMITES_ELEMENTO.etiquetas)).superaMaximo).toBe(false);
    expect(vistaPreviaEtiquetas(lista(LIMITES_ELEMENTO.etiquetas + 1)).superaMaximo).toBe(true);
  });
  it("límite: avisa si una etiqueta pasa del máximo de caracteres", () => {
    const justa = "a".repeat(LIMITES_ELEMENTO.etiqueta);
    expect(vistaPreviaEtiquetas(justa).hayLargas).toBe(false);
    const vista = vistaPreviaEtiquetas(`IA, ${justa}b`);
    expect(vista.hayLargas).toBe(true);
    expect(vista.etiquetas.map((e) => e.demasiadoLarga)).toEqual([false, true]);
  });
});

describe("parsearMes", () => {
  it("acepta AAAA-MM y lo pasa al día 1", () => expect(parsearMes("2023-09")).toBe("2023-09-01"));
  it("acepta MM/AAAA", () => expect(parsearMes("9/2023")).toBe("2023-09-01"));
  it("rechaza meses imposibles y formatos raros", () => {
    expect(parsearMes("2023-13")).toBeNull();
    expect(parsearMes("2023-00")).toBeNull();
    expect(parsearMes("2023-09-15")).toBeNull();
    expect(parsearMes("septiembre")).toBeNull();
  });
  it("respeta los años límite", () => {
    expect(parsearMes("1900-01")).toBe("1900-01-01");
    expect(parsearMes("2100-12")).toBe("2100-12-01");
    expect(parsearMes("1899-12")).toBeNull();
    expect(parsearMes("2101-01")).toBeNull();
  });
});

describe("validarElemento", () => {
  const curso = {
    tipo: "curso",
    titulo: " Introducción a la IA ",
    entidad: "Coursera",
    fecha_inicio: "2024-01",
    fecha_fin: "2024-03",
    descripcion: "Redes neuronales\r\ny Python.",
    enlace: "coursera.org/certificado/123",
    etiquetas: "IA, Python",
  };

  it("acepta un curso completo y normaliza sus datos", () =>
    expect(validarElemento(curso)).toEqual({
      ok: true,
      datos: {
        tipo: "curso",
        titulo: "Introducción a la IA",
        entidad: "Coursera",
        fecha_inicio: "2024-01-01",
        fecha_fin: "2024-03-01",
        descripcion: "Redes neuronales\ny Python.",
        enlace: "https://coursera.org/certificado/123",
        etiquetas: ["IA", "Python"],
      },
    }));

  it("acepta solo tipo y título; los opcionales quedan en null y sin etiquetas", () =>
    expect(validarElemento({ tipo: "aptitud", titulo: "Inglés C1" })).toEqual({
      ok: true,
      datos: {
        tipo: "aptitud",
        titulo: "Inglés C1",
        entidad: null,
        fecha_inicio: null,
        fecha_fin: null,
        descripcion: null,
        enlace: null,
        etiquetas: [],
      },
    }));

  it("sin fecha de fin significa actualidad", () => {
    const r = validarElemento({ ...curso, fecha_fin: "" });
    expect(r.ok && r.datos.fecha_fin).toBeNull();
  });

  it("rechaza tipo desconocido y título vacío", () => {
    const r = validarElemento({ ...curso, tipo: "hobby", titulo: "   " });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errores).sort()).toEqual(["tipo", "titulo"]);
  });

  it("rechaza fechas mal escritas", () => {
    const r = validarElemento({ ...curso, fecha_inicio: "2024-13", fecha_fin: "ayer" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errores).sort()).toEqual(["fecha_fin", "fecha_inicio"]);
  });

  it("rechaza fin anterior a inicio y acepta fin igual a inicio", () => {
    const r = validarElemento({ ...curso, fecha_inicio: "2024-03", fecha_fin: "2024-02" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errores.fecha_fin).toMatch(/anterior/);
    expect(validarElemento({ ...curso, fecha_inicio: "2024-03", fecha_fin: "2024-03" }).ok).toBe(true);
  });

  it("rechaza fecha de fin sin fecha de inicio", () => {
    const r = validarElemento({ ...curso, fecha_inicio: "", fecha_fin: "2024-03" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errores.fecha_fin).toMatch(/inicio/);
  });

  it("rechaza un enlace que no es una web", () => {
    const r = validarElemento({ ...curso, enlace: "javascript:alert(1)" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errores)).toEqual(["enlace"]);
  });

  it("acepta textos justo en el límite", () =>
    expect(
      validarElemento({
        ...curso,
        titulo: "a".repeat(LIMITES_ELEMENTO.titulo),
        entidad: "a".repeat(LIMITES_ELEMENTO.entidad),
        descripcion: "a".repeat(LIMITES_ELEMENTO.descripcion),
        enlace: `https://e.es/${"a".repeat(LIMITES_ELEMENTO.enlace - 13)}`,
      }).ok,
    ).toBe(true));

  it("rechaza textos que pasan del límite por un carácter", () => {
    const r = validarElemento({
      ...curso,
      titulo: "a".repeat(LIMITES_ELEMENTO.titulo + 1),
      entidad: "a".repeat(LIMITES_ELEMENTO.entidad + 1),
      descripcion: "a".repeat(LIMITES_ELEMENTO.descripcion + 1),
      enlace: `https://e.es/${"a".repeat(LIMITES_ELEMENTO.enlace - 12)}`,
    });
    expect(r.ok).toBe(false);
    if (!r.ok)
      expect(Object.keys(r.errores).sort()).toEqual(["descripcion", "enlace", "entidad", "titulo"]);
  });

  it("acepta el máximo de etiquetas y de longitud por etiqueta", () => {
    const muchas = Array.from({ length: LIMITES_ELEMENTO.etiquetas }, (_, i) => `e${i}`).join(",");
    expect(validarElemento({ ...curso, etiquetas: muchas }).ok).toBe(true);
    expect(validarElemento({ ...curso, etiquetas: "a".repeat(LIMITES_ELEMENTO.etiqueta) }).ok).toBe(true);
  });

  it("rechaza una etiqueta de más o una etiqueta demasiado larga", () => {
    const demasiadas = Array.from({ length: LIMITES_ELEMENTO.etiquetas + 1 }, (_, i) => `e${i}`).join(",");
    const r1 = validarElemento({ ...curso, etiquetas: demasiadas });
    expect(r1.ok).toBe(false);
    if (!r1.ok) expect(r1.errores.etiquetas).toMatch(/máximo/);
    const r2 = validarElemento({ ...curso, etiquetas: `IA, ${"a".repeat(LIMITES_ELEMENTO.etiqueta + 1)}` });
    expect(r2.ok).toBe(false);
    if (!r2.ok) expect(r2.errores.etiquetas).toMatch(/caracteres/);
  });

  it("las duplicadas no cuentan para el máximo de etiquetas", () => {
    const repetidas = Array.from({ length: LIMITES_ELEMENTO.etiquetas + 5 }, () => "IA").join(",");
    const r = validarElemento({ ...curso, etiquetas: repetidas });
    expect(r.ok && r.datos.etiquetas).toEqual(["IA"]);
  });
});

describe("validarFiltroEtiqueta", () => {
  it("devuelve la etiqueta limpia", () => {
    expect(validarFiltroEtiqueta("IA")).toBe("IA");
    expect(validarFiltroEtiqueta("  Machine   learning ")).toBe("Machine learning");
  });
  it("de una lista de valores usa el primero", () =>
    expect(validarFiltroEtiqueta(["Python", "IA"])).toBe("Python"));
  it("sin filtro o con un valor no válido devuelve null", () => {
    expect(validarFiltroEtiqueta(undefined)).toBeNull();
    expect(validarFiltroEtiqueta("")).toBeNull();
    expect(validarFiltroEtiqueta("   ")).toBeNull();
    expect(validarFiltroEtiqueta([])).toBeNull();
    expect(validarFiltroEtiqueta("IA, Python")).toBeNull();
  });
  it("respeta el límite de longitud de una etiqueta", () => {
    expect(validarFiltroEtiqueta("a".repeat(LIMITES_ELEMENTO.etiqueta))).toBe("a".repeat(LIMITES_ELEMENTO.etiqueta));
    expect(validarFiltroEtiqueta("a".repeat(LIMITES_ELEMENTO.etiqueta + 1))).toBeNull();
  });
});

describe("esPlantilla", () => {
  it("acepta las tres plantillas", () => {
    expect(esPlantilla("clasica")).toBe(true);
    expect(esPlantilla("moderna")).toBe(true);
    expect(esPlantilla("ats")).toBe(true);
  });
  it("rechaza otras", () => {
    expect(esPlantilla("Clásica")).toBe(false);
    expect(esPlantilla(3)).toBe(false);
  });
  it("rechaza la cadena vacía", () => expect(esPlantilla("")).toBe(false));
});

describe("validarVersion", () => {
  const A = "11111111-1111-4111-8111-111111111111";
  const B = "22222222-2222-4222-8222-222222222222";
  const valida = {
    nombre: "  Frontend junior ",
    plantilla: "moderna",
    etiquetas: ["Web", " web ", "React"],
    resumen: "",
    elementos: [A, B],
  };

  it("acepta una versión válida y limpia sus datos", () => {
    expect(validarVersion(valida)).toEqual({
      ok: true,
      datos: {
        nombre: "Frontend junior",
        plantilla: "moderna",
        etiquetas: ["Web", "React"],
        titular: null,
        resumen: null,
        elementos: [A, B],
      },
    });
  });

  it("guarda el titular propio sin espacios sobrantes; vacío o solo espacios = null (C2.6a)", () => {
    const r = validarVersion({ ...valida, titular: "  Formadora en desarrollo web \r\n" });
    expect(r.ok && r.datos.titular).toBe("Formadora en desarrollo web");
    const vacio = validarVersion({ ...valida, titular: "   " });
    expect(vacio.ok && vacio.datos.titular).toBeNull();
    const noTexto = validarVersion({ ...valida, titular: 42 });
    expect(noTexto.ok && noTexto.datos.titular).toBeNull();
  });

  it("límite del titular: igual al del perfil; acepta el máximo exacto y rechaza uno más", () => {
    expect(LIMITES_VERSION.titular).toBe(LIMITES_PERFIL.titular);
    const limite = validarVersion({ ...valida, titular: "t".repeat(LIMITES_VERSION.titular) });
    expect(limite.ok && limite.datos.titular).toBe("t".repeat(LIMITES_VERSION.titular));
    const pasado = validarVersion({ ...valida, titular: "t".repeat(LIMITES_VERSION.titular + 1) });
    expect(pasado.ok).toBe(false);
    if (!pasado.ok) {
      expect(Object.keys(pasado.errores)).toEqual(["titular"]);
      expect(pasado.errores.titular).toBe(
        `El titular no puede pasar de ${LIMITES_VERSION.titular} caracteres.`,
      );
    }
  });

  it("pasa los ids a minúsculas y quita los repetidos, en el orden recibido", () => {
    const r = validarVersion({ ...valida, elementos: [B, A.toUpperCase(), A] });
    expect(r.ok && r.datos.elementos).toEqual([B, A]);
  });

  it("acepta una versión sin etiquetas (elementos marcados a mano)", () => {
    const r = validarVersion({ ...valida, etiquetas: undefined });
    expect(r.ok && r.datos.etiquetas).toEqual([]);
  });

  it("exige nombre, plantilla válida y al menos un elemento", () => {
    const r = validarVersion({ nombre: " ", plantilla: "rara", elementos: [] });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(Object.keys(r.errores).sort()).toEqual(["elementos", "nombre", "plantilla"]);
      expect(r.errores.elementos).toBe("Elige al menos un elemento de tu trayectoria.");
    }
  });

  it("rechaza ids que no son uuid", () => {
    const r = validarVersion({ ...valida, elementos: [A, "1; drop table"] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errores.elementos).toMatch(/no es válido/);
  });

  it("rechaza valores de etiqueta que no son texto como si estuvieran vacíos", () => {
    const r = validarVersion({ ...valida, etiquetas: [42, "Web"] });
    expect(r.ok && r.datos.etiquetas).toEqual(["Web"]);
  });

  it("acepta los límites exactos y rechaza uno más", () => {
    const ids = (n: number) =>
      Array.from({ length: n }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`);
    const etiquetas = (n: number) => Array.from({ length: n }, (_, i) => `e${i}`);
    const limite = validarVersion({
      nombre: "n".repeat(LIMITES_VERSION.nombre),
      plantilla: "ats",
      etiquetas: [...etiquetas(LIMITES_VERSION.etiquetas - 1), "x".repeat(LIMITES_VERSION.etiqueta)],
      resumen: "r".repeat(LIMITES_VERSION.resumen),
      elementos: ids(LIMITES_VERSION.elementos),
    });
    expect(limite.ok).toBe(true);

    const pasado = validarVersion({
      nombre: "n".repeat(LIMITES_VERSION.nombre + 1),
      plantilla: "ats",
      etiquetas: etiquetas(LIMITES_VERSION.etiquetas + 1),
      resumen: "r".repeat(LIMITES_VERSION.resumen + 1),
      elementos: ids(LIMITES_VERSION.elementos + 1),
    });
    expect(pasado.ok).toBe(false);
    if (!pasado.ok)
      expect(Object.keys(pasado.errores).sort()).toEqual(["elementos", "etiquetas", "nombre", "resumen"]);

    const etiquetaLarga = validarVersion({ ...valida, etiquetas: ["x".repeat(LIMITES_VERSION.etiqueta + 1)] });
    expect(etiquetaLarga.ok).toBe(false);
  });
});

describe("validarOrden", () => {
  const A = "11111111-1111-4111-8111-111111111111";
  const B = "22222222-2222-4222-8222-222222222222";

  it("acepta ids válidos en el orden recibido, en minúsculas y sin repetir", () => {
    expect(validarOrden([B, A.toUpperCase(), B])).toEqual({ ok: true, datos: [B, A] });
  });

  it("rechaza valores que no son uuid", () => {
    const r = validarOrden([A, "1; drop table"]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errores.elementos).toMatch(/no es válido/);
  });

  it("límite: sin orden es válido y más del máximo no", () => {
    expect(validarOrden([])).toEqual({ ok: true, datos: [] });
    const muchos = Array.from(
      { length: LIMITES_VERSION.elementos + 1 },
      (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
    );
    expect(validarOrden(muchos).ok).toBe(false);
    expect(validarOrden(muchos.slice(0, LIMITES_VERSION.elementos)).ok).toBe(true);
  });
});

describe("validarOferta", () => {
  const oferta = "Buscamos desarrolladora front-end con React y TypeScript.";

  it("acepta una oferta y le quita los espacios de los extremos", () => {
    expect(validarOferta(`  ${oferta}\n`)).toEqual({ ok: true, datos: oferta });
  });

  it("rechaza una oferta vacía, demasiado corta o que no es texto", () => {
    expect(validarOferta("   ").ok).toBe(false);
    expect(validarOferta(null).ok).toBe(false);
    const corta = validarOferta("React");
    expect(corta.ok).toBe(false);
    if (!corta.ok) expect(corta.errores.oferta).toMatch(/demasiado corto/);
  });

  it("límite: exactamente el máximo pasa y uno más no", () => {
    const justa = "a".repeat(LIMITES_OFERTA.maximo);
    expect(validarOferta(justa).ok).toBe(true);
    expect(validarOferta(`${justa}a`).ok).toBe(false);
    expect(validarOferta("a".repeat(LIMITES_OFERTA.minimo)).ok).toBe(true);
    expect(validarOferta("a".repeat(LIMITES_OFERTA.minimo - 1)).ok).toBe(false);
  });

  it("límite: los saltos \\r\\n cuentan como uno, igual que en el navegador", () => {
    const parrafo = "b".repeat(99);
    // 100 párrafos de 99 caracteres separados por saltos: 9999 caracteres con "\n".
    const conSaltos = Array.from({ length: 100 }, () => parrafo).join("\r\n");
    const r = validarOferta(conSaltos);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.datos).not.toContain("\r");
      expect(longitud(r.datos)).toBe(LIMITES_OFERTA.maximo - 1);
    }
  });
});

describe("validarTextoCv", () => {
  it("acepta un CV y normaliza los saltos de línea", () => {
    const cv = "Ana Prueba\r\nDesarrolladora web en Acme desde 2021 hasta la actualidad.";
    expect(validarTextoCv(`  ${cv}  `)).toEqual({ ok: true, datos: cv.replace("\r\n", "\n") });
  });

  it("rechaza un texto vacío o que no es texto", () => {
    expect(validarTextoCv("   ")).toEqual({ ok: false, errores: { texto: "Pega el texto de tu CV." } });
    expect(validarTextoCv(null).ok).toBe(false);
  });

  it("aplica los límites justos de longitud (caso límite)", () => {
    expect(validarTextoCv("a".repeat(LIMITES_TEXTO_CV.minimo)).ok).toBe(true);
    expect(validarTextoCv("a".repeat(LIMITES_TEXTO_CV.minimo - 1)).ok).toBe(false);
    expect(validarTextoCv("a".repeat(LIMITES_TEXTO_CV.maximo)).ok).toBe(true);
    const largo = validarTextoCv("a".repeat(LIMITES_TEXTO_CV.maximo + 1));
    expect(largo.ok).toBe(false);
    if (!largo.ok) expect(largo.errores.texto).toContain(String(LIMITES_TEXTO_CV.maximo));
  });
});

describe("validarImportacion", () => {
  const elemento = {
    tipo: "experiencia",
    titulo: "Desarrolladora web",
    entidad: "Acme",
    fecha_inicio: "2021-09",
    fecha_fin: "",
    descripcion: "",
    enlace: "",
    etiquetas: "Web, React",
  };

  it("valida los elementos marcados y solo los campos del perfil marcados", () => {
    const r = validarImportacion({
      elementos: [JSON.stringify(elemento)],
      perfil: { titular: " Desarrolladora ", linkedin: "linkedin.com/in/ana", resumen: "" },
    });
    expect(r).toEqual({
      ok: true,
      datos: {
        elementos: [
          {
            tipo: "experiencia",
            titulo: "Desarrolladora web",
            entidad: "Acme",
            fecha_inicio: "2021-09-01",
            fecha_fin: null,
            descripcion: null,
            enlace: null,
            etiquetas: ["Web", "React"],
          },
        ],
        // El resumen marcado pero vacío se ignora; el nombre no se ha marcado y no aparece.
        perfil: { titular: "Desarrolladora", linkedin: "https://linkedin.com/in/ana" },
      },
    });
  });

  it("sin nada marcado no devuelve nada para guardar", () => {
    expect(validarImportacion({ elementos: [], perfil: {} })).toEqual({
      ok: false,
      errores: { seleccion: "Marca al menos un elemento o un dato del perfil para guardarlo." },
    });
  });

  it("rechaza todo si un elemento no es válido (manipulado en el navegador)", () => {
    for (const malo of [
      JSON.stringify({ ...elemento, tipo: "hobby" }),
      JSON.stringify({ ...elemento, titulo: "x".repeat(LIMITES_ELEMENTO.titulo + 1) }),
      JSON.stringify({ ...elemento, fecha_inicio: "2022-01", fecha_fin: "2021-01" }),
      "no es json",
      JSON.stringify([elemento]),
      42,
    ]) {
      const r = validarImportacion({ elementos: [JSON.stringify(elemento), malo], perfil: {} });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.errores.elementos).toBeDefined();
    }
  });

  it("rechaza un dato del perfil no válido", () => {
    const r = validarImportacion({
      elementos: [JSON.stringify(elemento)],
      perfil: { github: "no es una web", nombre: "x".repeat(LIMITES_PERFIL.nombre + 1) },
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errores.perfil).toBeDefined();
  });

  it("acepta justo el máximo de elementos y rechaza uno más (caso límite)", () => {
    const uno = JSON.stringify(elemento);
    const justo = validarImportacion({
      elementos: Array.from({ length: LIMITES_IMPORTACION.elementos }, () => uno),
      perfil: {},
    });
    expect(justo.ok).toBe(true);
    const demasiados = validarImportacion({
      elementos: Array.from({ length: LIMITES_IMPORTACION.elementos + 1 }, () => uno),
      perfil: {},
    });
    expect(demasiados.ok).toBe(false);
  });

  it("solo con el perfil marcado (sin elementos) también vale", () => {
    expect(validarImportacion({ elementos: [], perfil: { nombre: "Ana" } })).toEqual({
      ok: true,
      datos: { elementos: [], perfil: { nombre: "Ana" } },
    });
  });
});

describe("esEstadoCandidatura", () => {
  it("acepta un estado de la lista", () => expect(esEstadoCandidatura("entrevista")).toBe(true));
  it("rechaza uno que no está", () => expect(esEstadoCandidatura("aceptada")).toBe(false));
  it("distingue mayúsculas y rechaza lo que no es texto", () => {
    expect(esEstadoCandidatura("Enviada")).toBe(false);
    expect(esEstadoCandidatura(null)).toBe(false);
    expect(ESTADOS_CANDIDATURA).toHaveLength(5);
  });
});

describe("parsearDia", () => {
  it("acepta un día válido", () => expect(parsearDia("2026-03-15")).toBe("2026-03-15"));
  it("rechaza días que no existen y otros formatos", () => {
    expect(parsearDia("2026-02-30")).toBeNull();
    expect(parsearDia("2026-13-01")).toBeNull();
    expect(parsearDia("15/03/2026")).toBeNull();
    expect(parsearDia("2026-3-15")).toBeNull();
  });
  it("límites: 29 de febrero, años 1900 y 2100", () => {
    expect(parsearDia("2024-02-29")).toBe("2024-02-29");
    expect(parsearDia("2025-02-29")).toBeNull();
    expect(parsearDia("1900-01-01")).toBe("1900-01-01");
    expect(parsearDia("2100-12-31")).toBe("2100-12-31");
    expect(parsearDia("1899-12-31")).toBeNull();
    expect(parsearDia("2101-01-01")).toBeNull();
  });
});

describe("validarCandidatura", () => {
  const valida = {
    empresa: " Acme ",
    puesto: "Formadora",
    enlace: "acme.es/empleo",
    fecha: "2026-03-15",
    estado: "enviada",
    version_id: "3F2B8C1E-9A4D-4E6F-8B2A-1C3D5E7F9A0B",
    notas: "",
  };

  it("acepta una candidatura válida y la normaliza", () =>
    expect(validarCandidatura(valida)).toEqual({
      ok: true,
      datos: {
        empresa: "Acme",
        puesto: "Formadora",
        enlace: "https://acme.es/empleo",
        fecha: "2026-03-15",
        estado: "enviada",
        version_id: "3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b",
        notas: null,
      },
    }));

  it("sin versión ni enlace, quedan a null", () => {
    const r = validarCandidatura({ ...valida, enlace: "", version_id: "" });
    expect(r.ok && [r.datos.enlace, r.datos.version_id]).toEqual([null, null]);
  });

  it("exige empresa, puesto, fecha y estado", () => {
    const r = validarCandidatura({});
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errores).sort()).toEqual(["empresa", "estado", "fecha", "puesto"]);
  });

  it("rechaza un estado fuera de la lista", () => {
    const r = validarCandidatura({ ...valida, estado: "aceptada" });
    expect(r.ok === false && r.errores.estado).toBe("Elige un estado de la lista.");
  });

  it("solo acepta enlaces http o https", () => {
    expect(validarCandidatura({ ...valida, enlace: "javascript:alert(1)" }).ok).toBe(false);
    expect(validarCandidatura({ ...valida, enlace: "ftp://acme.es/oferta" }).ok).toBe(false);
    expect(validarCandidatura({ ...valida, enlace: "http://acme.es/oferta" }).ok).toBe(true);
  });

  it("rechaza una fecha imposible", () => {
    const r = validarCandidatura({ ...valida, fecha: "2026-02-30" });
    expect(r.ok === false && "fecha" in r.errores).toBe(true);
  });

  it("rechaza una versión que no es un id", () => {
    const r = validarCandidatura({ ...valida, version_id: "123" });
    expect(r.ok === false && r.errores.version_id).toBe("Elige una versión de la lista.");
  });

  it("límites de longitud: justo en el máximo vale, uno más no", () => {
    const { empresa, puesto, notas, enlace } = LIMITES_CANDIDATURA;
    expect(
      validarCandidatura({
        ...valida,
        empresa: "a".repeat(empresa),
        puesto: "b".repeat(puesto),
        notas: "c".repeat(notas),
        enlace: `https://a.es/${"x".repeat(enlace - 13)}`,
      }).ok,
    ).toBe(true);
    const r = validarCandidatura({
      ...valida,
      empresa: "a".repeat(empresa + 1),
      puesto: "b".repeat(puesto + 1),
      notas: "c".repeat(notas + 1),
      enlace: `https://a.es/${"x".repeat(enlace - 12)}`,
    });
    expect(r.ok === false && Object.keys(r.errores).sort()).toEqual([
      "empresa",
      "enlace",
      "notas",
      "puesto",
    ]);
  });
});

describe("validarFiltroEstado", () => {
  it("acepta un estado válido", () => expect(validarFiltroEstado("oferta")).toBe("oferta"));
  it("rechaza un estado desconocido o vacío", () => {
    expect(validarFiltroEstado("aceptada")).toBeNull();
    expect(validarFiltroEstado("")).toBeNull();
    expect(validarFiltroEstado(undefined)).toBeNull();
  });
  it("de una lista usa el primero y quita espacios", () => {
    expect(validarFiltroEstado(["enviada", "oferta"])).toBe("enviada");
    expect(validarFiltroEstado(" entrevista ")).toBe("entrevista");
  });
});

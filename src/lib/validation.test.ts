import { describe, expect, it } from "vitest";
import {
  LIMITES_ELEMENTO,
  LIMITES_PERFIL,
  esTipoElemento,
  esUuid,
  longitud,
  normalizarEnlace,
  parsearEtiquetas,
  parsearMes,
  texto,
  validarAcceso,
  validarElemento,
  validarFiltroEtiqueta,
  validarPerfil,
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

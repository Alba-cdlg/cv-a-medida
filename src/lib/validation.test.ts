import { describe, expect, it } from "vitest";
import {
  LIMITES_PERFIL,
  esUuid,
  longitud,
  normalizarEnlace,
  texto,
  validarAcceso,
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

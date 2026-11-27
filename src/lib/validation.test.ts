import { describe, expect, it } from "vitest";
import { esUuid, texto, validarAcceso } from "./validation";

describe("texto", () => {
  it("quita espacios de los extremos", () => expect(texto("  hola ")).toBe("hola"));
  it("devuelve cadena vacía si no es texto", () => {
    expect(texto(null)).toBe("");
    expect(texto(42)).toBe("");
  });
  it("una cadena solo de espacios queda vacía", () => expect(texto("   ")).toBe(""));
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

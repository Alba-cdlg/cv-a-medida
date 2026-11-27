"use client";

import Link from "next/link";
import { useActionState } from "react";
import { iniciarSesion, registrarse } from "@/app/login/actions";
import type { EstadoFormulario } from "@/lib/tipos";

export function FormularioAcceso({ modo }: { modo: "entrar" | "registro" }) {
  const accion = modo === "entrar" ? iniciarSesion : registrarse;
  const [estado, enviar, enviando] = useActionState<EstadoFormulario, FormData>(accion, {});

  return (
    <form action={enviar} className="tarjeta formulario" noValidate>
      {estado.error && (
        <p role="alert" className="aviso aviso-error">
          {estado.error}
        </p>
      )}
      {estado.mensaje && (
        <p role="status" className="aviso aviso-ok">
          {estado.mensaje}
        </p>
      )}

      <div className="campo">
        <label htmlFor="email">Correo electrónico</label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          defaultValue={estado.valores?.email ?? ""}
          aria-invalid={Boolean(estado.errores?.email)}
          aria-describedby={estado.errores?.email ? "email-error" : undefined}
        />
        {estado.errores?.email && (
          <p id="email-error" role="alert" className="error-campo">
            {estado.errores.email}
          </p>
        )}
      </div>

      <div className="campo">
        <label htmlFor="password">Contraseña</label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete={modo === "entrar" ? "current-password" : "new-password"}
          required
          minLength={modo === "registro" ? 8 : undefined}
          aria-invalid={Boolean(estado.errores?.password)}
          aria-describedby={estado.errores?.password ? "password-error" : undefined}
        />
        {estado.errores?.password && (
          <p id="password-error" role="alert" className="error-campo">
            {estado.errores.password}
          </p>
        )}
      </div>

      <button type="submit" className="boton" disabled={enviando}>
        {enviando ? "Un momento…" : modo === "entrar" ? "Entrar" : "Crear cuenta"}
      </button>

      <p className="pie-formulario">
        {modo === "entrar" ? (
          <>
            ¿No tienes cuenta? <Link href="/registro">Crea una</Link>
          </>
        ) : (
          <>
            ¿Ya tienes cuenta? <Link href="/login">Entra</Link>
          </>
        )}
      </p>
    </form>
  );
}

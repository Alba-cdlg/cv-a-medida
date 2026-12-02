"use client";

import { useActionState } from "react";
import { guardarPerfil } from "@/app/informacion/actions";
import type { EstadoFormulario } from "@/lib/tipos";
import { LIMITES_PERFIL } from "@/lib/validation";

type Campo = {
  nombre: string;
  etiqueta: string;
  tipo?: "text" | "email" | "tel" | "url";
  autoComplete?: string;
  maximo: number;
  obligatorio?: boolean;
  ayuda?: string;
};

const DATOS: Campo[] = [
  { nombre: "nombre", etiqueta: "Nombre completo", autoComplete: "name", maximo: LIMITES_PERFIL.nombre, obligatorio: true },
  { nombre: "titular", etiqueta: "Titular", maximo: LIMITES_PERFIL.titular, ayuda: "Por ejemplo: Desarrolladora web junior" },
  { nombre: "correo_contacto", etiqueta: "Correo de contacto", tipo: "email", autoComplete: "email", maximo: LIMITES_PERFIL.correo },
  { nombre: "telefono", etiqueta: "Teléfono", tipo: "tel", autoComplete: "tel", maximo: LIMITES_PERFIL.telefono },
  { nombre: "ubicacion", etiqueta: "Ubicación", autoComplete: "address-level2", maximo: LIMITES_PERFIL.ubicacion, ayuda: "Por ejemplo: Sevilla" },
];

const ENLACES: Campo[] = [
  { nombre: "linkedin", etiqueta: "LinkedIn", tipo: "url", maximo: LIMITES_PERFIL.enlace },
  { nombre: "github", etiqueta: "GitHub", tipo: "url", maximo: LIMITES_PERFIL.enlace },
  { nombre: "portfolio", etiqueta: "Portfolio o web personal", tipo: "url", maximo: LIMITES_PERFIL.enlace },
];

export function FormularioPerfil({ inicial }: { inicial: Record<string, string> }) {
  const [estado, enviar, enviando] = useActionState<EstadoFormulario, FormData>(guardarPerfil, {});
  const valores = estado.valores ?? inicial;

  function campo({ nombre, etiqueta, tipo = "text", autoComplete, maximo, obligatorio, ayuda }: Campo) {
    const error = estado.errores?.[nombre];
    const descripcion = [ayuda ? `${nombre}-ayuda` : "", error ? `${nombre}-error` : ""]
      .filter(Boolean)
      .join(" ");
    return (
      <div className="campo" key={nombre}>
        <label htmlFor={nombre}>
          {etiqueta}
          {obligatorio ? " (obligatorio)" : ""}
        </label>
        <input
          id={nombre}
          name={nombre}
          type={tipo}
          autoComplete={autoComplete ?? "off"}
          maxLength={maximo}
          required={obligatorio}
          defaultValue={valores[nombre] ?? ""}
          aria-invalid={Boolean(error)}
          aria-describedby={descripcion || undefined}
        />
        {ayuda && (
          <p id={`${nombre}-ayuda`} className="ayuda-campo">
            {ayuda}
          </p>
        )}
        {error && (
          <p id={`${nombre}-error`} role="alert" className="error-campo">
            {error}
          </p>
        )}
      </div>
    );
  }

  const errorResumen = estado.errores?.resumen;

  return (
    <>
      {/* Región de estado siempre montada y fuera del formulario (que se vuelve a montar),
          para que los lectores de pantalla anuncien el mensaje. Se vacía mientras se envía
          para que un mismo mensaje repetido se anuncie otra vez. */}
      <div role="status" className="region-estado">
        {!enviando && estado.mensaje && <p className="aviso aviso-ok">{estado.mensaje}</p>}
      </div>
      {/* `key` vuelve a montar el formulario con los valores devueltos tras cada envío. */}
      <form action={enviar} className="tarjeta formulario" noValidate key={JSON.stringify(valores)}>
        {estado.error && (
          <p role="alert" className="aviso aviso-error">
            {estado.error}
          </p>
        )}

        <div className="fila-campos">{DATOS.map(campo)}</div>

        <div className="campo">
          <label htmlFor="resumen">Resumen profesional</label>
          <textarea
            id="resumen"
            name="resumen"
            rows={6}
            maxLength={LIMITES_PERFIL.resumen}
            defaultValue={valores.resumen ?? ""}
            aria-invalid={Boolean(errorResumen)}
            aria-describedby={errorResumen ? "resumen-error" : undefined}
          />
          {errorResumen && (
            <p id="resumen-error" role="alert" className="error-campo">
              {errorResumen}
            </p>
          )}
        </div>

        <fieldset className="grupo-campos">
          <legend>Enlaces</legend>
          <div className="fila-campos">{ENLACES.map(campo)}</div>
        </fieldset>

        <div>
          <button type="submit" className="boton" disabled={enviando}>
            {enviando ? "Guardando…" : "Guardar perfil"}
          </button>
        </div>
      </form>
    </>
  );
}

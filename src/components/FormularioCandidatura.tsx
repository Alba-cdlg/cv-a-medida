"use client";

import { useActionState } from "react";
import { actualizarCandidatura, crearCandidatura } from "@/app/candidaturas/actions";
import { NOMBRES_ESTADO } from "@/lib/candidaturas";
import type { EstadoFormulario } from "@/lib/tipos";
import { ESTADOS_CANDIDATURA, LIMITES_CANDIDATURA } from "@/lib/validation";

type Campo = {
  nombre: string;
  etiqueta: string;
  tipo?: "text" | "url" | "date";
  maximo?: number;
  obligatorio?: boolean;
  ayuda?: string;
};

const PRINCIPALES: Campo[] = [
  { nombre: "empresa", etiqueta: "Empresa", maximo: LIMITES_CANDIDATURA.empresa, obligatorio: true },
  { nombre: "puesto", etiqueta: "Puesto", maximo: LIMITES_CANDIDATURA.puesto, obligatorio: true },
];

const ENLACE: Campo = {
  nombre: "enlace",
  etiqueta: "Enlace a la oferta",
  tipo: "url",
  maximo: LIMITES_CANDIDATURA.enlace,
  ayuda: "Dirección web de la oferta, por ejemplo https://empresa.es/empleo",
};

const FECHA: Campo = {
  nombre: "fecha",
  etiqueta: "Fecha",
  tipo: "date",
  obligatorio: true,
  ayuda: "Cuándo la enviaste o piensas enviarla",
};

/** Candidatura que se edita: su id y los valores con que se rellena el formulario. */
type CandidaturaEditable = { id: string; valores: Record<string, string> };

/**
 * Formulario de una candidatura. Sin `candidatura`, sirve para apuntar una nueva (con la
 * fecha `hoy` ya puesta); con `candidatura`, para editarla. `versiones` son las versiones
 * del CV de la persona para vincular la que usó.
 */
export function FormularioCandidatura({
  versiones,
  hoy,
  candidatura,
}: {
  versiones: { id: string; nombre: string }[];
  hoy: string;
  candidatura?: CandidaturaEditable;
}) {
  const [estado, enviar, enviando] = useActionState<EstadoFormulario, FormData>(
    candidatura ? actualizarCandidatura : crearCandidatura,
    {},
  );
  const valores = estado.valores ?? candidatura?.valores ?? {};

  function descripcionDe(nombre: string, ayuda?: string) {
    const error = estado.errores?.[nombre];
    return [ayuda ? `candidatura-${nombre}-ayuda` : "", error ? `candidatura-${nombre}-error` : ""]
      .filter(Boolean)
      .join(" ") || undefined;
  }

  function mensajes(nombre: string, ayuda?: string) {
    const error = estado.errores?.[nombre];
    return (
      <>
        {ayuda && (
          <p id={`candidatura-${nombre}-ayuda`} className="ayuda-campo">
            {ayuda}
          </p>
        )}
        {error && (
          <p id={`candidatura-${nombre}-error`} role="alert" className="error-campo">
            {error}
          </p>
        )}
      </>
    );
  }

  function campo({ nombre, etiqueta, tipo = "text", maximo, obligatorio, ayuda }: Campo) {
    return (
      <div className="campo" key={nombre}>
        <label htmlFor={`candidatura-${nombre}`}>
          {etiqueta}
          {obligatorio ? " (obligatorio)" : ""}
        </label>
        <input
          id={`candidatura-${nombre}`}
          name={nombre}
          type={tipo}
          autoComplete="off"
          maxLength={maximo}
          required={obligatorio}
          defaultValue={valores[nombre] ?? (nombre === "fecha" ? hoy : "")}
          aria-invalid={Boolean(estado.errores?.[nombre])}
          aria-describedby={descripcionDe(nombre, ayuda)}
        />
        {mensajes(nombre, ayuda)}
      </div>
    );
  }

  return (
    <>
      {/* Región de estado siempre montada y fuera del formulario (que se vuelve a montar). */}
      <div role="status" className="region-estado">
        {!enviando && estado.mensaje && <p className="aviso aviso-ok">{estado.mensaje}</p>}
      </div>
      {/* `key` vuelve a montar el formulario con los valores devueltos tras cada envío. */}
      <form action={enviar} className="tarjeta formulario" noValidate key={JSON.stringify(valores)}>
        {candidatura && <input type="hidden" name="id" value={candidatura.id} />}
        {estado.error && (
          <p role="alert" className="aviso aviso-error">
            {estado.error}
          </p>
        )}

        <div className="fila-campos">{PRINCIPALES.map(campo)}</div>

        <div className="fila-campos">
          {campo(FECHA)}
          <div className="campo">
            <label htmlFor="candidatura-estado">Estado (obligatorio)</label>
            <select
              id="candidatura-estado"
              name="estado"
              required
              defaultValue={valores.estado ?? "pendiente"}
              aria-invalid={Boolean(estado.errores?.estado)}
              aria-describedby={descripcionDe("estado")}
            >
              {ESTADOS_CANDIDATURA.map((e) => (
                <option key={e} value={e}>
                  {NOMBRES_ESTADO[e]}
                </option>
              ))}
            </select>
            {mensajes("estado")}
          </div>
        </div>

        <div className="fila-campos">
          {campo(ENLACE)}
          <div className="campo">
            <label htmlFor="candidatura-version_id">Versión del CV que usaste</label>
            <select
              id="candidatura-version_id"
              name="version_id"
              defaultValue={valores.version_id ?? ""}
              aria-invalid={Boolean(estado.errores?.version_id)}
              aria-describedby={descripcionDe("version_id", "Opcional. Podrás abrirla desde la candidatura")}
            >
              <option value="">Sin versión</option>
              {versiones.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.nombre}
                </option>
              ))}
            </select>
            {mensajes("version_id", "Opcional. Podrás abrirla desde la candidatura")}
          </div>
        </div>

        <div className="campo">
          <label htmlFor="candidatura-notas">Notas</label>
          <textarea
            id="candidatura-notas"
            name="notas"
            rows={3}
            maxLength={LIMITES_CANDIDATURA.notas}
            defaultValue={valores.notas ?? ""}
            aria-invalid={Boolean(estado.errores?.notas)}
            aria-describedby={descripcionDe("notas", "Persona de contacto, próximos pasos…")}
          />
          {mensajes("notas", "Persona de contacto, próximos pasos…")}
        </div>

        <div>
          <button type="submit" className="boton" disabled={enviando}>
            {enviando ? "Guardando…" : candidatura ? "Guardar cambios" : "Añadir candidatura"}
          </button>
        </div>
      </form>
    </>
  );
}

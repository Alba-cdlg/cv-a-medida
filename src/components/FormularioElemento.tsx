"use client";

import { useActionState } from "react";
import { actualizarElemento, crearElemento } from "@/app/informacion/actions";
import { NOMBRES_TIPO } from "@/lib/elementos";
import type { EstadoFormulario } from "@/lib/tipos";
import { LIMITES_ELEMENTO, TIPOS_ELEMENTO } from "@/lib/validation";

type Campo = {
  nombre: string;
  etiqueta: string;
  tipo?: "text" | "url" | "month";
  maximo?: number;
  obligatorio?: boolean;
  ayuda?: string;
};

const PRINCIPALES: Campo[] = [
  { nombre: "titulo", etiqueta: "Título", maximo: LIMITES_ELEMENTO.titulo, obligatorio: true, ayuda: "Puesto, titulación, curso, proyecto o aptitud" },
  { nombre: "entidad", etiqueta: "Entidad", maximo: LIMITES_ELEMENTO.entidad, ayuda: "Empresa, centro de estudios o plataforma" },
];

const FECHAS: Campo[] = [
  { nombre: "fecha_inicio", etiqueta: "Inicio (mes y año)", tipo: "month", ayuda: "Formato AAAA-MM, por ejemplo 2023-09" },
  { nombre: "fecha_fin", etiqueta: "Fin (mes y año)", tipo: "month", ayuda: "Déjalo vacío si sigue en curso (actualidad)" },
];

const EXTRA: Campo[] = [
  { nombre: "enlace", etiqueta: "Enlace", tipo: "url", maximo: LIMITES_ELEMENTO.enlace, ayuda: "Certificado, repositorio o web del proyecto" },
  { nombre: "etiquetas", etiqueta: "Etiquetas", ayuda: `Separadas por comas, por ejemplo: IA, Python. Máximo ${LIMITES_ELEMENTO.etiquetas}.` },
];

/** Elemento que se edita: su id y los valores con que se rellena el formulario. */
type ElementoEditable = { id: string; valores: Record<string, string> };

/**
 * Formulario de un elemento de la trayectoria. Sin `elemento`, sirve para añadir uno nuevo;
 * con `elemento`, para editarlo (mismos campos y misma validación).
 */
export function FormularioElemento({ elemento }: { elemento?: ElementoEditable }) {
  const [estado, enviar, enviando] = useActionState<EstadoFormulario, FormData>(
    elemento ? actualizarElemento : crearElemento,
    {},
  );
  const valores = estado.valores ?? elemento?.valores ?? {};

  function descripcionDe(nombre: string, ayuda?: string) {
    const error = estado.errores?.[nombre];
    return [ayuda ? `elemento-${nombre}-ayuda` : "", error ? `elemento-${nombre}-error` : ""]
      .filter(Boolean)
      .join(" ") || undefined;
  }

  function mensajes(nombre: string, ayuda?: string) {
    const error = estado.errores?.[nombre];
    return (
      <>
        {ayuda && (
          <p id={`elemento-${nombre}-ayuda`} className="ayuda-campo">
            {ayuda}
          </p>
        )}
        {error && (
          <p id={`elemento-${nombre}-error`} role="alert" className="error-campo">
            {error}
          </p>
        )}
      </>
    );
  }

  function campo({ nombre, etiqueta, tipo = "text", maximo, obligatorio, ayuda }: Campo) {
    return (
      <div className="campo" key={nombre}>
        <label htmlFor={`elemento-${nombre}`}>
          {etiqueta}
          {obligatorio ? " (obligatorio)" : ""}
        </label>
        <input
          id={`elemento-${nombre}`}
          name={nombre}
          type={tipo}
          autoComplete="off"
          maxLength={maximo}
          required={obligatorio}
          placeholder={tipo === "month" ? "AAAA-MM" : undefined}
          defaultValue={valores[nombre] ?? ""}
          aria-invalid={Boolean(estado.errores?.[nombre])}
          aria-describedby={descripcionDe(nombre, ayuda)}
        />
        {mensajes(nombre, ayuda)}
      </div>
    );
  }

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
        {elemento && <input type="hidden" name="id" value={elemento.id} />}
        {estado.error && (
          <p role="alert" className="aviso aviso-error">
            {estado.error}
          </p>
        )}

        <div className="fila-campos">
          <div className="campo">
            <label htmlFor="elemento-tipo">Tipo (obligatorio)</label>
            <select
              id="elemento-tipo"
              name="tipo"
              required
              defaultValue={valores.tipo ?? "experiencia"}
              aria-invalid={Boolean(estado.errores?.tipo)}
              aria-describedby={descripcionDe("tipo")}
            >
              {TIPOS_ELEMENTO.map((t) => (
                <option key={t} value={t}>
                  {NOMBRES_TIPO[t].singular}
                </option>
              ))}
            </select>
            {mensajes("tipo")}
          </div>
          {PRINCIPALES.map(campo)}
        </div>

        <div className="fila-campos">{FECHAS.map(campo)}</div>

        <div className="campo">
          <label htmlFor="elemento-descripcion">Descripción</label>
          <textarea
            id="elemento-descripcion"
            name="descripcion"
            rows={4}
            maxLength={LIMITES_ELEMENTO.descripcion}
            defaultValue={valores.descripcion ?? ""}
            aria-invalid={Boolean(estado.errores?.descripcion)}
            aria-describedby={descripcionDe("descripcion")}
          />
          {mensajes("descripcion")}
        </div>

        <div className="fila-campos">{EXTRA.map(campo)}</div>

        <div>
          <button type="submit" className="boton" disabled={enviando}>
            {enviando ? "Guardando…" : elemento ? "Guardar cambios" : "Añadir elemento"}
          </button>
        </div>
      </form>
    </>
  );
}

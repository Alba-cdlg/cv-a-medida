"use client";

import { type ReactNode, useActionState, useEffect, useRef, useState } from "react";
import { actualizarElemento, crearElemento } from "@/app/informacion/actions";
import { NOMBRES_TIPO } from "@/lib/elementos";
import type { EstadoFormulario } from "@/lib/tipos";
import { LIMITES_ELEMENTO, TIPOS_ELEMENTO, vistaPreviaEtiquetas } from "@/lib/validation";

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
];

const AYUDA_ETIQUETAS =
  `Separa cada etiqueta con una coma, por ejemplo: IA, Python, Web. ` +
  `La «y» no separa etiquetas: «Datos y Web» sería una sola. Máximo ${LIMITES_ELEMENTO.etiquetas}.`;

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

        <div className="fila-campos">
          {EXTRA.map(campo)}
          <CampoEtiquetas
            valorInicial={valores.etiquetas ?? ""}
            error={estado.errores?.etiquetas}
            describedBy={descripcionDe("etiquetas", AYUDA_ETIQUETAS)}
            mensajes={mensajes("etiquetas", AYUDA_ETIQUETAS)}
          />
        </div>

        <div>
          <button type="submit" className="boton" disabled={enviando}>
            {enviando ? "Guardando…" : elemento ? "Guardar cambios" : "Añadir elemento"}
          </button>
        </div>
      </form>
    </>
  );
}

/**
 * Campo de etiquetas con vista previa en vivo: cada etiqueta se ve como un chip, calculada
 * con la misma función que el servidor, y con avisos no bloqueantes. Los avisos usan textos
 * fijos dentro de una región `role="status"` para que solo se anuncien al aparecer o
 * desaparecer, no en cada pulsación; el contador queda fuera de la región.
 */
function CampoEtiquetas({
  valorInicial,
  error,
  describedBy,
  mensajes,
}: {
  valorInicial: string;
  error?: string;
  describedBy?: string;
  mensajes: ReactNode;
}) {
  const [valor, setValor] = useState(valorInicial);
  const campoRef = useRef<HTMLInputElement>(null);

  // React vacía el formulario tras cada envío con `form.reset()`, que no lanza `onChange`:
  // al recibir el evento `reset` se vuelve a leer el campo (cuando el navegador ya lo ha
  // restaurado) para que la vista previa coincida siempre con lo que hay escrito.
  useEffect(() => {
    const campo = campoRef.current;
    const formulario = campo?.form;
    if (!campo || !formulario) return;
    let temporizador: ReturnType<typeof setTimeout> | undefined;
    const alVaciar = () => {
      temporizador = setTimeout(() => setValor(campo.value), 0);
    };
    formulario.addEventListener("reset", alVaciar);
    return () => {
      formulario.removeEventListener("reset", alVaciar);
      clearTimeout(temporizador);
    };
  }, []);

  const vista = vistaPreviaEtiquetas(valor);
  const total = vista.etiquetas.length;
  const maximo = LIMITES_ELEMENTO.etiquetas;

  return (
    <div className="campo">
      <label htmlFor="elemento-etiquetas">Etiquetas</label>
      <input
        ref={campoRef}
        id="elemento-etiquetas"
        name="etiquetas"
        type="text"
        autoComplete="off"
        defaultValue={valorInicial}
        onChange={(e) => setValor(e.target.value)}
        aria-invalid={Boolean(error)}
        aria-describedby={[describedBy, "elemento-etiquetas-avisos"].filter(Boolean).join(" ")}
      />
      {mensajes}
      {total > 0 && (
        <>
          <p className={vista.superaMaximo ? "ayuda-campo error-campo" : "ayuda-campo"}>
            Así se guardarán ({total} de {maximo} como máximo):
          </p>
          <ul className="etiquetas vista-etiquetas" aria-label="Vista previa de etiquetas">
            {vista.etiquetas.map((e) => (
              <li
                key={e.texto.toLowerCase()}
                className={
                  e.conConjuncion || e.demasiadoLarga ? "etiqueta etiqueta-revisar" : "etiqueta"
                }
              >
                {e.texto}
                {e.conConjuncion && <span className="sr-only"> (revisa si son dos)</span>}
                {e.demasiadoLarga && <span className="sr-only"> (demasiado larga)</span>}
              </li>
            ))}
          </ul>
        </>
      )}
      <div id="elemento-etiquetas-avisos" role="status" className="avisos-etiquetas">
        {vista.hayConjuncion && (
          <p className="ayuda-campo">
            ¿Alguna etiqueta marcada son en realidad dos, como «Datos y Web»? Si es así,
            sepáralas con una coma: «Datos, Web».
          </p>
        )}
        {vista.superaMaximo && (
          <p className="error-campo">
            Hay más de {maximo} etiquetas: quita alguna antes de guardar.
          </p>
        )}
        {vista.hayLargas && (
          <p className="error-campo">
            Alguna etiqueta pasa de {LIMITES_ELEMENTO.etiqueta} caracteres: acórtala antes de
            guardar.
          </p>
        )}
      </div>
    </div>
  );
}

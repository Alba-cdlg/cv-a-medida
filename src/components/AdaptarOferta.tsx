"use client";

import { startTransition, useActionState, useRef, useState, type FormEvent } from "react";
import { proponerVersion } from "@/app/versiones/nueva-con-ia/actions";
import { FormularioVersion } from "@/components/FormularioVersion";
import type { EstadoPropuestaOferta } from "@/lib/tipos";
import { LIMITES_OFERTA } from "@/lib/validation";
import type { GrupoParaElegir } from "@/lib/versiones";

type Props = { grupos: GrupoParaElegir[]; etiquetas: string[] };
type Propuesta = NonNullable<EstadoPropuestaOferta["propuesta"]>;

/**
 * Pegar una oferta → la IA propone una versión → la persona la revisa en el formulario de
 * versión y la guarda (o no). La IA nunca guarda nada. Tras guardarla, «Adaptar a otra
 * oferta» la retira y vuelve al paso de pegar la oferta.
 */
export function AdaptarOferta({ grupos, etiquetas }: Props) {
  const [estado, enviar, pensando] = useActionState<EstadoPropuestaOferta, FormData>(
    proponerVersion,
    {},
  );
  const [oferta, setOferta] = useState("");
  // Número de la propuesta que la persona ya ha terminado (guardada y retirada).
  const [terminada, setTerminada] = useState<number | undefined>(undefined);
  const campoOferta = useRef<HTMLTextAreaElement>(null);

  // Retira la propuesta guardada, vacía la oferta y lleva el foco a pegar la siguiente.
  function adaptarOtra() {
    setTerminada(estado.n);
    setOferta("");
    campoOferta.current?.focus();
  }

  // Se envía a mano (dentro de una transición) para que React no vacíe el texto pegado.
  function alEnviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const datos = new FormData(evento.currentTarget);
    startTransition(() => enviar(datos));
  }

  const errorOferta = estado.errores?.oferta;
  // Una propuesta retirada no se vuelve a mostrar (ni su aviso) hasta pedir otra.
  const retirada = estado.n !== undefined && estado.n === terminada;
  const propuesta = retirada ? undefined : estado.propuesta;

  return (
    <>
      <form action={enviar} onSubmit={alEnviar} className="tarjeta formulario" noValidate>
        {!pensando && estado.error && (
          <p role="alert" className="aviso aviso-error">
            {estado.error}
          </p>
        )}
        <div className="campo">
          <label htmlFor="oferta-texto">Texto de la oferta (obligatorio)</label>
          <textarea
            ref={campoOferta}
            id="oferta-texto"
            name="oferta"
            rows={10}
            required
            minLength={LIMITES_OFERTA.minimo}
            maxLength={LIMITES_OFERTA.maximo}
            value={oferta}
            onChange={(e) => setOferta(e.target.value)}
            aria-invalid={Boolean(errorOferta)}
            aria-describedby={["oferta-texto-ayuda", errorOferta ? "oferta-texto-error" : ""]
              .filter(Boolean)
              .join(" ")}
          />
          <p id="oferta-texto-ayuda" className="ayuda-campo">
            Copia y pega la descripción del puesto (máximo {LIMITES_OFERTA.maximo} caracteres). No
            se guarda: solo se usa para preparar la propuesta.
          </p>
          {errorOferta && (
            <p id="oferta-texto-error" role="alert" className="error-campo">
              {errorOferta}
            </p>
          )}
        </div>
        <div>
          <button type="submit" className="boton" disabled={pensando}>
            {pensando ? "La IA está preparando la propuesta…" : "Pedir propuesta a la IA"}
          </button>
        </div>
      </form>

      {/* Región de estado siempre montada: anuncia la espera y cuándo llega la propuesta. */}
      <div role="status" className="region-estado">
        {pensando ? (
          <p className="aviso">La IA está leyendo la oferta y tu información. Puede tardar unos segundos.</p>
        ) : (
          !retirada && estado.mensaje && <p className="aviso aviso-ok">{estado.mensaje}</p>
        )}
      </div>

      {propuesta && (
        <section aria-labelledby="propuesta-titulo">
          <h2 id="propuesta-titulo">Propuesta de la IA</h2>
          <FormularioVersion
            key={estado.n}
            grupos={grupos}
            etiquetas={etiquetas}
            alTerminar={adaptarOtra}
            introduccion={<IntroPropuesta propuesta={propuesta} />}
            propuesta={{
              nombre: propuesta.nombre,
              resumen: propuesta.resumen,
              elementos: propuesta.elementos,
              motivos: propuesta.motivos,
            }}
          />
        </section>
      )}
    </>
  );
}

/** Ayuda y palabras clave que acompañan a la propuesta mientras no se ha guardado. */
function IntroPropuesta({ propuesta }: { propuesta: Propuesta }) {
  return (
    <>
      <p className="ayuda-campo">
        Revisa la propuesta: puedes cambiar el nombre, el resumen, los elementos y su orden. No se
        guarda nada hasta que pulses «Guardar versión».
      </p>

      <div className="tarjeta">
        <h3>Palabras clave de la oferta que no aparecen en tu información</h3>
        {propuesta.palabrasQueFaltan.length === 0 ? (
          <p className="vacio">
            La IA no ha encontrado palabras clave de la oferta que falten en tu información.
          </p>
        ) : (
          <>
            <p className="ayuda-campo">
              Solo es información para que decidas: no se añaden a tu CV. Si de verdad tienes esa
              experiencia o formación, añádela en «Mi información».
            </p>
            <ul className="etiquetas">
              {propuesta.palabrasQueFaltan.map((palabra) => (
                <li key={palabra} className="etiqueta">
                  {palabra}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      {propuesta.elementos.length === 0 && (
        <p className="vacio">
          La IA no ha elegido ningún elemento de tu trayectoria para esta oferta. Marca tú los que
          quieras incluir.
        </p>
      )}
    </>
  );
}

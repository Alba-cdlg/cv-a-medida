"use client";

import Link from "next/link";
import { startTransition, useActionState, useState, type FormEvent } from "react";
import { guardarImportacion, proponerImportacion } from "@/app/informacion/importar/actions";
import {
  NOTA_PARECIDO,
  nombreCampoPerfil,
  type RevisionImportacion,
} from "@/lib/importar";
import type { EstadoFormulario, EstadoImportacion } from "@/lib/tipos";
import { LIMITES_TEXTO_CV } from "@/lib/validation";

/**
 * Pegar un CV → la IA propone perfil y elementos → la persona marca qué guarda y pulsa
 * «Guardar seleccionados». La IA nunca guarda nada.
 */
export function ImportarCv() {
  const [estado, enviar, pensando] = useActionState<EstadoImportacion, FormData>(
    proponerImportacion,
    {},
  );
  const [texto, setTexto] = useState("");

  // Se envía a mano (dentro de una transición) para que React no vacíe el texto pegado.
  function alEnviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const datos = new FormData(evento.currentTarget);
    startTransition(() => enviar(datos));
  }

  const errorTexto = estado.errores?.texto;

  return (
    <>
      <form action={enviar} onSubmit={alEnviar} className="tarjeta formulario" noValidate>
        {!pensando && estado.error && (
          <p role="alert" className="aviso aviso-error">
            {estado.error}
          </p>
        )}
        <p className="aviso aviso-atencion" id="importar-aviso">
          No incluyas tu dirección postal. Antes de enviar el texto a la IA quitamos los
          teléfonos y los correos, y la IA no propone datos de contacto: añádelos tú en tu
          perfil.
        </p>
        <div className="campo">
          <label htmlFor="importar-texto">Texto de tu CV (obligatorio)</label>
          <textarea
            id="importar-texto"
            name="texto"
            rows={12}
            required
            minLength={LIMITES_TEXTO_CV.minimo}
            maxLength={LIMITES_TEXTO_CV.maximo}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            aria-invalid={Boolean(errorTexto)}
            aria-describedby={["importar-aviso", "importar-texto-ayuda", errorTexto ? "importar-texto-error" : ""]
              .filter(Boolean)
              .join(" ")}
          />
          <p id="importar-texto-ayuda" className="ayuda-campo">
            Copia y pega el texto de tu CV (máximo {LIMITES_TEXTO_CV.maximo} caracteres). No se
            guarda: solo se usa para preparar la propuesta. Las fechas en las que solo aparece el
            año se quedan vacías; podrás completarlas después al editar cada elemento.
          </p>
          {errorTexto && (
            <p id="importar-texto-error" role="alert" className="error-campo">
              {errorTexto}
            </p>
          )}
        </div>
        <div>
          <button type="submit" className="boton" disabled={pensando}>
            {pensando ? "La IA está leyendo tu CV…" : "Pedir propuesta a la IA"}
          </button>
        </div>
      </form>

      {/* Región de estado siempre montada: anuncia la espera y cuándo llega la propuesta. */}
      <div role="status" className="region-estado">
        {pensando ? (
          <p className="aviso">La IA está leyendo tu CV. Puede tardar unos segundos.</p>
        ) : (
          estado.mensaje && <p className="aviso aviso-ok">{estado.mensaje}</p>
        )}
      </div>

      {estado.revision && <Revision key={estado.n} revision={estado.revision} />}
    </>
  );
}

/**
 * Revisión de una propuesta: casillas para el perfil y para cada elemento. Al guardarla se
 * oculta (no se puede guardar dos veces con un clic); una propuesta nueva la vuelve a montar.
 */
function Revision({ revision }: { revision: RevisionImportacion }) {
  const [estado, guardar, guardando] = useActionState<EstadoFormulario, FormData>(
    guardarImportacion,
    {},
  );

  // Se envía a mano para que React no devuelva las casillas a su estado inicial si hay error.
  function alEnviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const datos = new FormData(evento.currentTarget);
    startTransition(() => guardar(datos));
  }

  const vacia = revision.perfil.length === 0 && revision.grupos.length === 0;

  return (
    <section aria-labelledby="propuesta-titulo">
      <h2 id="propuesta-titulo">Propuesta de la IA</h2>
      {/* Región de estado siempre montada y fuera del formulario. */}
      <div role="status" className="region-estado">
        {!guardando && estado.ok && estado.mensaje && (
          <p className="aviso aviso-ok">
            {estado.mensaje} <Link href="/informacion">Ver mi información</Link>
          </p>
        )}
      </div>

      {estado.ok ? (
        estado.error && (
          <p role="alert" className="aviso aviso-error">
            {estado.error}
          </p>
        )
      ) : vacia ? (
        <p className="vacio">
          La IA no ha encontrado en el texto ni datos del perfil ni elementos de tu trayectoria.
          Comprueba que has pegado el CV completo y vuelve a pedir la propuesta.
        </p>
      ) : (
        <form action={guardar} onSubmit={alEnviar} className="tarjeta formulario" noValidate>
          <p className="ayuda-campo">
            Marca lo que quieras guardar. Lo que ya tienes guardado sale desmarcado. No se guarda
            nada hasta que pulses «Guardar seleccionados»; después podrás editar cada elemento en
            «Mi información».
          </p>
          {!guardando && estado.error && (
            <p role="alert" className="aviso aviso-error">
              {estado.error}
            </p>
          )}

          {revision.perfil.length > 0 && (
            <fieldset className="grupo-campos">
              <legend>Perfil</legend>
              <p className="ayuda-campo">
                Los datos que ya tienes en tu perfil salen desmarcados: márcalos solo si quieres
                sustituirlos.
              </p>
              <ul className="lista-eleccion">
                {revision.perfil.map((c) => {
                  const id = `importar-perfil-${c.campo}`;
                  return (
                    <li key={c.campo} className="eleccion">
                      <input
                        id={id}
                        type="checkbox"
                        name={nombreCampoPerfil(c.campo)}
                        value={c.propuesto}
                        defaultChecked={c.marcado}
                      />
                      <label htmlFor={id}>
                        <span className="elemento-titulo">{c.nombre}</span>
                        <span className="valor-propuesto">{c.propuesto}</span>
                        <span className="elemento-meta">
                          {c.actual === null ? "Ahora está vacío." : `Ahora tienes: ${c.actual}`}
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </fieldset>
          )}

          {revision.grupos.length > 0 && (
            <fieldset className="grupo-campos">
              <legend>Elementos de tu trayectoria</legend>
              {revision.grupos.map((grupo) => (
                <div key={grupo.tipo} className="grupo-eleccion">
                  <h3 id={`importar-grupo-${grupo.tipo}`}>{grupo.nombre}</h3>
                  <ul className="lista-eleccion" aria-labelledby={`importar-grupo-${grupo.tipo}`}>
                    {grupo.elementos.map((e, i) => {
                      const id = `importar-${grupo.tipo}-${i}`;
                      return (
                        <li key={id} className="eleccion">
                          <input
                            id={id}
                            type="checkbox"
                            name="elemento"
                            value={e.valor}
                            defaultChecked={e.marcado}
                            aria-describedby={e.parecido ? `${id}-nota` : undefined}
                          />
                          <div className="eleccion-texto">
                            <label htmlFor={id}>
                              <span className="elemento-titulo">{e.titulo}</span>
                              {e.meta && <span className="elemento-meta">{e.meta}</span>}
                              {e.descripcion && (
                                <span className="elemento-descripcion">{e.descripcion}</span>
                              )}
                              <span className="eleccion-etiquetas">
                                {e.etiquetas.length > 0
                                  ? `Etiquetas: ${e.etiquetas.join(", ")}`
                                  : "Sin etiquetas sugeridas"}
                              </span>
                            </label>
                            {e.parecido && (
                              <p id={`${id}-nota`} className="nota-parecido">
                                {NOTA_PARECIDO}
                              </p>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </fieldset>
          )}

          <div>
            <button type="submit" className="boton" disabled={guardando}>
              {guardando ? "Guardando…" : "Guardar seleccionados"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

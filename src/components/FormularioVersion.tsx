"use client";

import Link from "next/link";
import {
  startTransition,
  useActionState,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { crearVersion } from "@/app/versiones/actions";
import type { EstadoFormulario } from "@/lib/tipos";
import { LIMITES_VERSION, PLANTILLAS, esPlantilla, type Plantilla } from "@/lib/validation";
import {
  NOMBRES_PLANTILLA,
  alternarElemento,
  calcularSeleccion,
  claveEditorVersion,
  contarElementos,
  motivoDeElemento,
  moverDentroDelTipo,
  ordenarSegun,
  valoresInicialesVersion,
  type AjustesSeleccion,
  type GrupoParaElegir,
  type PropuestaFormulario,
} from "@/lib/versiones";

type Props = {
  grupos: GrupoParaElegir[];
  etiquetas: string[];
  /** Si llega, el formulario empieza con estos valores y deja ordenar los elementos. */
  propuesta?: PropuestaFormulario;
  /** Con `propuesta`: contenido que acompaña al editor y se oculta al guardar. */
  introduccion?: ReactNode;
  /** Con `propuesta`: botón «Adaptar a otra oferta» que aparece tras guardar. */
  alTerminar?: () => void;
};

/**
 * Formulario para crear una versión. Al elegir etiquetas se marcan los elementos que las
 * tienen; después se puede marcar o desmarcar cualquier elemento a mano. Con `propuesta`,
 * empieza relleno con ella y se puede cambiar todo (también el orden) antes de guardar; al
 * guardarla, el editor desaparece para que no se pueda guardar dos veces la misma propuesta.
 */
export function FormularioVersion({ introduccion, alTerminar, ...props }: Props) {
  const [estado, enviar, enviando] = useActionState<EstadoFormulario, FormData>(crearVersion, {});
  // La clave del editor solo cambia cuando se crea una versión. Se recalcula al llegar un
  // estado nuevo (patrón de React para ajustar el estado a partir de otro valor), así un
  // fallo posterior a un envío correcto no vuelve a montar el editor ni borra lo escrito.
  const [clave, setClave] = useState("nueva");
  const [estadoVisto, setEstadoVisto] = useState(estado);
  if (estado !== estadoVisto) {
    setEstadoVisto(estado);
    setClave(claveEditorVersion(clave, estado));
  }

  return (
    <>
      {/* Región de estado siempre montada y fuera del formulario. Se vacía mientras se
          envía para que un mismo mensaje repetido se anuncie otra vez. */}
      <div role="status" className="region-estado">
        {!enviando && estado.mensaje && (
          <p className="aviso aviso-ok">
            {estado.mensaje}
            {estado.valores?.id && (
              <>
                {" "}
                <Link href={`/versiones/${estado.valores.id}`}>Ver el CV</Link>
              </>
            )}
          </p>
        )}
      </div>
      {props.propuesta && estado.ok ? (
        // Propuesta ya guardada: no se vuelve a mostrar el editor relleno con ella.
        <div className="tarjeta">
          <h3>Propuesta guardada</h3>
          <p>
            Esta propuesta ya está guardada como una versión de tu CV. Ábrela con «Ver el CV»,
            adapta el CV a otra oferta o vuelve a tus versiones.
          </p>
          <div className="acciones">
            {alTerminar && (
              <button type="button" className="boton" onClick={alTerminar}>
                Adaptar a otra oferta
              </button>
            )}
            <Link href="/versiones" className="boton boton-secundario">
              Ir a mis versiones
            </Link>
          </div>
        </div>
      ) : (
        <>
          {introduccion}
          {/* Tras crear una versión, el id nuevo vuelve a montar el formulario vacío. */}
          <Editor
            key={clave}
            {...props}
            estado={estado.ok ? {} : estado}
            enviar={enviar}
            enviando={enviando}
          />
        </>
      )}
    </>
  );
}

function Editor({
  grupos,
  etiquetas,
  propuesta,
  estado,
  enviar,
  enviando,
}: Props & { estado: EstadoFormulario; enviar: (datos: FormData) => void; enviando: boolean }) {
  // Con propuesta, nombre, titular, resumen y elementos empiezan con ella (todo editable).
  const [iniciales] = useState(() => valoresInicialesVersion(propuesta));
  const [nombre, setNombre] = useState(iniciales.nombre);
  const [plantilla, setPlantilla] = useState<Plantilla>("clasica");
  const [titular, setTitular] = useState(iniciales.titular);
  const [resumen, setResumen] = useState(iniciales.resumen);
  const [elegidas, setElegidas] = useState<string[]>([]);
  // La propuesta entra como elementos marcados a mano: se pueden desmarcar como cualquiera.
  const [ajustes, setAjustes] = useState<AjustesSeleccion>(iniciales.ajustes);
  const [orden, setOrden] = useState<string[]>(iniciales.orden);

  const todos = grupos.flatMap((g) => g.elementos);
  const seleccion = calcularSeleccion(todos, elegidas, ajustes);
  const incluidos = new Set(seleccion);
  // Orden de los incluidos: el propuesto y, al final, los que se marquen después.
  const ordenados = ordenarSegun(seleccion, orden);
  const tipoDe = new Map(grupos.flatMap((g) => g.elementos.map((e) => [e.id, g.tipo] as const)));
  const porId = new Map(todos.map((e) => [e.id, e]));

  function mover(id: string, direccion: -1 | 1) {
    setOrden(moverDentroDelTipo(ordenados, tipoDe, id, direccion));
  }

  function alternarEtiqueta(etiqueta: string, marcada: boolean) {
    setElegidas((previas) =>
      marcada ? [...previas, etiqueta] : previas.filter((e) => e !== etiqueta),
    );
  }

  // Se envía a mano (dentro de una transición) para que React no vacíe el formulario si
  // hay errores. Sin JavaScript, el formulario se envía igualmente con `action`.
  function alEnviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const datos = new FormData(evento.currentTarget);
    startTransition(() => enviar(datos));
  }

  const errores = estado.errores ?? {};
  const describe = (campo: string, ayuda = false) =>
    [ayuda ? `version-${campo}-ayuda` : "", errores[campo] ? `version-${campo}-error` : ""]
      .filter(Boolean)
      .join(" ") || undefined;
  const error = (campo: string) =>
    errores[campo] && (
      <p id={`version-${campo}-error`} role="alert" className="error-campo">
        {errores[campo]}
      </p>
    );

  return (
    <form action={enviar} onSubmit={alEnviar} className="tarjeta formulario" noValidate>
      {estado.error && (
        <p role="alert" className="aviso aviso-error">
          {estado.error}
        </p>
      )}

      <div className="fila-campos">
        <div className="campo">
          <label htmlFor="version-nombre">Nombre de la versión (obligatorio)</label>
          <input
            id="version-nombre"
            name="nombre"
            type="text"
            autoComplete="off"
            required
            maxLength={LIMITES_VERSION.nombre}
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            aria-invalid={Boolean(errores.nombre)}
            aria-describedby={describe("nombre", true)}
          />
          <p id="version-nombre-ayuda" className="ayuda-campo">
            Por ejemplo: Frontend junior
          </p>
          {error("nombre")}
        </div>
        <div className="campo">
          <label htmlFor="version-plantilla">Plantilla (obligatorio)</label>
          <select
            id="version-plantilla"
            name="plantilla"
            required
            value={plantilla}
            onChange={(e) => {
              if (esPlantilla(e.target.value)) setPlantilla(e.target.value);
            }}
            aria-invalid={Boolean(errores.plantilla)}
            aria-describedby={describe("plantilla")}
          >
            {PLANTILLAS.map((p) => (
              <option key={p} value={p}>
                {NOMBRES_PLANTILLA[p]}
              </option>
            ))}
          </select>
          {error("plantilla")}
        </div>
      </div>

      <div className="campo">
        <label htmlFor="version-titular">Titular para esta versión</label>
        <input
          id="version-titular"
          name="titular"
          type="text"
          autoComplete="off"
          maxLength={LIMITES_VERSION.titular}
          value={titular}
          onChange={(e) => setTitular(e.target.value)}
          aria-invalid={Boolean(errores.titular)}
          aria-describedby={describe("titular", true)}
        />
        <p id="version-titular-ayuda" className="ayuda-campo">
          Opcional. Si lo dejas vacío se usa el de tu perfil.
        </p>
        {error("titular")}
      </div>

      <div className="campo">
        <label htmlFor="version-resumen">Resumen para esta versión</label>
        <textarea
          id="version-resumen"
          name="resumen"
          rows={4}
          maxLength={LIMITES_VERSION.resumen}
          value={resumen}
          onChange={(e) => setResumen(e.target.value)}
          aria-invalid={Boolean(errores.resumen)}
          aria-describedby={describe("resumen", true)}
        />
        <p id="version-resumen-ayuda" className="ayuda-campo">
          Opcional. Si lo dejas vacío, se usará el resumen de tu perfil.
        </p>
        {error("resumen")}
      </div>

      <fieldset className="grupo-campos" aria-describedby={describe("etiquetas", true)}>
        <legend>Etiquetas</legend>
        <p id="version-etiquetas-ayuda" className="ayuda-campo">
          Al elegir una etiqueta se marcan los elementos que la tienen.
        </p>
        {etiquetas.length === 0 ? (
          <p className="vacio">
            Tus elementos aún no tienen etiquetas. Puedes marcar los elementos a mano o
            ponerles etiquetas en «Mi información».
          </p>
        ) : (
          <ul className="opciones-etiquetas">
            {etiquetas.map((etiqueta, i) => (
              <li key={etiqueta}>
                <input
                  id={`version-etiqueta-${i}`}
                  type="checkbox"
                  name="etiquetas"
                  value={etiqueta}
                  checked={elegidas.includes(etiqueta)}
                  onChange={(e) => alternarEtiqueta(etiqueta, e.target.checked)}
                />
                <label htmlFor={`version-etiqueta-${i}`}>{etiqueta}</label>
              </li>
            ))}
          </ul>
        )}
        {error("etiquetas")}
      </fieldset>

      <fieldset className="grupo-campos" aria-describedby={describe("elementos", true)}>
        <legend>Elementos incluidos</legend>
        <p id="version-elementos-ayuda" className="ayuda-campo" aria-live="polite">
          {contarElementos(incluidos.size)} de {todos.length} marcados. Marca o desmarca los
          que quieras.
        </p>
        {error("elementos")}
        {grupos.map((grupo) => (
          <div key={grupo.tipo} className="grupo-eleccion">
            <h3 id={`version-grupo-${grupo.tipo}`}>{grupo.nombre}</h3>
            <ul className="lista-eleccion" aria-labelledby={`version-grupo-${grupo.tipo}`}>
              {grupo.elementos.map((e) => {
                const motivo = motivoDeElemento(propuesta?.motivos, e.id);
                const idMotivo = `version-elemento-${e.id}-motivo`;
                return (
                  <li key={e.id} className="eleccion">
                    <input
                      id={`version-elemento-${e.id}`}
                      type="checkbox"
                      name="elementos"
                      value={e.id}
                      checked={incluidos.has(e.id)}
                      onChange={(ev) => {
                        const marcado = ev.target.checked;
                        setAjustes((previos) => alternarElemento(previos, e.id, marcado));
                      }}
                      aria-describedby={motivo ? idMotivo : undefined}
                    />
                    <div className="eleccion-texto">
                      <label htmlFor={`version-elemento-${e.id}`}>
                        <span className="elemento-titulo">{e.titulo}</span>
                        {e.meta && <span className="elemento-meta">{e.meta}</span>}
                        {e.etiquetas.length > 0 && (
                          <span className="eleccion-etiquetas">
                            Etiquetas: {e.etiquetas.join(", ")}
                          </span>
                        )}
                      </label>
                      {motivo && (
                        <p id={idMotivo} className="eleccion-motivo">
                          Por qué lo propone la IA: {motivo}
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

      {propuesta && (
        <fieldset className="grupo-campos" aria-describedby="version-orden-ayuda">
          <legend>Orden en el CV</legend>
          <p id="version-orden-ayuda" className="ayuda-campo">
            En el CV cada tipo va en su sección. Dentro de cada una, los elementos salen en este
            orden; usa «Subir» y «Bajar» para cambiarlo.
          </p>
          {ordenados.length === 0 ? (
            <p className="vacio">Marca arriba los elementos que quieras incluir.</p>
          ) : (
            grupos.map((grupo) => {
              const delGrupo = ordenados.filter((id) => tipoDe.get(id) === grupo.tipo);
              if (delGrupo.length === 0) return null;
              return (
                <div key={grupo.tipo} className="grupo-eleccion">
                  <h3 id={`version-orden-${grupo.tipo}`}>{grupo.nombre}</h3>
                  <ol className="lista-orden" aria-labelledby={`version-orden-${grupo.tipo}`}>
                    {delGrupo.map((id, i) => {
                      const titulo = porId.get(id)?.titulo ?? "";
                      const motivo = motivoDeElemento(propuesta.motivos, id);
                      return (
                        <li key={id} className="orden-elemento">
                          <span className="orden-texto">
                            <span>{titulo}</span>
                            {motivo && (
                              <span className="eleccion-motivo">
                                Por qué lo propone la IA: {motivo}
                              </span>
                            )}
                          </span>
                          <span className="orden-botones">
                            <button
                              type="button"
                              className="boton boton-secundario boton-pequeno"
                              onClick={() => mover(id, -1)}
                              disabled={i === 0}
                              aria-label={`Subir «${titulo}»`}
                            >
                              Subir
                            </button>
                            <button
                              type="button"
                              className="boton boton-secundario boton-pequeno"
                              onClick={() => mover(id, 1)}
                              disabled={i === delGrupo.length - 1}
                              aria-label={`Bajar «${titulo}»`}
                            >
                              Bajar
                            </button>
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              );
            })
          )}
          {ordenados.map((id) => (
            <input key={id} type="hidden" name="orden" value={id} />
          ))}
        </fieldset>
      )}

      <div>
        <button type="submit" className="boton" disabled={enviando}>
          {enviando ? "Guardando…" : propuesta ? "Guardar versión" : "Crear versión"}
        </button>
      </div>
    </form>
  );
}

"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";
import { crearVersion } from "@/app/versiones/actions";
import type { EstadoFormulario } from "@/lib/tipos";
import { LIMITES_VERSION, PLANTILLAS, esPlantilla, type Plantilla } from "@/lib/validation";
import {
  NOMBRES_PLANTILLA,
  SIN_AJUSTES,
  alternarElemento,
  calcularSeleccion,
  claveEditorVersion,
  contarElementos,
  type AjustesSeleccion,
} from "@/lib/versiones";

/** Elemento de la trayectoria tal como se muestra para elegirlo. */
export type ElementoParaElegir = {
  id: string;
  titulo: string;
  meta: string;
  etiquetas: string[];
};

/** Elementos de un mismo tipo, ya ordenados como en el CV. */
export type GrupoParaElegir = { tipo: string; nombre: string; elementos: ElementoParaElegir[] };

type Props = { grupos: GrupoParaElegir[]; etiquetas: string[] };

/**
 * Formulario para crear una versión. Al elegir etiquetas se marcan los elementos que las
 * tienen; después se puede marcar o desmarcar cualquier elemento a mano.
 */
export function FormularioVersion(props: Props) {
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
        {!enviando && estado.mensaje && <p className="aviso aviso-ok">{estado.mensaje}</p>}
      </div>
      {/* Tras crear una versión, el id nuevo vuelve a montar el formulario vacío. */}
      <Editor
        key={clave}
        {...props}
        estado={estado.ok ? {} : estado}
        enviar={enviar}
        enviando={enviando}
      />
    </>
  );
}

function Editor({
  grupos,
  etiquetas,
  estado,
  enviar,
  enviando,
}: Props & { estado: EstadoFormulario; enviar: (datos: FormData) => void; enviando: boolean }) {
  const [nombre, setNombre] = useState("");
  const [plantilla, setPlantilla] = useState<Plantilla>("clasica");
  const [resumen, setResumen] = useState("");
  const [elegidas, setElegidas] = useState<string[]>([]);
  const [ajustes, setAjustes] = useState<AjustesSeleccion>(SIN_AJUSTES);

  const todos = grupos.flatMap((g) => g.elementos);
  const incluidos = new Set(calcularSeleccion(todos, elegidas, ajustes));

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
              {grupo.elementos.map((e) => (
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
                  />
                  <label htmlFor={`version-elemento-${e.id}`}>
                    <span className="elemento-titulo">{e.titulo}</span>
                    {e.meta && <span className="elemento-meta">{e.meta}</span>}
                    {e.etiquetas.length > 0 && (
                      <span className="eleccion-etiquetas">
                        Etiquetas: {e.etiquetas.join(", ")}
                      </span>
                    )}
                  </label>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </fieldset>

      <div>
        <button type="submit" className="boton" disabled={enviando}>
          {enviando ? "Guardando…" : "Crear versión"}
        </button>
      </div>
    </form>
  );
}

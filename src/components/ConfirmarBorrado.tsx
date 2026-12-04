"use client";

import Link from "next/link";
import { useActionState } from "react";
import type { EstadoFormulario } from "@/lib/tipos";

type AccionBorrar = (previo: EstadoFormulario, formData: FormData) => Promise<EstadoFormulario>;

/**
 * Confirmación de borrado (de un elemento, de una versión...): hay que pulsar "Sí, borrar"
 * en esta página. `accion` es la Server Action que borra la fila con el `id` recibido y
 * `volver` la ruta del botón para salir sin borrar.
 */
export function ConfirmarBorrado({
  id,
  pregunta,
  accion,
  volver,
}: {
  id: string;
  pregunta: string;
  accion: AccionBorrar;
  volver: string;
}) {
  const [estado, enviar, enviando] = useActionState<EstadoFormulario, FormData>(accion, {});

  return (
    <form action={enviar} className="tarjeta formulario no-imprimir">
      <input type="hidden" name="id" value={id} />
      {estado.error && (
        <p role="alert" className="aviso aviso-error">
          {estado.error}
        </p>
      )}
      <p className="confirmacion">{pregunta} No se puede deshacer.</p>
      <div className="botones">
        <button type="submit" className="boton boton-peligro" disabled={enviando}>
          {enviando ? "Borrando…" : "Sí, borrar"}
        </button>
        <Link href={volver} className="boton boton-secundario">
          No, volver sin borrar
        </Link>
      </div>
    </form>
  );
}

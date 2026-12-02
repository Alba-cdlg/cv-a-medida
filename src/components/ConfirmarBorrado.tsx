"use client";

import Link from "next/link";
import { useActionState } from "react";
import { borrarElemento } from "@/app/informacion/actions";
import type { EstadoFormulario } from "@/lib/tipos";

/** Confirmación de borrado de un elemento: hay que pulsar "Sí, borrar" en esta página. */
export function ConfirmarBorrado({ id, titulo }: { id: string; titulo: string }) {
  const [estado, enviar, enviando] = useActionState<EstadoFormulario, FormData>(borrarElemento, {});

  return (
    <form action={enviar} className="tarjeta formulario">
      <input type="hidden" name="id" value={id} />
      {estado.error && (
        <p role="alert" className="aviso aviso-error">
          {estado.error}
        </p>
      )}
      <p className="confirmacion">
        ¿Seguro que quieres borrar «{titulo}» de tu trayectoria? No se puede deshacer.
      </p>
      <div className="botones">
        <button type="submit" className="boton boton-peligro" disabled={enviando}>
          {enviando ? "Borrando…" : "Sí, borrar"}
        </button>
        <Link href="/informacion" className="boton boton-secundario">
          No, volver sin borrar
        </Link>
      </div>
    </form>
  );
}

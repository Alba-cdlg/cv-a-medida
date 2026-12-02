"use client";

/** Botón que abre el diálogo de imprimir del navegador (desde ahí, «Guardar como PDF»). */
export function BotonImprimir() {
  return (
    <button type="button" className="boton" onClick={() => window.print()}>
      Descargar PDF
    </button>
  );
}

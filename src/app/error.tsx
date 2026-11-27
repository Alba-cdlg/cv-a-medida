"use client";

export default function ErrorGeneral({ reset }: { error: Error; reset: () => void }) {
  return (
    <section className="portada">
      <h1>Algo no ha ido bien</h1>
      <p className="entradilla">Ha habido un problema al cargar esta página.</p>
      <button type="button" className="boton" onClick={() => reset()}>
        Volver a intentarlo
      </button>
    </section>
  );
}

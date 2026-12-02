import Link from "next/link";
import { agruparElementos, formatearPeriodo } from "@/lib/elementos";
import type { Elemento } from "@/lib/tipos";

export type ElementoListado = Omit<Elemento, "user_id" | "actualizado_en">;

/**
 * Listado de la trayectoria agrupado por tipo (componente de servidor). `filtro` es la
 * etiqueta por la que ya se ha filtrado la lista, solo para explicar el estado vacío.
 */
export function ListaElementos({
  elementos,
  filtro = null,
}: {
  elementos: ElementoListado[];
  filtro?: string | null;
}) {
  if (elementos.length === 0 && filtro !== null) {
    return (
      <p className="vacio">
        Ningún elemento de tu trayectoria tiene la etiqueta «{filtro}». Elige otra etiqueta o{" "}
        <Link href="/informacion">quita el filtro</Link> para verlo todo.
      </p>
    );
  }

  if (elementos.length === 0) {
    return (
      <p className="vacio">
        Todavía no has añadido nada a tu trayectoria. Usa el formulario de arriba para añadir tu
        primera experiencia, formación, curso, proyecto o aptitud; ponle etiquetas (por ejemplo
        «IA» o «Python») para elegirla después en tus versiones del CV.
      </p>
    );
  }

  return (
    <div className="grupos-elementos">
      {agruparElementos(elementos).map((grupo) => (
        <section key={grupo.tipo} aria-labelledby={`grupo-${grupo.tipo}`}>
          <h3 id={`grupo-${grupo.tipo}`}>
            {grupo.nombre} <span className="contador">({grupo.elementos.length})</span>
          </h3>
          <ul className="lista-elementos">
            {grupo.elementos.map((e) => {
              const periodo = formatearPeriodo(e.fecha_inicio, e.fecha_fin);
              return (
                <li key={e.id} className="tarjeta elemento">
                  <p className="elemento-titulo">{e.titulo}</p>
                  {(e.entidad || periodo) && (
                    <p className="elemento-meta">
                      {[e.entidad, periodo].filter(Boolean).join(" · ")}
                    </p>
                  )}
                  {e.descripcion && <p className="elemento-descripcion">{e.descripcion}</p>}
                  {e.enlace && (
                    <p className="elemento-enlace">
                      <a href={e.enlace} rel="noopener noreferrer" target="_blank">
                        {e.enlace}
                      </a>
                    </p>
                  )}
                  {e.etiquetas.length > 0 && (
                    <ul className="etiquetas" aria-label="Etiquetas">
                      {e.etiquetas.map((etiqueta) => (
                        <li key={etiqueta} className="etiqueta">
                          {etiqueta}
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className="elemento-acciones">
                    <Link href={`/informacion/elementos/${e.id}`} aria-label={`Editar «${e.titulo}»`}>
                      Editar
                    </Link>
                    <Link
                      href={`/informacion/elementos/${e.id}/borrar`}
                      className="peligro"
                      aria-label={`Borrar «${e.titulo}»`}
                    >
                      Borrar
                    </Link>
                  </p>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

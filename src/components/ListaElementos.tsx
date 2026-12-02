import { agruparElementos, formatearPeriodo } from "@/lib/elementos";
import type { Elemento } from "@/lib/tipos";

export type ElementoListado = Omit<Elemento, "user_id" | "actualizado_en">;

/** Listado de la trayectoria agrupado por tipo (componente de servidor). */
export function ListaElementos({ elementos }: { elementos: ElementoListado[] }) {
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
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

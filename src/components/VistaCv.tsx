import {
  contactoDelCv,
  elegirResumen,
  elegirTitular,
  seccionesDelCv,
  textoEnlace,
  type ElementoCv,
  type PerfilCv,
  type SeccionCv,
  type VersionCv,
} from "@/lib/cv";
import { formatearPeriodo } from "@/lib/elementos";
import type { Plantilla } from "@/lib/validation";

type Props = { version: VersionCv; perfil: PerfilCv | null; elementos: ElementoCv[] };

/**
 * CV de una versión con su plantilla (clásica, moderna o ATS). Es lo único que sale al
 * imprimir: el resto de la página se oculta con `@media print` en globals.css.
 */
export function VistaCv({ version, perfil, elementos }: Props) {
  const resumen = elegirResumen(version.resumen, perfil?.resumen ?? null);
  const titular = elegirTitular(version.titular, perfil?.titular ?? null);
  const contacto = perfil ? contactoDelCv(perfil) : [];
  const secciones = seccionesDelCv(version.elementos, elementos);
  const plantilla: Plantilla = version.plantilla;
  // En la plantilla moderna, las aptitudes van en la columna lateral junto al contacto.
  const lateral = plantilla === "moderna";
  const principales = lateral ? secciones.filter((s) => s.tipo !== "aptitud") : secciones;
  const aptitudes = lateral ? secciones.find((s) => s.tipo === "aptitud") : undefined;

  const listaContacto = contacto.length > 0 && (
    <ul className="cv-contacto" aria-label="Datos de contacto">
      {contacto.map((dato) => (
        <li key={dato.tipo}>
          <span className="cv-dato-tipo">{dato.tipo}: </span>
          {dato.href ? <a href={dato.href}>{dato.texto}</a> : dato.texto}
        </li>
      ))}
    </ul>
  );

  return (
    <article className={`cv cv-${plantilla}`} aria-label="Vista del CV">
      <header className="cv-cabecera">
        <h1 className="cv-nombre">{perfil?.nombre ?? version.nombre}</h1>
        {titular && <p className="cv-titular">{titular}</p>}
        {!lateral && listaContacto}
      </header>

      <div className="cv-cuerpo">
        {lateral && (contacto.length > 0 || aptitudes) && (
          <aside className="cv-lateral">
            {contacto.length > 0 && (
              <section className="cv-seccion">
                <h2>Contacto</h2>
                {listaContacto}
              </section>
            )}
            {aptitudes && <Seccion seccion={aptitudes} />}
          </aside>
        )}
        <div className="cv-principal">
          {resumen && (
            <section className="cv-seccion">
              <h2>Perfil</h2>
              <p className="cv-resumen">{resumen}</p>
            </section>
          )}
          {principales.map((s) => (
            <Seccion key={s.tipo} seccion={s} />
          ))}
        </div>
      </div>
    </article>
  );
}

function Seccion({ seccion }: { seccion: SeccionCv<ElementoCv> }) {
  if (seccion.tipo === "aptitud") {
    return (
      <section className="cv-seccion">
        <h2>{seccion.nombre}</h2>
        <ul className="cv-aptitudes">
          {seccion.elementos.map((e) => (
            <li key={e.id}>
              <strong>{e.titulo}</strong>
              {e.descripcion && <span className="cv-aptitud-detalle">: {e.descripcion}</span>}
            </li>
          ))}
        </ul>
      </section>
    );
  }
  return (
    <section className="cv-seccion">
      <h2>{seccion.nombre}</h2>
      <ul className="cv-lista">
        {seccion.elementos.map((e) => {
          const periodo = formatearPeriodo(e.fecha_inicio, e.fecha_fin);
          return (
            <li key={e.id} className="cv-elemento">
              <div className="cv-elemento-cabecera">
                <h3>
                  {e.titulo}
                  {e.entidad && <span className="cv-entidad"> · {e.entidad}</span>}
                </h3>
                {periodo && <p className="cv-periodo">{periodo}</p>}
              </div>
              {e.descripcion && <p className="cv-descripcion">{e.descripcion}</p>}
              {e.enlace && (
                <p className="cv-enlace">
                  <a href={e.enlace}>{textoEnlace(e.enlace)}</a>
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { FormularioCandidatura } from "@/components/FormularioCandidatura";
import {
  NOMBRES_ESTADO,
  contarCandidaturas,
  contarPorEstado,
  filtrarPorEstado,
  formatearDia,
  hoyEnEspana,
  nombreVersion,
} from "@/lib/candidaturas";
import { obtenerSesion } from "@/lib/supabase/server";
import type { Candidatura, Version } from "@/lib/tipos";
import { ESTADOS_CANDIDATURA, validarFiltroEstado } from "@/lib/validation";

export const metadata: Metadata = { title: "Candidaturas · CV a Medida" };

type CandidaturaListada = Omit<Candidatura, "user_id" | "actualizado_en">;
type Parametros = Promise<Record<string, string | string[] | undefined>>;

export default async function PaginaCandidaturas({ searchParams }: { searchParams: Parametros }) {
  const { supabase, user } = await obtenerSesion();
  if (!user) redirect("/login");

  const parametros = await searchParams;
  // Filtro por estado desde la URL (?estado=enviada): funciona sin JS y al recargar.
  const filtro = validarFiltroEstado(parametros.estado);
  const borrada = parametros.aviso === "borrada";

  const [candidaturas, versiones] = await Promise.all([
    supabase
      .from("candidaturas")
      .select("id, empresa, puesto, enlace, fecha, estado, version_id, notas, creado_en")
      .eq("user_id", user.id)
      .order("fecha", { ascending: false })
      .order("creado_en", { ascending: false })
      .overrideTypes<CandidaturaListada[], { merge: false }>(),
    supabase
      .from("versiones")
      .select("id, nombre")
      .eq("user_id", user.id)
      .order("creado_en", { ascending: false })
      .overrideTypes<Pick<Version, "id" | "nombre">[], { merge: false }>(),
  ]);

  const todas = candidaturas.data ?? [];
  const listaVersiones = versiones.data ?? [];
  const cuenta = contarPorEstado(todas);
  const visibles = filtrarPorEstado(todas, filtro);

  return (
    <section>
      <h1>Candidaturas</h1>
      <p className="ayuda-campo">
        Apunta cada oferta a la que te presentas, en qué estado está y qué versión de tu CV
        enviaste.
      </p>

      <h2>Nueva candidatura</h2>
      {versiones.error && (
        <p role="alert" className="aviso aviso-error">
          No hemos podido cargar tus versiones del CV. Puedes guardar la candidatura sin versión
          o recargar la página en un momento.
        </p>
      )}
      <FormularioCandidatura versiones={listaVersiones} hoy={hoyEnEspana(new Date())} />

      <h2>Tus candidaturas</h2>
      {borrada && (
        <p role="status" className="aviso aviso-ok">
          Candidatura borrada.
        </p>
      )}
      {candidaturas.error ? (
        <p role="alert" className="aviso aviso-error">
          No hemos podido cargar tus candidaturas. Recarga la página en un momento.
        </p>
      ) : todas.length === 0 ? (
        <p className="vacio">
          Todavía no has apuntado ninguna candidatura. Rellena el formulario de arriba con la
          empresa y el puesto para empezar.
        </p>
      ) : (
        <>
          <nav aria-label="Filtrar candidaturas por estado">
            <ul className="filtro-estados">
              <li>
                <Link
                  href="/candidaturas"
                  className="estado-filtro"
                  aria-current={filtro === null ? "page" : undefined}
                >
                  Todas <span className="contador">({todas.length})</span>
                </Link>
              </li>
              {ESTADOS_CANDIDATURA.map((e) => (
                <li key={e}>
                  <Link
                    href={`/candidaturas?estado=${e}`}
                    className="estado-filtro"
                    aria-current={filtro === e ? "page" : undefined}
                  >
                    {NOMBRES_ESTADO[e]} <span className="contador">({cuenta[e]})</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          {filtro !== null && (
            <p className="ayuda-campo">
              {contarCandidaturas(visibles.length)} en estado «{NOMBRES_ESTADO[filtro]}».{" "}
              <Link href="/candidaturas">Ver todas</Link>
            </p>
          )}
          {visibles.length === 0 ? (
            <p className="vacio">
              No tienes candidaturas en este estado. Elige otro estado o pulsa «Todas».
            </p>
          ) : (
            <ul className="lista-elementos">
              {visibles.map((c) => {
                const version = nombreVersion(c.version_id, listaVersiones);
                return (
                  <li key={c.id} className="tarjeta elemento">
                    <p className="elemento-titulo">
                      {c.puesto} · {c.empresa}
                    </p>
                    <p className="elemento-meta">
                      <span className="etiqueta">{NOMBRES_ESTADO[c.estado]}</span> ·{" "}
                      {formatearDia(c.fecha)}
                    </p>
                    <p className="elemento-meta">
                      {c.version_id && version ? (
                        <>
                          CV enviado:{" "}
                          <Link href={`/versiones/${c.version_id}`}>
                            Abrir la versión «{version}»
                          </Link>
                        </>
                      ) : (
                        "Sin versión del CV vinculada"
                      )}
                    </p>
                    {c.notas && <p className="elemento-descripcion">{c.notas}</p>}
                    <p className="elemento-acciones">
                      {c.enlace && (
                        <a href={c.enlace} rel="noopener noreferrer">
                          Ver la oferta<span className="sr-only"> de {c.empresa}</span>
                        </a>
                      )}
                      <Link href={`/candidaturas/${c.id}`}>
                        Editar<span className="sr-only"> la candidatura a «{c.puesto}»</span>
                      </Link>
                      <Link
                        href={`/candidaturas/${c.id}/borrar`}
                        className="peligro"
                        aria-label={`Borrar la candidatura a «${c.puesto}» en «${c.empresa}»`}
                      >
                        Borrar
                      </Link>
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

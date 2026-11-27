import Link from "next/link";

export default function Inicio() {
  return (
    <section className="portada">
      <p className="antetitulo">Para quien está buscando empleo</p>
      <h1>
        Tu trayectoria, una vez.
        <br />
        <mark>Tu CV, a medida de cada oferta.</mark>
      </h1>
      <p className="entradilla">
        Guarda aquí toda tu experiencia, formación, cursos y proyectos. Después genera la versión
        de tu CV que encaja con cada oferta y lleva el control de dónde te has apuntado.
      </p>
      <div className="acciones">
        <Link href="/registro" className="boton">
          Empezar gratis
        </Link>
        <Link href="/login" className="boton boton-secundario">
          Ya tengo cuenta
        </Link>
      </div>

      <ol className="pasos">
        <li>
          <strong>Reúne tu información</strong> a mano o pegando un CV que ya tengas.
        </li>
        <li>
          <strong>Genera versiones</strong> por temas o adaptadas a una oferta con IA, y descárgalas
          en PDF.
        </li>
        <li>
          <strong>Registra tus candidaturas</strong> y qué versión enviaste a cada empresa.
        </li>
      </ol>
    </section>
  );
}

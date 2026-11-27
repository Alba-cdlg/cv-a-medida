import Link from "next/link";

export default function NoEncontrado() {
  return (
    <section className="portada">
      <h1>Esta página no existe</h1>
      <p className="entradilla">Puede que se haya borrado o que el enlace esté mal.</p>
      <Link href="/panel" className="boton">
        Ir a mi panel
      </Link>
    </section>
  );
}

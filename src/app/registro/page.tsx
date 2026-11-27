import type { Metadata } from "next";
import { FormularioAcceso } from "@/components/FormularioAcceso";

export const metadata: Metadata = { title: "Crear cuenta · CV a Medida" };

export default function PaginaRegistro() {
  return (
    <section className="acceso">
      <h1>Crea tu cuenta</h1>
      <FormularioAcceso modo="registro" />
    </section>
  );
}

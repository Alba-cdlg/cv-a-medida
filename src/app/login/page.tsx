import type { Metadata } from "next";
import { FormularioAcceso } from "@/components/FormularioAcceso";

export const metadata: Metadata = { title: "Entrar · CV a Medida" };

export default function PaginaLogin() {
  return (
    <section className="acceso">
      <h1>Entra en tu cuenta</h1>
      <FormularioAcceso modo="entrar" />
    </section>
  );
}

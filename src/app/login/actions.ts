"use server";

import { redirect } from "next/navigation";
import { crearClienteSupabase } from "@/lib/supabase/server";
import type { EstadoFormulario } from "@/lib/tipos";
import { texto, validarAcceso } from "@/lib/validation";

export async function iniciarSesion(
  _previo: EstadoFormulario,
  formData: FormData,
): Promise<EstadoFormulario> {
  const valores = { email: texto(formData.get("email")) };
  const r = validarAcceso(
    { email: formData.get("email"), password: formData.get("password") },
    "entrar",
  );
  if (!r.ok) return { errores: r.errores, valores };

  const supabase = await crearClienteSupabase();
  const { error } = await supabase.auth.signInWithPassword(r.datos);
  if (error) return { error: "El correo o la contraseña no son correctos.", valores };

  redirect("/panel");
}

export async function registrarse(
  _previo: EstadoFormulario,
  formData: FormData,
): Promise<EstadoFormulario> {
  const valores = { email: texto(formData.get("email")) };
  const r = validarAcceso(
    { email: formData.get("email"), password: formData.get("password") },
    "registro",
  );
  if (!r.ok) return { errores: r.errores, valores };

  const supabase = await crearClienteSupabase();
  const { data, error } = await supabase.auth.signUp(r.datos);
  if (error) {
    return {
      error: "No hemos podido crear la cuenta. Puede que ese correo ya esté registrado.",
      valores,
    };
  }

  // Si el proyecto pide confirmar el correo, todavía no hay sesión.
  if (!data.session) {
    return {
      ok: true,
      mensaje: "Te hemos enviado un correo para confirmar la cuenta. Ábrelo y luego entra.",
    };
  }

  redirect("/panel");
}

export async function cerrarSesion() {
  const supabase = await crearClienteSupabase();
  await supabase.auth.signOut();
  redirect("/");
}

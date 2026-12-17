"use client";

import { useActionState, useState } from "react";
import { login } from "./actions";

export function LoginForm() {
  const [role, setRole] = useState<"COORDINATOR" | "STUDENT">("COORDINATOR");
  const [state, submit, pending] = useActionState(login, {});

  return (
    <form action={submit} className="login-form">
      <fieldset className="login-roles" disabled={pending}>
        <legend className="sr-only">Área de acesso</legend>
        <label>
          <input type="radio" name="role" value="COORDINATOR" checked={role === "COORDINATOR"} onChange={() => setRole("COORDINATOR")} />
          <span>Coordenação</span>
        </label>
        <label>
          <input type="radio" name="role" value="STUDENT" checked={role === "STUDENT"} onChange={() => setRole("STUDENT")} />
          <span>Aluno</span>
        </label>
      </fieldset>
      <label>E-mail<input type="email" name="email" autoComplete="username" required /></label>
      <label>Senha<input type="password" name="password" autoComplete="current-password" required /></label>
      <button className="primary" disabled={pending}>{pending ? "Entrando…" : "Entrar"}</button>
      {state.error && <p className="notice error" role="alert">{state.error}</p>}
      {state.success && <p className="notice" role="status">{state.success}</p>}
    </form>
  );
}

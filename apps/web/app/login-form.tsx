"use client";

import { useActionState, useState } from "react";
import { login } from "./actions";

const areas = [
  { role: "COORDINATOR", label: "Coordenação" },
  { role: "TEACHER", label: "Professor" },
  { role: "STUDENT", label: "Aluno" },
] as const;

type LoginProps = { initialRole: (typeof areas)[number]["role"]; registered: boolean };

export function LoginForm({ initialRole, registered }: LoginProps) {
  const [role, setRole] = useState(initialRole);
  const [state, submit, pending] = useActionState(login, {});

  return (
    <form action={submit} className="login-form">
      {registered && role === initialRole && (
        <p className="notice" role="status">
          {initialRole === "TEACHER"
            ? "Conta docente criada e ativa. Entre com o e-mail do convite e a senha que você acabou de criar."
            : "Conta criada e inscrição enviada! Entre com o e-mail do convite e a senha cadastrada para acompanhar a análise."}
        </p>
      )}
      <fieldset className="login-roles" disabled={pending}>
        <legend className="sr-only">Área de acesso</legend>
        {areas.map((area) => (
          <label key={area.role}>
            <input
              type="radio"
              name="role"
              value={area.role}
              checked={role === area.role}
              onChange={() => setRole(area.role)}
            />
            <span>{area.label}</span>
          </label>
        ))}
      </fieldset>
      <label>E-mail<input type="email" name="email" autoComplete="username" required /></label>
      <label>Senha<input type="password" name="password" autoComplete="current-password" required /></label>
      <button className="primary" disabled={pending}>{pending ? "Entrando…" : "Entrar"}</button>
      {state.error && <p className="notice error" role="alert">{state.error}</p>}
    </form>
  );
}

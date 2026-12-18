"use client";

import Link from "next/link";
import { startTransition, useActionState, useSyncExternalStore, type FormEvent } from "react";
import { registerStudent } from "./actions";

const educationLevels = {
  HIGH_SCHOOL_1: "1º ano do Ensino Médio",
  HIGH_SCHOOL_2: "2º ano do Ensino Médio",
  HIGH_SCHOOL_3: "3º ano do Ensino Médio",
  HIGH_SCHOOL_COMPLETED: "Ensino Médio completo",
  HIGHER_ED_INCOMPLETE: "Ensino Superior incompleto",
  HIGHER_ED_COMPLETED: "Ensino Superior completo",
  OTHER: "Outro",
};

function subscribeToFragment(callback: () => void) {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}

function readInvitationToken() {
  const tokens = new URLSearchParams(window.location.hash.slice(1)).getAll("token");
  return tokens.length === 1 && tokens[0].length <= 256 ? tokens[0] : "";
}

export function InvitationRegistration() {
  // O fragmento não é enviado ao servidor em uma requisição GET.
  const token = useSyncExternalStore(subscribeToFragment, readInvitationToken, () => null);

  if (token === null) return <p role="status" className="notice">Carregando convite…</p>;
  if (!token) return <UnavailableInvitation message="Abra o link de convite enviado pela coordenação para criar sua conta." />;

  return <RegistrationForm key={token} token={token} />;
}

function UnavailableInvitation({ message }: { message: string }) {
  return (
    <section className="panel student-panel">
      <h2>Convite indisponível</h2>
      <p className="notice error" role="alert">{message}</p>
      <Link className="registration-login-link" href="/?area=aluno">Ir para o login</Link>
    </section>
  );
}

function RegistrationForm({ token }: { token: string }) {
  const [state, submit, pending] = useActionState(registerStudent, {});

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    form.set("token", token);
    // Despachar manualmente mantém os campos preenchidos se o servidor retornar um erro.
    startTransition(() => submit(form));
  }

  if (state.unavailable) return <UnavailableInvitation message={state.error ?? "Convite indisponível."} />;

  return (
    <form method="post" onSubmit={handleSubmit} className="panel registration-form">
      <fieldset disabled={pending}>
        <legend>Dados da conta</legend>
        <p className="registration-contact-note">Seu e-mail e telefone já estão vinculados ao convite. Use esse mesmo e-mail para entrar depois do cadastro.</p>
        <div className="registration-fields">
          <label className="registration-full">Nome completo
            <input name="name" autoComplete="name" required maxLength={150} placeholder="Seu nome completo" />
          </label>
          <label>Data de nascimento
            <input name="birthDate" type="date" autoComplete="bday" required />
          </label>
          <div className="registration-full registration-password">
            <label>Crie uma senha
              <input name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={72} pattern="(?=.*[A-Za-z])(?=.*[0-9])\S{8,72}" aria-describedby="password-hint" />
            </label>
            <label>Confirme a senha
              <input name="passwordConfirmation" type="password" autoComplete="new-password" required minLength={8} maxLength={72} />
            </label>
            <p id="password-hint" className="registration-hint">De 8 a 72 caracteres, com letras e números, sem espaços.</p>
          </div>
        </div>
      </fieldset>
      <fieldset disabled={pending}>
        <legend>Dados escolares</legend>
        <div className="registration-fields">
          <label>Escolaridade
            <select name="educationLevel" defaultValue="" required>
              <option value="" disabled>Selecione</option>
              {Object.entries(educationLevels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label>Situação escolar
            <select name="schoolSituation" defaultValue="" required>
              <option value="" disabled>Selecione</option>
              <option value="STUDYING">Cursando</option>
              <option value="FINISHED">Concluído</option>
            </select>
          </label>
          <label>Nome da escola
            <input name="schoolName" required maxLength={150} placeholder="Nome da instituição" />
          </label>
          <label>Tipo de escola (opcional)
            <select name="schoolType" defaultValue="">
              <option value="">Não informado</option>
              <option value="PUBLIC">Pública</option>
              <option value="PRIVATE">Privada</option>
            </select>
          </label>
        </div>
      </fieldset>
      <fieldset disabled={pending}>
        <legend>Contato de emergência</legend>
        <div className="registration-fields">
          <label className="registration-full">Nome do contato
            <input name="emergencyContact.name" required maxLength={150} placeholder="Nome completo" />
          </label>
          <label>Parentesco
            <input name="emergencyContact.relationship" required maxLength={50} placeholder="Ex.: mãe, pai, irmão" />
          </label>
          <label>Telefone com DDD
            <input name="emergencyContact.phone" type="tel" required maxLength={25} placeholder="(81) 99999-9999" />
          </label>
          <label className="registration-check registration-full">
            <input name="emergencyContact.isGuardian" type="checkbox" />
            É meu responsável legal
          </label>
        </div>
      </fieldset>
      {state.error && <p className="notice error" role="alert">{state.error}</p>}
      <footer className="registration-footer">
        <p>Após enviar a inscrição, acompanhe a análise na área do aluno.</p>
        <button className="primary" disabled={pending}>
          {pending ? "Enviando…" : "Criar conta e enviar inscrição"}
        </button>
      </footer>
    </form>
  );
}

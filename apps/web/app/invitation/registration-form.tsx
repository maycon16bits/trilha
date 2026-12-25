"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import type { InvitationKind } from "../_coordinator/invitations";
import { formatPhone } from "../format-phone";
import { registerStudent, registerTeacher } from "./actions";
import { InvitationReader, UnavailableInvitation, type InvitationData } from "./invitation-reader";

const educationLevels = {
  HIGH_SCHOOL_1: "1º ano do Ensino Médio",
  HIGH_SCHOOL_2: "2º ano do Ensino Médio",
  HIGH_SCHOOL_3: "3º ano do Ensino Médio",
  HIGH_SCHOOL_COMPLETED: "Ensino Médio completo",
  HIGHER_ED_INCOMPLETE: "Ensino Superior incompleto",
  HIGHER_ED_COMPLETED: "Ensino Superior completo",
  OTHER: "Outro",
};

export function InvitationRegistration({ kind }: { kind: InvitationKind }) {
  return (
    <InvitationReader kind={kind}>
      {(invitation) => <RegistrationForm kind={kind} {...invitation} />}
    </InvitationReader>
  );
}

function RegistrationForm({ token, email, phone, kind }: InvitationData & { kind: InvitationKind }) {
  const teacher = kind === "teacher";
  const [state, submit, pending] = useActionState(teacher ? registerTeacher : registerStudent, {});

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    form.set("token", token);
    // Despachar manualmente mantém os campos preenchidos se o servidor retornar um erro.
    startTransition(() => submit(form));
  }

  if (state.unavailable) return <UnavailableInvitation kind={kind} message={state.error ?? "Convite indisponível."} />;

  return (
    <form method="post" onSubmit={handleSubmit} className="panel registration-form">
      <fieldset className="invitation-contacts" aria-describedby="contacts-hint">
        <legend>
          <span className="invitation-contacts-title">
            Contatos do convite
            <span className="invitation-contacts-lock">
              <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="4" y="10" width="16" height="11" rx="2" />
                <path d="M7 10V7a5 5 0 0 1 10 0v3M12 14v3" />
              </svg>
              Somente leitura
            </span>
          </span>
        </legend>
        <div className="registration-fields">
          <label>E-mail de acesso
            <input type="email" value={email} readOnly autoComplete="off" />
          </label>
          <label>Telefone
            <input type="tel" value={formatPhone(phone)} readOnly autoComplete="off" />
          </label>
        </div>
        <p id="contacts-hint">
          Confira os dois contatos. Se algum estiver incorreto, peça à coordenação um novo convite antes de continuar.
        </p>
      </fieldset>
      <fieldset disabled={pending}>
        <legend>Dados da conta</legend>
        <div className="registration-fields">
          <label className="registration-full">Nome completo
            <input name="name" autoComplete="name" required maxLength={150} placeholder="Seu nome completo" />
          </label>
          {!teacher && (
            <label>Data de nascimento
              <input name="birthDate" type="date" autoComplete="bday" required />
            </label>
          )}
          <div className="registration-full registration-password">
            <label className={teacher ? "registration-full" : undefined}>Crie uma senha
              <input
                name="password"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                maxLength={72}
                pattern="(?=.*[A-Za-z])(?=.*[0-9])\S{8,72}"
                aria-describedby="password-hint"
              />
            </label>
            {!teacher && (
              <label>Confirme a senha
                <input name="passwordConfirmation" type="password" autoComplete="new-password" required minLength={8} maxLength={72} />
              </label>
            )}
            <p id="password-hint" className="registration-hint">De 8 a 72 caracteres, com letras e números, sem espaços.</p>
          </div>
        </div>
      </fieldset>
      {!teacher && <StudentFields disabled={pending} />}
      {state.error && <p className="notice error" role="alert">{state.error}</p>}
      <footer className="registration-footer">
        <p>{teacher
          ? "Você poderá entrar assim que criar sua conta."
          : "Após enviar a inscrição, acompanhe a análise na área do aluno."}</p>
        <button className="primary" disabled={pending}>
          {pending ? "Enviando…" : teacher ? "Criar conta" : "Criar conta e enviar inscrição"}
        </button>
      </footer>
    </form>
  );
}

function StudentFields({ disabled }: { disabled: boolean }) {
  return (
    <>
      <fieldset disabled={disabled}>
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
      <fieldset disabled={disabled}>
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
    </>
  );
}

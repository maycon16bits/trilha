"use client";

import Link from "next/link";
import { startTransition, useActionState, type FormEvent } from "react";
import { correctionFields, type CorrectionField } from "../../student-applications/decision";
import { submitCorrection } from "./actions";
import { educationLevels, schoolSituations, schoolTypes, type CorrectionFormData, type CorrectionValue } from "./correction";

function SelectField({ field, value, options, nullable = false }: {
  field: CorrectionField;
  value: CorrectionValue;
  options: Record<string, string>;
  nullable?: boolean;
}) {
  return (
    <select name={field} defaultValue={value === null ? "" : String(value)} required={!nullable}>
      {nullable && <option value="">Não informado</option>}
      {Object.entries(options).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
    </select>
  );
}

function CorrectionInput({ field, value }: { field: CorrectionField; value: CorrectionValue }) {
  let input;
  switch (field) {
    case "educationLevel":
      input = <SelectField field={field} value={value} options={educationLevels} />;
      break;
    case "schoolSituation":
      input = <SelectField field={field} value={value} options={schoolSituations} />;
      break;
    case "schoolType":
      input = <SelectField field={field} value={value} options={schoolTypes} nullable />;
      break;
    case "emergencyContact.isGuardian":
      input = <SelectField field={field} value={value} options={{ true: "Sim", false: "Não" }} />;
      break;
    case "birthDate":
      input = <input name={field} defaultValue={String(value)} type="date" required />;
      break;
    case "emergencyContact.phone":
      input = <input name={field} defaultValue={String(value)} type="tel" maxLength={25} required />;
      break;
    default:
      input = <input name={field} defaultValue={String(value)} maxLength={field === "emergencyContact.relationship" ? 50 : 150} required />;
  }
  return <label>{correctionFields[field]}{input}</label>;
}

export function CorrectionForm({ correction }: { correction: CorrectionFormData }) {
  const [state, submit, pending] = useActionState(submitCorrection, {});

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || state.unavailable) return;
    const form = new FormData(event.currentTarget);
    form.set("correctionRequestId", correction.correctionRequestId);
    // Assim como o cadastro, não resetar o formulário se o servidor recusar os dados.
    startTransition(() => submit(form));
  }

  return (
    <form method="post" onSubmit={handleSubmit} className="panel registration-form correction-form">
      <fieldset disabled={pending || state.unavailable}>
        <legend>Campos a corrigir</legend>
        <p className="registration-contact-note">Você pode alterar ou confirmar os valores atuais. Todos os campos abaixo serão enviados.</p>
        <div className="registration-fields">
          {correction.fields.map((field) => (
            <CorrectionInput key={field} field={field} value={correction.values[field]!} />
          ))}
        </div>
      </fieldset>
      {state.error && <p className="notice error" role="alert">{state.error}</p>}
      <footer className="registration-footer">
        <Link href="/student" prefetch={false}>Voltar à candidatura</Link>
        {!state.unavailable && (
          <button className="primary" type="submit" disabled={pending}>
            {pending ? "Enviando…" : "Enviar para nova análise"}
          </button>
        )}
      </footer>
    </form>
  );
}

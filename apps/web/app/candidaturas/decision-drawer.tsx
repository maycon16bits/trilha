import { useActionState, useRef, useState } from "react";
import { decideApplication, type ApplicationData } from "./actions";
import { correctionFields, decisions, type CorrectionField, type Decision, type DecisionResult } from "./decision";
import { Drawer } from "./drawer";

type Props = {
  studentId: string;
  data: ApplicationData;
  decision: Decision;
  onCancel: () => void;
  onClose: () => void;
  onChanged: () => void;
};

const fieldGroups: { label: string; fields: CorrectionField[] }[] = [
  { label: "Dados do aluno", fields: ["name", "birthDate"] },
  { label: "Dados escolares", fields: ["educationLevel", "schoolName", "schoolSituation", "schoolType"] },
  {
    label: "Contato de emergência",
    fields: [
      "emergencyContact.name",
      "emergencyContact.relationship",
      "emergencyContact.phone",
      "emergencyContact.isGuardian",
    ],
  },
];

export function DecisionDrawer({ studentId, data, decision, onCancel, onClose, onChanged }: Props) {
  const [reason, setReason] = useState("");
  const [selected, setSelected] = useState<CorrectionField[]>([]);
  const [result, submit, pending] = useActionState(
    (_previous: DecisionResult | null, form: FormData) => decideApplication(studentId, decision, form),
    null,
  );

  const correction = decision === "request-correction";
  const rejecting = decision === "reject";
  const { title, confirm } = decisions[decision];
  const success = result && "status" in result;
  const refresh = success || result?.refresh;
  const canSubmit = decision === "approve" || (reason.trim().length > 0 && (!correction || selected.length > 0));

  function close() {
    onClose();
    if (refresh) onChanged();
  }

  function toggle(field: CorrectionField, checked: boolean) {
    setSelected((current) => (checked ? [...current, field] : current.filter((key) => key !== field)));
  }

  return (
    <Drawer title={success ? "Decisão registrada" : title} busy={pending} onClose={close}>
      <section className="panel">
        <h3>{data.user.name}</h3>
        <p>{data.user.email}</p>
      </section>

      {refresh ? (
        <section className="panel decision-form" role="status">
          {result && "error" in result ? (
            <p className="notice error">{result.error}</p>
          ) : result?.status === "CORRECTION_REQUESTED" ? (
            <CorrectionMessage result={result} selected={selected} reason={reason.trim()} />
          ) : (
            <>
              <h3>{rejecting ? "Candidatura rejeitada" : "Candidatura aprovada"}</h3>
              {rejecting && <p>{reason.trim()}</p>}
            </>
          )}
          <button type="button" className="primary" onClick={close}>
            Voltar à lista
          </button>
        </section>
      ) : (
        <form className="panel decision-form" action={submit}>
          {decision === "approve" && <p>Confirma a aprovação desta candidatura? O aluno terá acesso à plataforma.</p>}
          {rejecting && <p>A rejeição é definitiva e encerra a candidatura do aluno.</p>}
          {correction && (
            <>
              <p>Selecione os campos que o aluno deve corrigir.</p>
              {fieldGroups.map((group) => (
                <fieldset className="correction-options" key={group.label} disabled={pending}>
                  <legend>{group.label}</legend>
                  {group.fields.map((field) => (
                    <label key={field}>
                      <input
                        type="checkbox"
                        name="fields"
                        value={field}
                        checked={selected.includes(field)}
                        onChange={(event) => toggle(field, event.target.checked)}
                      />
                      {correctionFields[field]}
                    </label>
                  ))}
                </fieldset>
              ))}
            </>
          )}
          {decision !== "approve" && (
            <label>
              {rejecting ? "Motivo da rejeição" : "Motivo da solicitação"}
              <textarea
                name="reason"
                rows={4}
                required
                value={reason}
                readOnly={pending}
                onChange={(event) => setReason(event.target.value)}
              />
            </label>
          )}
          {correction && (
            <p className="decision-hint">
              O motivo será salvo na candidatura e incluído na mensagem para o aluno.
            </p>
          )}
          {result?.error && (
            <p role="alert" className="notice error">
              {result.error}
            </p>
          )}
          <div className="drawer-actions">
            <button type="button" disabled={pending} onClick={onCancel}>
              Cancelar
            </button>
            <button className={rejecting ? "confirm-rejection" : "primary"} disabled={pending || !canSubmit}>
              {pending ? "Registrando…" : confirm}
            </button>
          </div>
        </form>
      )}
    </Drawer>
  );
}

function CorrectionMessage({
  result,
  selected,
  reason,
}: {
  result: Extract<DecisionResult, { status: "CORRECTION_REQUESTED" }>;
  selected: CorrectionField[];
  reason: string;
}) {
  const text = useRef<HTMLTextAreaElement>(null);
  const [feedback, setFeedback] = useState("");
  const link = window.location.origin + "/correcao#token=" + encodeURIComponent(result.token);
  const expiration = new Date(result.expiresAt).toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Recife",
  });
  const fields = selected.map((field) => "• " + correctionFields[field]).join("\n");
  const message = [
    "A coordenação do Trilha pediu que você corrija os seguintes dados da sua inscrição.",
    fields,
    reason,
    "Envie a correção até " + expiration + " (horário de Recife) pelo link abaixo.",
    link,
  ].join("\n\n");

  async function copy(onlyLink: boolean) {
    try {
      await navigator.clipboard.writeText(onlyLink ? link : message);
      setFeedback(onlyLink ? "Link copiado." : "Mensagem copiada.");
    } catch {
      text.current?.focus();
      text.current?.setSelectionRange(onlyLink ? message.length - link.length : 0, message.length);
      setFeedback("Texto selecionado. Use a opção de copiar do seu dispositivo.");
    }
  }

  return (
    <>
      <h3>Correção solicitada</h3>
      <p>Copie a mensagem antes de fechar. O link de uso único só fica disponível nesta tela.</p>
      <label>
        Mensagem para o aluno
        <textarea ref={text} readOnly rows={9} value={message} />
      </label>
      <div className="drawer-actions">
        <button type="button" onClick={() => copy(true)}>
          Copiar link
        </button>
        <button type="button" onClick={() => copy(false)}>
          Copiar mensagem
        </button>
      </div>
      {feedback && <p>{feedback}</p>}
    </>
  );
}

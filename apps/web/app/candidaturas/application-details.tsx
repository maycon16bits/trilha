import { Suspense, use, useState } from "react";
import { getApplication, type ApplicationData } from "./actions";
import { DecisionDrawer } from "./decision-drawer";
import { correctionFields, type Decision } from "./decision";
import { Drawer } from "../_coordinator/drawer";
import { InvitationDetails } from "../_coordinator/invitation-details";
import { statuses } from "./filters";
import type { ApplicationItem } from "./search";

const educationLevels = {
  HIGH_SCHOOL_1: "1º ano do ensino médio",
  HIGH_SCHOOL_2: "2º ano do ensino médio",
  HIGH_SCHOOL_3: "3º ano do ensino médio",
  HIGH_SCHOOL_COMPLETED: "Ensino médio completo",
  HIGHER_ED_INCOMPLETE: "Ensino superior incompleto",
  HIGHER_ED_COMPLETED: "Ensino superior completo",
  OTHER: "Outro",
};

const schoolTypes = { PUBLIC: "Pública", PRIVATE: "Privada" };
const schoolSituations = { STUDYING: "Cursando", FINISHED: "Concluído" };
const date = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Recife" });
const birthDate = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" });

type DetailsRequest = ReturnType<typeof getApplication>;

export function ApplicationDetails({ item, onChanged }: { item: ApplicationItem; onChanged: () => void }) {
  if (!item.studentId && item.invitationId) {
    return <InvitationDetails kind="student" invitationId={item.invitationId} email={item.email} onChanged={onChanged} />;
  }

  return <StudentApplicationDetails item={item} onChanged={onChanged} />;
}

function StudentApplicationDetails({ item, onChanged }: { item: ApplicationItem; onChanged: () => void }) {
  const [selection, setSelection] = useState<{ request: DetailsRequest | null } | null>(null);
  const [review, setReview] = useState<{ decision: Decision; data: ApplicationData } | null>(null);

  function open() {
    setSelection({ request: item.studentId ? getApplication(item.studentId) : null });
  }

  function close() {
    setReview(null);
    setSelection(null);
  }

  return (
    <>
      <button className="view-details" type="button" aria-haspopup="dialog" onClick={open}>
        Ver detalhes<span className="sr-only"> de {item.name ?? item.email}</span>
      </button>
      {review && item.studentId ? (
        <DecisionDrawer
          studentId={item.studentId}
          decision={review.decision}
          data={review.data}
          onCancel={() => setReview(null)}
          onClose={close}
          onChanged={onChanged}
        />
      ) : (
        selection && (
          <Drawer title={item.studentId ? "Detalhes da candidatura" : "Detalhes do convite"} onClose={close}>
            {selection.request ? (
              <Suspense fallback={<p role="status">Carregando candidatura…</p>}>
                <StudentDetails
                  request={selection.request}
                  item={item}
                  retry={open}
                  onDecide={(decision, data) => setReview({ decision, data })}
                />
              </Suspense>
            ) : (
              <Summary item={item} />
            )}
          </Drawer>
        )
      )}
    </>
  );
}

function Summary({ item, data }: { item: ApplicationItem; data?: ApplicationData }) {
  const student = data?.student;
  const correction = data ? data.correction : item.correction;
  const expired = item.status === "CORRECTION_EXPIRED" && student?.approvalStatus === "CORRECTION_REQUESTED";
  const status = expired ? item.status : (student?.approvalStatus ?? item.status);
  const [label, tone] = statuses[status];
  return (
    <section className="panel">
      <span className={"pill " + tone}>{label}</span>
      <h3>{data?.user.name ?? item.email}</h3>
      {data && <p>{data.user.email}</p>}
      <dl className="detail-grid">
        {item.invitedAt && <Detail label="Convite criado em" value={date.format(new Date(item.invitedAt))} />}
        {!student && item.invitationExpiresAt && (
          <Detail label="Validade do convite" value={date.format(new Date(item.invitationExpiresAt))} />
        )}
        {item.submittedAt && <Detail label="Inscrição enviada em" value={date.format(new Date(item.submittedAt))} />}
        {correction && <Detail label="Correção solicitada em" value={date.format(new Date(correction.requestedAt))} />}
        {correction && (
          <Detail
            label={correction.completedAt ? "Correção enviada em" : "Prazo de correção"}
            value={date.format(new Date(correction.completedAt ?? correction.expiresAt))}
          />
        )}
        {student?.decidedAt && <Detail label="Decisão em" value={date.format(new Date(student.decidedAt))} />}
        {student?.rejectionReason && <Detail label="Motivo da rejeição" value={student.rejectionReason} />}
      </dl>
    </section>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function StudentDetails({
  request,
  item,
  retry,
  onDecide,
}: {
  request: DetailsRequest;
  item: ApplicationItem;
  retry: () => void;
  onDecide: (decision: Decision, data: ApplicationData) => void;
}) {
  const { data, error } = use(request);
  if (!data) {
    return (
      <div className="notice error" role="alert">
        {error}{" "}
        <button type="button" onClick={retry}>
          Tentar novamente
        </button>
      </div>
    );
  }
  const { student, user } = data;
  const contact = student.emergencyContact;
  return (
    <>
      <Summary item={item} data={data} />
      {data.correction && (
        <section className="panel">
          <h3>Última solicitação de correção</h3>
          <dl className="detail-grid">
            <Detail label="Motivo da solicitação" value={data.correction.reason ?? "Motivo não registrado"} />
            <Detail
              label="Campos solicitados"
              value={data.correction.fields.map((field) => correctionFields[field]).join(", ")}
            />
          </dl>
        </section>
      )}
      <section className="panel">
        <h3>Dados do aluno</h3>
        <dl className="detail-grid">
          <Detail label="Telefone do aluno" value={user.phone} />
          <Detail label="Data de nascimento" value={birthDate.format(new Date(student.birthDate))} />
        </dl>
      </section>
      <section className="panel">
        <h3>Dados escolares</h3>
        <dl className="detail-grid">
          <Detail label="Escola" value={student.schoolName} />
          <Detail
            label="Tipo de escola"
            value={student.schoolType ? schoolTypes[student.schoolType] : "Não informado"}
          />
          <Detail label="Escolaridade" value={educationLevels[student.educationLevel]} />
          <Detail label="Situação escolar" value={schoolSituations[student.schoolSituation]} />
        </dl>
      </section>
      <section className="panel">
        <h3>Contato de emergência</h3>
        <dl className="detail-grid">
          <Detail label="Nome" value={contact.name} />
          <Detail label="Parentesco" value={contact.relationship} />
          <Detail label="Telefone de emergência" value={contact.phone} />
          <Detail label="Responsável legal" value={contact.isGuardian ? "Sim" : "Não"} />
        </dl>
      </section>
      {student.approvalStatus === "PENDING" && (
        <div className="drawer-actions decision-actions">
          <button type="button" className="reject" onClick={() => onDecide("reject", data)}>
            Rejeitar
          </button>
          <button type="button" onClick={() => onDecide("request-correction", data)}>
            Solicitar correção
          </button>
          <button type="button" className="primary" onClick={() => onDecide("approve", data)}>
            Aprovar
          </button>
        </div>
      )}
    </>
  );
}

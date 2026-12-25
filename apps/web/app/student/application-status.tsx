import Link from "next/link";
import { statuses } from "../student-applications/filters";
import { correctionFields, type CorrectionField } from "../student-applications/decision";

const descriptions = {
  PENDING: {
    title: "Sua inscrição está em análise",
    description: "Recebemos seus dados. Aguarde a avaliação da coordenação e acompanhe o resultado por aqui.",
  },
  CORRECTION_REQUESTED: {
    title: "Você precisa corrigir alguns dados",
    description: "A coordenação solicitou a revisão dos campos indicados abaixo.",
  },
  CORRECTION_EXPIRED: {
    title: "O prazo de correção terminou",
    description: "Entre em contato com a coordenação para receber orientações sobre sua inscrição.",
  },
  REJECTED: {
    title: "Sua candidatura não foi aprovada",
    description: "A coordenação concluiu a análise da sua inscrição.",
  },
  APPROVED: {
    title: "Bem-vindo ao Trilha!",
    description: "Sua candidatura foi aprovada. Sua conta está pronta para acessar a plataforma.",
  },
} as const;

type ApplicationStatus = keyof typeof descriptions;

export type MyApplication = {
  approvalStatus: Exclude<ApplicationStatus, "CORRECTION_EXPIRED">;
  status: ApplicationStatus;
  rejectionReason: string | null;
  correction: {
    fields: CorrectionField[];
    reason: string | null;
    requestedAt: string;
    expiresAt: string;
    completedAt: string | null;
  } | null;
};

const dateFormat = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Recife",
});

export function ApplicationStatus({ application }: { application: MyApplication }) {
  if (!Object.hasOwn(descriptions, application.status)) {
    return <p className="notice error" role="alert">Não foi possível identificar o status da sua candidatura.</p>;
  }

  const { status, correction, rejectionReason } = application;
  const { title, description } = descriptions[status];
  const [label, tone] = statuses[status];
  const showCorrection = (status === "CORRECTION_REQUESTED" || status === "CORRECTION_EXPIRED")
    && correction && !correction.completedAt;

  return (
    <div className="student-status">
      <span className={`pill ${tone}`}>{label}</span>
      <h2>{title}</h2>
      <p>{description}</p>

      {status === "PENDING" && correction?.completedAt && (
        <p className="notice" role="status">Seus dados corrigidos foram enviados para uma nova análise.</p>
      )}

      {status === "REJECTED" && (
        <section className="student-status-details">
          <h3>Motivo da rejeição</h3>
          <p>{rejectionReason ?? "Motivo não informado."}</p>
        </section>
      )}

      {showCorrection && (
        <section className="student-status-details">
          <h3>Motivo da solicitação</h3>
          <p>{correction.reason ?? "Motivo não informado."}</p>
          <h3>Campos a corrigir</h3>
          <ul>
            {correction.fields.map((field) => <li key={field}>{correctionFields[field]}</li>)}
          </ul>
          <dl className="detail-grid">
            <div><dt>Solicitado em</dt><dd>{dateFormat.format(new Date(correction.requestedAt))}</dd></div>
            <div><dt>Prazo de correção</dt><dd>{dateFormat.format(new Date(correction.expiresAt))}</dd></div>
          </dl>
          {status === "CORRECTION_REQUESTED" && (
            <Link className="student-correction-link primary" href="/student/correction" prefetch={false}>
              Corrigir meus dados
            </Link>
          )}
        </section>
      )}
    </div>
  );
}

import { Suspense, use, useActionState, useState } from "react";
import { getInvitation, reissueInvitation, type InvitationDetailsData } from "./actions";
import { Drawer } from "./drawer";
import { statuses } from "./filters";
import { InvitationLink } from "./invitation-link";

type DetailsRequest = ReturnType<typeof getInvitation>;
type ReissueResult = Awaited<ReturnType<typeof reissueInvitation>>;

const date = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Recife",
});

const invitationStatuses = {
  AWAITING_SUBMISSION: statuses.AWAITING_SUBMISSION,
  EXPIRED: statuses.INVITATION_EXPIRED,
  REVOKED: statuses.INVITATION_REVOKED,
  USED: ["Convite utilizado", "neutral"],
} as const;

export function InvitationDetails({
  invitationId,
  email,
  onChanged,
}: {
  invitationId: string;
  email: string;
  onChanged: () => void;
}) {
  const [request, setRequest] = useState<DetailsRequest | null>(null);
  function open() {
    setRequest(getInvitation(invitationId));
  }

  return (
    <>
      <button className="view-details" type="button" aria-haspopup="dialog" onClick={open}>
        Ver detalhes<span className="sr-only"> de {email}</span>
      </button>
      {request && (
        <InvitationDrawer
          invitationId={invitationId}
          request={request}
          retry={open}
          onClose={() => setRequest(null)}
          onChanged={onChanged}
        />
      )}
    </>
  );
}

function InvitationDrawer({
  invitationId,
  request,
  retry,
  onClose,
  onChanged,
}: {
  invitationId: string;
  request: DetailsRequest;
  retry: () => void;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [result, submit, pending] = useActionState(
    (_previous: ReissueResult | null) => reissueInvitation(invitationId),
    null,
  );

  function close() {
    onClose();
    if (result?.refresh) onChanged();
  }

  return (
    <Drawer title="Detalhes do convite" busy={pending} onClose={close}>
      <Suspense fallback={<p role="status">Carregando convite…</p>}>
        <InvitationContent request={request} retry={retry} result={result} submit={submit} pending={pending} />
      </Suspense>
    </Drawer>
  );
}

function InvitationContent({
  request,
  retry,
  result,
  submit,
  pending,
}: {
  request: DetailsRequest;
  retry: () => void;
  result: ReissueResult | null;
  submit: () => void;
  pending: boolean;
}) {
  const { data, error } = use(request);
  const [confirming, setConfirming] = useState(false);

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

  if (result?.invitation) {
    return (
      <section className="panel invitation-form">
        <h3>Convite reemitido</h3>
        <p role="status">O link anterior foi invalidado. Compartilhe o novo link com o aluno.</p>
        <p>{data.email}</p>
        <p>{data.phone}</p>
        <InvitationLink invitation={result.invitation} />
      </section>
    );
  }

  return (
    <>
      <InvitationSummary data={data} />
      {data.status === "AWAITING_SUBMISSION" && data.linkStatus === "AVAILABLE" && data.token ? (
        <section className="panel invitation-form">
          <h3>Link para criação da conta</h3>
          <InvitationLink invitation={{ token: data.token, expiresAt: data.expiresAt }} />
        </section>
      ) : data.status === "AWAITING_SUBMISSION" && data.linkStatus === "UNRECOVERABLE" ? (
        <section className="panel invitation-form">
          <h3>Link indisponível</h3>
          <p>
            O link original deste convite não pode ser recuperado. É possível gerar um novo convite para os mesmos
            contatos.
          </p>
          {result?.error && (
            <p className="notice error" role="alert">
              {result.error}
            </p>
          )}
          {!result?.refresh &&
            (confirming ? (
              <form className="invitation-form" action={submit}>
                <p className="notice">Ao reemitir, o link anterior perderá a validade. Deseja continuar?</p>
                <div className="drawer-actions">
                  <button type="button" disabled={pending} onClick={() => setConfirming(false)}>
                    Cancelar
                  </button>
                  <button className="primary" disabled={pending}>
                    {pending ? "Reemitindo…" : "Confirmar reemissão"}
                  </button>
                </div>
              </form>
            ) : (
              <button type="button" onClick={() => setConfirming(true)}>
                Reemitir convite
              </button>
            ))}
        </section>
      ) : (
        <p className="notice">O convite não está mais aberto. O link de criação da conta não está disponível.</p>
      )}
    </>
  );
}

function InvitationSummary({ data }: { data: InvitationDetailsData }) {
  const [label, tone] = invitationStatuses[data.status];
  return (
    <section className="panel">
      <span className={"pill " + tone}>{label}</span>
      <h3>{data.email}</h3>
      <dl className="detail-grid">
        <div>
          <dt>Telefone do aluno</dt>
          <dd>{data.phone}</dd>
        </div>
        <div>
          <dt>Convite criado em</dt>
          <dd>{date.format(new Date(data.createdAt))}</dd>
        </div>
        <div>
          <dt>Validade do convite</dt>
          <dd>{date.format(new Date(data.expiresAt))}</dd>
        </div>
      </dl>
    </section>
  );
}

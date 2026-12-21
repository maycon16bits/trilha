import { Suspense, use, useActionState, useState } from "react";
import { getInvitation, reissueInvitation, revokeInvitation, type InvitationDetailsData } from "./actions";
import { Drawer } from "./drawer";
import { statuses } from "./filters";
import { InvitationLink } from "./invitation-link";

type DetailsRequest = ReturnType<typeof getInvitation>;
type InvitationAction = "reissue" | "revoke";
type MutationResult =
  | ({ action: "reissue" } & Awaited<ReturnType<typeof reissueInvitation>>)
  | ({ action: "revoke" } & Awaited<ReturnType<typeof revokeInvitation>>);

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
    async (_previous: MutationResult | null, action: InvitationAction): Promise<MutationResult> =>
      action === "reissue"
        ? { action, ...(await reissueInvitation(invitationId)) }
        : { action, ...(await revokeInvitation(invitationId)) },
    null,
  );

  function close() {
    onClose();
    // Se o convite sair do filtro atual, a confirmação permanece visível até fechar o painel.
    if (result?.refresh) onChanged();
  }

  return (
    <Drawer title="Detalhes do convite" busy={pending} onClose={close}>
      <Suspense fallback={<p role="status">Carregando convite…</p>}>
        <InvitationContent
          request={request}
          retry={retry}
          result={result}
          submit={submit}
          pending={pending}
          close={close}
        />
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
  close,
}: {
  request: DetailsRequest;
  retry: () => void;
  result: MutationResult | null;
  submit: (action: InvitationAction) => void;
  pending: boolean;
  close: () => void;
}) {
  const { data, error } = use(request);
  const [confirming, setConfirming] = useState<InvitationAction | null>(null);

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

  if (result?.action === "reissue" && result.invitation) {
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

  if (result?.action === "revoke" && "revoked" in result) {
    return (
      <>
        <InvitationSummary data={{ ...data, status: "REVOKED", linkStatus: "CLOSED", token: null }} />
        <section className="panel invitation-form">
          <h3>Convite cancelado</h3>
          <p role="status">O link anterior foi invalidado. Nenhum novo convite foi gerado.</p>
          <p>Use a opção Novo convite na lista para gerar um link com os dados corrigidos.</p>
          <div className="drawer-actions">
            <button className="primary" type="button" onClick={close}>
              Concluir
            </button>
          </div>
        </section>
      </>
    );
  }

  if (result?.refresh && "error" in result && result.error) {
    return (
      <section className="panel invitation-form">
        <p className="notice error" role="alert">
          {result.error}
        </p>
        <button type="button" onClick={close}>
          Fechar e atualizar lista
        </button>
      </section>
    );
  }

  const open = data.status === "AWAITING_SUBMISSION";
  const linkAvailable = data.linkStatus === "AVAILABLE" && data.token;
  const canReissue = data.linkStatus === "UNRECOVERABLE";

  return (
    <>
      <InvitationSummary data={data} />
      {open ? (
        <>
          {!pending && linkAvailable && (
            <section className="panel invitation-form">
              <h3>Link para criação da conta</h3>
              <InvitationLink invitation={{ token: linkAvailable, expiresAt: data.expiresAt }} />
            </section>
          )}
          {canReissue && (
            <section className="panel invitation-form">
              <h3>Link indisponível</h3>
              <p>
                O link original não pode ser recuperado. Você pode reemitir para os mesmos contatos ou cancelar o
                convite para criar outro com dados corrigidos.
              </p>
            </section>
          )}
          <section className="panel invitation-form">
            <h3>Gerenciar convite</h3>
            {confirming ? (
              <form className="invitation-form" action={() => submit(confirming)}>
                <p className="notice">
                  {confirming === "revoke"
                    ? "O link será invalidado definitivamente. Nenhum outro convite será criado automaticamente. Deseja continuar?"
                    : "Ao reemitir, o link anterior perderá a validade. Deseja continuar?"}
                </p>
                <div className="drawer-actions">
                  <button type="button" disabled={pending} onClick={() => setConfirming(null)}>
                    Voltar
                  </button>
                  <button className={confirming === "revoke" ? "confirm-rejection" : "primary"} disabled={pending}>
                    {confirming === "revoke"
                      ? pending
                        ? "Cancelando…"
                        : "Confirmar cancelamento"
                      : pending
                        ? "Reemitindo…"
                        : "Confirmar reemissão"}
                  </button>
                </div>
              </form>
            ) : (
              <div className="drawer-actions">
                {canReissue && (
                  <button type="button" onClick={() => setConfirming("reissue")}>
                    Reemitir convite
                  </button>
                )}
                <button type="button" className="reject" onClick={() => setConfirming("revoke")}>
                  Cancelar convite
                </button>
              </div>
            )}
          </section>
          {result && "error" in result && result.error && (
            <p className="notice error" role="alert">
              {result.error}
            </p>
          )}
        </>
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

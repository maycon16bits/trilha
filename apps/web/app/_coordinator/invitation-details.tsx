import { Suspense, use, useActionState, useState } from "react";
import { getInvitation, reissueInvitation, revokeInvitation } from "./invitation-actions";
import { Drawer } from "./drawer";
import { invitationTargets, teacherStatuses, type InvitationDetailsData, type InvitationKind } from "./invitations";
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

const studentStatuses = {
  OPEN: ["Convite enviado", "invite"],
  EXPIRED: ["Convite expirado", "neutral"],
  REVOKED: ["Convite revogado", "neutral"],
  USED: ["Convite utilizado", "neutral"],
} as const;

export function InvitationDetails({
  kind,
  invitationId,
  email,
  onChanged,
}: {
  kind: InvitationKind;
  invitationId: string;
  email: string;
  onChanged: (action: InvitationAction) => void;
}) {
  const [request, setRequest] = useState<DetailsRequest | null>(null);
  function open() {
    setRequest(getInvitation(kind, invitationId));
  }

  return (
    <>
      <button className="view-details" type="button" aria-haspopup="dialog" onClick={open}>
        Ver detalhes<span className="sr-only"> de {email}</span>
      </button>
      {request && (
        <InvitationDrawer
          kind={kind}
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
  kind,
  invitationId,
  request,
  retry,
  onClose,
  onChanged,
}: {
  kind: InvitationKind;
  invitationId: string;
  request: DetailsRequest;
  retry: () => void;
  onClose: () => void;
  onChanged: (action: InvitationAction) => void;
}) {
  const [result, submit, pending] = useActionState(
    async (_previous: MutationResult | null, action: InvitationAction): Promise<MutationResult> =>
      action === "reissue"
        ? { action, ...(await reissueInvitation(kind, invitationId)) }
        : { action, ...(await revokeInvitation(kind, invitationId)) },
    null,
  );

  function close() {
    onClose();
    // Se o convite sair do filtro atual, a confirmação permanece visível até fechar o painel.
    if (result?.refresh) onChanged(result.action);
  }

  return (
    <Drawer title="Detalhes do convite" busy={pending} onClose={close}>
      <Suspense fallback={<p role="status">Carregando convite…</p>}>
        <InvitationContent
          kind={kind}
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
  kind,
  request,
  retry,
  result,
  submit,
  pending,
  close,
}: {
  kind: InvitationKind;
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
        <p role="status">O link anterior foi invalidado. Compartilhe o novo link com o {invitationTargets[kind].recipient}.</p>
        <p>{data.email}</p>
        <p>{data.phone}</p>
        <InvitationLink kind={kind} invitation={result.invitation} onClose={close} />
      </section>
    );
  }

  if (result?.action === "revoke" && "revoked" in result) {
    return (
      <>
        <InvitationSummary kind={kind} data={{ ...data, status: "REVOKED", linkStatus: "CLOSED", token: null }} />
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

  const open = data.status === "OPEN";
  const linkAvailable = data.linkStatus === "AVAILABLE" && data.token;
  const canReissue = data.linkStatus === "UNRECOVERABLE";

  return (
    <>
      <InvitationSummary kind={kind} data={data} />
      {open ? (
        <>
          {!pending && linkAvailable && (
            <section className="panel invitation-form">
              <h3>{kind === "teacher" ? "Link do convite docente" : "Link para criação da conta"}</h3>
              <InvitationLink kind={kind} invitation={{ token: linkAvailable, expiresAt: data.expiresAt }} />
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
        <p className="notice">
          {data.status === "USED"
            ? "Este convite já foi usado para criar uma conta."
            : "Este link perdeu a validade. Se necessário, crie um novo convite."}
        </p>
      )}
    </>
  );
}

function InvitationSummary({ kind, data }: { kind: InvitationKind; data: InvitationDetailsData }) {
  const [label, tone] = (kind === "teacher" ? teacherStatuses : studentStatuses)[data.status];
  return (
    <section className="panel">
      <span className={"pill " + tone}>{label}</span>
      <h3>{data.email}</h3>
      <dl className="detail-grid">
        <div>
          <dt>Telefone do {invitationTargets[kind].recipient}</dt>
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

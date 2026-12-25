import { useActionState, useState } from "react";
import { createInvitation } from "./invitation-actions";
import { invitationTargets, type InvitationKind } from "./invitations";
import { Drawer } from "./drawer";
import { InvitationLink } from "./invitation-link";

type Props = { kind: InvitationKind; disabled: boolean; onCreated: () => void };

export function NewInvitation({ kind, disabled, onCreated }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button className="primary" type="button" aria-haspopup="dialog" disabled={disabled} onClick={() => setOpen(true)}>
        + Novo convite
      </button>
      {open && <InvitationForm kind={kind} onClose={() => setOpen(false)} onCreated={onCreated} />}
    </>
  );
}

function InvitationForm({ kind, onClose, onCreated }: Omit<Props, "disabled"> & { onClose: () => void }) {
  const { recipient } = invitationTargets[kind];
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [result, submit, pending] = useActionState(
    (_previous: Awaited<ReturnType<typeof createInvitation>> | null, form: FormData) => createInvitation(kind, form),
    null,
  );

  function close() {
    onClose();
    if (result?.invitation) onCreated();
  }

  const title = kind === "teacher" ? "Convidar professor" : "Novo convite";
  return (
    <Drawer title={result?.invitation ? "Convite criado" : title} busy={pending} onClose={close}>
      {result?.invitation ? (
        <section className="panel invitation-form">
          <h3>{result.invitation.email}</h3>
          <p>{result.invitation.phone}</p>
          <InvitationLink kind={kind} invitation={result.invitation} showOpenLink onClose={close} />
        </section>
      ) : (
        <form action={submit} className="panel invitation-form">
          <h3>Dados do {recipient}</h3>
          <p>Confira os dados antes de gerar o link. O {recipient} usará esses contatos no cadastro.</p>
          <label>
            E-mail do {recipient}
            <input
              name="email"
              type="email"
              placeholder="nome@exemplo.com"
              autoComplete="off"
              required
              maxLength={254}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              readOnly={pending}
            />
          </label>
          <label>
            Telefone com DDD
            <input
              name="phone"
              type="tel"
              autoComplete="off"
              required
              placeholder="(81) 99999-9999"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              readOnly={pending}
            />
          </label>
          {result?.error && (
            <p className="notice error" role="alert">
              {result.error}
            </p>
          )}
          <div className="drawer-actions">
            <button type="button" disabled={pending} onClick={close}>
              Cancelar
            </button>
            <button className="primary" disabled={pending}>
              {pending ? "Gerando…" : "Gerar link de convite"}
            </button>
          </div>
        </form>
      )}
    </Drawer>
  );
}

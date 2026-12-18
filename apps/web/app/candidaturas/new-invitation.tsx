import { useActionState, useRef, useState } from "react";
import { createInvitation } from "./actions";
import { Drawer } from "./drawer";

type Props = { disabled: boolean; onCreated: () => void };

export function NewInvitation({ disabled, onCreated }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button className="primary" type="button" disabled={disabled} onClick={() => setOpen(true)}>
        + Novo convite
      </button>
      {open && <InvitationForm onClose={() => setOpen(false)} onCreated={onCreated} />}
    </>
  );
}

function InvitationForm({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [result, submit, pending] = useActionState(
    (_previous: Awaited<ReturnType<typeof createInvitation>> | null, form: FormData) => createInvitation(form),
    null,
  );

  function close() {
    onClose();
    if (result?.invitation) onCreated();
  }

  return (
    <Drawer title={result?.invitation ? "Convite criado" : "Novo convite"} busy={pending} onClose={close}>
      {result?.invitation ? (
        <InvitationLink invitation={result.invitation} onClose={close} />
      ) : (
        <form action={submit} className="panel invitation-form">
          <h3>Dados do aluno</h3>
          <p>Confira os dados antes de gerar o link. O aluno usará esses contatos no cadastro.</p>
          <label>
            E-mail do aluno
            <input
              name="email"
              type="email"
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

type Invitation = NonNullable<Awaited<ReturnType<typeof createInvitation>>["invitation"]>;

function InvitationLink({ invitation, onClose }: { invitation: Invitation; onClose: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState("");
  const link = window.location.origin + "/convite#token=" + encodeURIComponent(invitation.token);
  const expiration = new Date(invitation.expiresAt).toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Recife",
  });

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setMessage("Link copiado.");
    } catch {
      input.current?.select();
      setMessage("Link selecionado. Use a opção de copiar do seu dispositivo.");
    }
  }

  return (
    <section className="panel invitation-form">
      <h3>{invitation.email}</h3>
      <p>{invitation.phone}</p>
      <p>Convite de uso único, válido até {expiration} (horário de Recife).</p>
      <label>
        Link de convite
        <input ref={input} readOnly value={link} onFocus={(event) => event.target.select()} />
      </label>
      <p>Copie o link antes de fechar. Ele só fica disponível nesta tela.</p>
      <div className="drawer-actions">
        <button type="button" onClick={onClose}>
          Concluir
        </button>
        <button type="button" className="primary" onClick={copy}>
          Copiar link
        </button>
      </div>
      {message && <p role="status">{message}</p>}
    </section>
  );
}

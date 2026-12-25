import { useRef, useState } from "react";
import { invitationTargets, type InvitationKind } from "./invitations";

type InvitationLinkProps = {
  kind: InvitationKind;
  invitation: { token: string; expiresAt: string };
  showOpenLink?: boolean;
  onClose?: () => void;
};

export function InvitationLink({ kind, invitation, showOpenLink = false, onClose }: InvitationLinkProps) {
  const input = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState("");
  const link = window.location.origin + invitationTargets[kind].path + "#token=" + encodeURIComponent(invitation.token);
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
      input.current?.focus();
      input.current?.select();
      setMessage("Não foi possível copiar automaticamente. Copie o link selecionado.");
    }
  }

  return (
    <>
      <p>Convite de uso único, válido até {expiration} (horário de Recife).</p>
      <label>
        Link de convite
        <input ref={input} readOnly value={link} onFocus={(event) => event.target.select()} />
      </label>
      <p>
        Compartilhe o link apenas com o {invitationTargets[kind].recipient}. Enquanto o convite estiver aberto,
        você poderá copiar o link novamente nos detalhes.
      </p>
      <div className="drawer-actions">
        {onClose && (
          <button type="button" onClick={onClose}>
            Concluir
          </button>
        )}
        {showOpenLink && (
          <a href={link} target="_blank" rel="noopener noreferrer">
            Abrir link
          </a>
        )}
        <button type="button" className="primary" onClick={copy}>
          Copiar link
        </button>
      </div>
      {message && <p role="status">{message}</p>}
    </>
  );
}

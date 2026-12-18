import { useRef, useState } from "react";

type InvitationLinkProps = {
  invitation: { token: string; expiresAt: string };
  onClose?: () => void;
};

export function InvitationLink({ invitation, onClose }: InvitationLinkProps) {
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
      <p>Você pode voltar aos detalhes do convite para copiar o mesmo link enquanto ele estiver aberto.</p>
      <div className="drawer-actions">
        {onClose && (
          <button type="button" onClick={onClose}>
            Concluir
          </button>
        )}
        <a href={link} target="_blank" rel="noopener noreferrer">
          Abrir link
        </a>
        <button type="button" className="primary" onClick={copy}>
          Copiar link
        </button>
      </div>
      {message && <p role="status">{message}</p>}
    </>
  );
}

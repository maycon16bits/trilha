import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import type { InvitationKind } from "../_coordinator/invitations";
import { getInvitationContacts, type InvitationContacts } from "./actions";

export type InvitationData = { token: string; email: string; phone: string };

type ReaderProps = {
  kind: InvitationKind;
  children: (invitation: InvitationData) => ReactNode;
};

function subscribeToFragment(callback: () => void) {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}

function readInvitationToken() {
  const tokens = new URLSearchParams(window.location.hash.slice(1)).getAll("token");
  return tokens.length === 1 && tokens[0].length <= 256 ? tokens[0] : "";
}

export function InvitationReader({ kind, children }: ReaderProps) {
  // O fragmento não é enviado ao servidor em uma requisição GET.
  const token = useSyncExternalStore(subscribeToFragment, readInvitationToken, () => null);

  if (token === null) return <p role="status" className="notice">Carregando convite…</p>;
  if (!token) return <UnavailableInvitation kind={kind} message="Abra o link de convite enviado pela coordenação." />;

  return <InvitationDetails key={token} token={token} kind={kind}>{children}</InvitationDetails>;
}

function InvitationDetails({ token, kind, children }: ReaderProps & { token: string }) {
  const [contacts, setContacts] = useState<InvitationContacts | null>(null);
  const request = useRef<Promise<InvitationContacts> | null>(null);

  useEffect(() => {
    if (contacts) return;
    let active = true;
    request.current ??= getInvitationContacts(kind, token);
    request.current.then(
      (result) => { if (active) setContacts(result); },
      () => { if (active) setContacts({ status: "error" }); },
    );
    return () => { active = false; };
  }, [kind, token, contacts]);

  function retry() {
    request.current = null;
    setContacts(null);
  }

  if (!contacts) return <p role="status" className="notice">Carregando convite…</p>;
  if (contacts.status === "unavailable") {
    const message = kind === "teacher"
      ? "O link pode estar incorreto, expirado, cancelado ou já ter sido usado. Se você já criou sua conta, entre com o e-mail do convite. Caso contrário, solicite um novo link à coordenação."
      : "Este convite não está disponível. Solicite um novo link à coordenação.";
    return <UnavailableInvitation kind={kind} message={message} />;
  }
  if (contacts.status !== "ready") {
    return (
      <section className="panel student-panel">
        <h2>Não foi possível carregar os contatos</h2>
        <p className="notice error" role="alert">
          {contacts.status === "rate-limited"
            ? "Muitas tentativas. Aguarde um minuto e tente novamente."
            : "Confira sua conexão e tente novamente."}
        </p>
        <div className="student-panel-actions">
          <button type="button" onClick={retry}>Tentar novamente</button>
        </div>
      </section>
    );
  }

  return children({ token, email: contacts.email, phone: contacts.phone });
}

export function UnavailableInvitation({ kind, message }: { kind: InvitationKind; message: string }) {
  return (
    <section className="panel student-panel">
      <h2>Convite indisponível</h2>
      <p className="notice error" role="alert">{message}</p>
      <Link className="registration-login-link" href={kind === "teacher" ? "/?area=professor" : "/?area=aluno"}>
        {kind === "teacher" ? "Ir para o login docente" : "Ir para o login"}
      </Link>
    </section>
  );
}


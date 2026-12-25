"use server";

import { coordinatorRequest, validId } from "./request";
import { invitationTargets, type InvitationDetailsData, type InvitationKind } from "./invitations";
import { readInvitationSummary } from "./read-invitation";

const rateLimitMessage = "Muitas tentativas. Aguarde um minuto e tente novamente.";

// As ações só encaminham requisições para as duas rotas da coordenação.
function endpoint(kind: InvitationKind) {
  if (kind === "teacher") return "/teacher-invitations";
  if (kind === "student") return "/invitations";
  throw new Error("Tipo de convite inválido");
}

export async function createInvitation(kind: InvitationKind, form: FormData) {
  const path = endpoint(kind);
  const email = String(form.get("email") ?? "").trim();
  const phone = String(form.get("phone") ?? "").trim();
  if (!email || !phone) return { error: "Informe o e-mail e o telefone do " + invitationTargets[kind].recipient + "." };
  if (!/^[+() .0-9-]+$/.test(phone) || !/^(?:55)?[1-9]{2}9?\d{8}$/.test(phone.replace(/\D/g, ""))) {
    return { error: "Confira o telefone e inclua o DDD." };
  }

  const response = await coordinatorRequest(path, {
    method: "POST",
    body: JSON.stringify({ email, phone }),
  });
  if (response?.status === 429) return { error: rateLimitMessage };
  const data: { token?: string; expiresAt?: string; error?: { code?: string } } | null | undefined = await response
    ?.json()
    .catch(() => null);
  if (response?.status === 409) {
    const existingAccount = data?.error?.code === "USER_EMAIL_ALREADY_EXISTS";
    return {
      error: existingAccount
        ? "Já existe uma conta para este e-mail."
        : "Já existe um convite aberto para este e-mail.",
    };
  }
  if (response?.status === 403) return { error: "Sua conta não tem permissão para criar convites." };
  if (response?.status === 400) return { error: "Confira o e-mail e o telefone informados." };
  if (!response?.ok || !validInvitationLink(data)) {
    return { error: "Não foi possível confirmar a criação. Consulte a lista de convites antes de tentar novamente." };
  }

  return { invitation: { email, phone, token: data.token, expiresAt: data.expiresAt } };
}

type InvitationLinkData = { token: string; expiresAt: string };

function validInvitationLink(data: { token?: unknown; expiresAt?: unknown } | null | undefined): data is InvitationLinkData {
  return !!data && typeof data.token === "string" && data.token.length > 0 &&
    typeof data.expiresAt === "string" && Number.isFinite(Date.parse(data.expiresAt));
}

export async function getInvitation(
  kind: InvitationKind,
  invitationId: string,
): Promise<{ data?: InvitationDetailsData; error?: string }> {
  if (!validId(invitationId)) return { error: "Identificador de convite inválido." };

  const response = await coordinatorRequest(endpoint(kind) + "/" + invitationId);
  if (response?.status === 429) return { error: rateLimitMessage };
  if (response?.status === 403) return { error: "Sua conta não tem permissão para consultar convites." };
  if (response?.status === 404) return { error: "Convite não encontrado." };

  const data = response?.ok ? await response.json().catch(() => null) : null;
  const summary = readInvitationSummary(data, kind);
  if (
    !summary || summary.invitationId !== invitationId ||
    typeof data.phone !== "string" || !data.phone ||
    !["AVAILABLE", "UNRECOVERABLE", "CLOSED"].includes(data.linkStatus)
  ) return { error: "Não foi possível carregar os detalhes do convite." };

  const available = summary.status === "OPEN" && data.linkStatus === "AVAILABLE";
  if (available && !validInvitationLink(data)) return { error: "Não foi possível recuperar o link do convite." };

  return {
    data: {
      ...summary,
      phone: data.phone,
      linkStatus: summary.status === "OPEN" ? data.linkStatus : "CLOSED",
      token: available ? data.token : null,
    },
  };
}

export async function reissueInvitation(kind: InvitationKind, invitationId: string): Promise<{
  invitation?: InvitationLinkData;
  error?: string;
  refresh?: boolean;
}> {
  if (!validId(invitationId)) return { error: "Identificador de convite inválido." };
  const response = await coordinatorRequest(endpoint(kind) + "/" + invitationId + "/reissue", { method: "POST" });
  if (response?.status === 429) return { error: rateLimitMessage, refresh: true };
  if (response?.status === 403) return { error: "Sua conta não tem permissão para reemitir convites." };
  if (response?.status === 404 || response?.status === 409 || response?.status === 410) {
    return { error: "O convite não pode mais ser reemitido. Confira a situação atual na lista.", refresh: true };
  }
  const data: Partial<InvitationLinkData> | null = response?.ok ? await response.json().catch(() => null) : null;
  if (!validInvitationLink(data)) {
    return { error: "Não foi possível confirmar a reemissão. Consulte a lista antes de tentar novamente.", refresh: true };
  }
  return { invitation: { token: data.token, expiresAt: data.expiresAt }, refresh: true };
}

export async function revokeInvitation(kind: InvitationKind, invitationId: string): Promise<
  { revoked: true; refresh: true } | { error: string; refresh: true }
> {
  if (!validId(invitationId)) return { error: "Identificador de convite inválido.", refresh: true };

  const response = await coordinatorRequest(endpoint(kind) + "/" + invitationId + "/revoke", { method: "POST" });
  if (response?.status === 429) return { error: rateLimitMessage, refresh: true };
  if (response?.status === 403) return { error: "Sua conta não tem permissão para cancelar convites.", refresh: true };
  if (response?.status === 404 || response?.status === 409 || response?.status === 410) {
    return { error: "O convite não está mais aberto ou foi alterado. Consulte a situação atual na lista.", refresh: true };
  }
  const result = response?.ok ? await response.json().catch(() => null) : null;
  if (result?.invitationId !== invitationId || result.status !== "REVOKED") {
    return { error: "Não foi possível confirmar o cancelamento. Consulte a situação atual antes de tentar novamente.", refresh: true };
  }
  return { revoked: true, refresh: true };
}

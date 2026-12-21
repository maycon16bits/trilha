"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { apiRequest, sessionCookie } from "../api";
import { correctionFields, decisions, type CorrectionField, type Decision, type DecisionResult } from "./decision";

async function coordinatorRequest(path: string, options: RequestInit = {}) {
  const token = (await cookies()).get(sessionCookie)?.value;
  if (!token) redirect("/?sessao=invalida");

  const response = await apiRequest(path, {
    ...options,
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
  });
  if (response?.status === 401) redirect("/?sessao=invalida");
  return response;
}

export async function createInvitation(form: FormData) {
  const email = String(form.get("email") ?? "").trim();
  const phone = String(form.get("phone") ?? "").trim();
  if (!email || !phone) return { error: "Informe o e-mail e o telefone do aluno." };
  if (!/^[+() .0-9-]+$/.test(phone) || !/^(?:55)?[1-9]{2}9?\d{8}$/.test(phone.replace(/\D/g, ""))) {
    return { error: "Confira o telefone e inclua o DDD." };
  }

  const response = await coordinatorRequest("/invitations", {
    method: "POST",
    body: JSON.stringify({ email, phone }),
  });
  const data: { token?: string; expiresAt?: string; error?: { code?: string } } | null = await response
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
  if (!response?.ok || !data?.token || !data.expiresAt || Number.isNaN(Date.parse(data.expiresAt))) {
    return { error: "Não foi possível confirmar a criação. Consulte a lista de convites antes de tentar novamente." };
  }

  return { invitation: { email, phone, token: data.token, expiresAt: data.expiresAt } };
}

export type ApplicationData = {
  correction: {
    fields: CorrectionField[];
    reason: string | null;
    requestedAt: string;
    expiresAt: string;
    completedAt: string | null;
  } | null;
  user: { name: string; email: string; phone: string };
  student: {
    approvalStatus: "PENDING" | "CORRECTION_REQUESTED" | "APPROVED" | "REJECTED";
    birthDate: string;
    schoolName: string;
    schoolSituation: "STUDYING" | "FINISHED";
    schoolType: "PUBLIC" | "PRIVATE" | null;
    educationLevel:
      | "HIGH_SCHOOL_1"
      | "HIGH_SCHOOL_2"
      | "HIGH_SCHOOL_3"
      | "HIGH_SCHOOL_COMPLETED"
      | "HIGHER_ED_INCOMPLETE"
      | "HIGHER_ED_COMPLETED"
      | "OTHER";
    emergencyContact: { name: string; relationship: string; phone: string; isGuardian: boolean };
    rejectionReason: string | null;
    decidedAt: string | null;
  };
};

function validStudentId(studentId: string) {
  return typeof studentId === "string" && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(studentId);
}

export type InvitationDetailsData = {
  invitationId: string;
  email: string;
  phone: string;
  status: "AWAITING_SUBMISSION" | "USED" | "REVOKED" | "EXPIRED";
  createdAt: string;
  expiresAt: string;
  linkStatus: "AVAILABLE" | "UNRECOVERABLE" | "CLOSED";
  token: string | null;
};

type InvitationLinkData = { token: string; expiresAt: string };

function validInvitationLink(data: { token?: unknown; expiresAt?: unknown } | null): data is InvitationLinkData {
  return !!data && typeof data.token === "string" && data.token.length > 0 &&
    typeof data.expiresAt === "string" && Number.isFinite(Date.parse(data.expiresAt));
}

export async function getInvitation(invitationId: string): Promise<{ data?: InvitationDetailsData; error?: string }> {
  if (!validStudentId(invitationId)) return { error: "Identificador de convite inválido." };

  const response = await coordinatorRequest("/invitations/" + invitationId);
  if (response?.status === 403) return { error: "Sua conta não tem permissão para consultar convites." };
  if (response?.status === 404) return { error: "Convite não encontrado." };

  const data: InvitationDetailsData | null = response?.ok ? await response.json().catch(() => null) : null;
  if (
    !data || data.invitationId !== invitationId ||
    typeof data.email !== "string" || typeof data.phone !== "string" ||
    typeof data.createdAt !== "string" || typeof data.expiresAt !== "string" ||
    !Number.isFinite(Date.parse(data.createdAt)) || !Number.isFinite(Date.parse(data.expiresAt)) ||
    !["AWAITING_SUBMISSION", "USED", "REVOKED", "EXPIRED"].includes(data.status) ||
    !["AVAILABLE", "UNRECOVERABLE", "CLOSED"].includes(data.linkStatus)
  ) return { error: "Não foi possível carregar os detalhes do convite." };

  const available = data.status === "AWAITING_SUBMISSION" && data.linkStatus === "AVAILABLE";
  if (available && !validInvitationLink(data)) return { error: "Não foi possível recuperar o link do convite." };

  // O token só é enviado ao navegador da coordenação quando a API confirma que o convite está aberto.
  return { data: {
    invitationId: data.invitationId,
    email: data.email,
    phone: data.phone,
    status: data.status,
    createdAt: data.createdAt,
    expiresAt: data.expiresAt,
    linkStatus: data.linkStatus,
    token: available ? data.token : null,
  } };
}

export async function reissueInvitation(invitationId: string): Promise<{
  invitation?: InvitationLinkData;
  error?: string;
  refresh?: boolean;
}> {
  if (!validStudentId(invitationId)) return { error: "Identificador de convite inválido." };
  const response = await coordinatorRequest("/invitations/" + invitationId + "/reissue", { method: "POST" });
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

export async function revokeInvitation(invitationId: string): Promise<
  { revoked: true; refresh: true } | { error: string; refresh: true }
> {
  if (!validStudentId(invitationId)) return { error: "Identificador de convite inválido.", refresh: true };

  const response = await coordinatorRequest("/invitations/" + invitationId + "/revoke", { method: "POST" });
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

export async function getApplication(studentId: string) {
  if (!validStudentId(studentId)) {
    return { error: "Identificador de candidatura inválido." };
  }
  const response = await coordinatorRequest("/student-applications/" + studentId);
  if (response?.status === 403) return { error: "Sua conta não tem permissão para consultar candidaturas." };
  if (response?.status === 404) return { error: "Candidatura não encontrada." };

  const data: ApplicationData | null = response?.ok ? await response.json().catch(() => null) : null;
  if (!data?.user || !data.student?.emergencyContact) return { error: "Não foi possível carregar a candidatura." };
  return { data };
}

export async function decideApplication(
  studentId: string,
  decision: Decision,
  form: FormData,
): Promise<DecisionResult> {
  if (!validStudentId(studentId) || typeof decision !== "string" || !Object.hasOwn(decisions, decision)) {
    return { error: "Candidatura ou ação inválida." };
  }

  let body: string | undefined;
  if (decision !== "approve") {
    const reason = form.get("reason");
    if (typeof reason !== "string" || !reason.trim()) return { error: "Informe o motivo." };
    if (decision === "reject") {
      body = JSON.stringify({ reason: reason.trim() });
    } else {
      const fields = [...new Set(form.getAll("fields"))];
      if (
        !fields.length ||
        fields.some((field) => typeof field !== "string" || !Object.hasOwn(correctionFields, field))
      ) {
        return { error: "Selecione pelo menos um campo válido para correção." };
      }
      body = JSON.stringify({ fields, reason: reason.trim() });
    }
  }

  const response = await coordinatorRequest(`/student-applications/${studentId}/${decision}`, { method: "POST", body });
  if (response?.status === 400) return { error: "Confira os dados da solicitação." };
  if (response?.status === 403) return { error: "Sua conta não tem permissão para avaliar esta candidatura." };
  if (response?.status === 404) return { error: "Candidatura não encontrada.", refresh: true };
  if (response?.status === 409) return { error: "Esta candidatura já foi avaliada.", refresh: true };

  const result = response?.ok ? await response.json().catch(() => null) : null;
  const status = decisions[decision].status;
  if (result?.approvalStatus !== status || result.studentId !== studentId) {
    return {
      error: "Não foi possível confirmar a decisão. Confira o status antes de tentar novamente.",
      refresh: true,
    };
  }
  if (status === "CORRECTION_REQUESTED") {
    const { correctionRequestId, expiresAt } = result;
    if (!validStudentId(correctionRequestId) || typeof expiresAt !== "string" || Number.isNaN(Date.parse(expiresAt))) {
      return { error: "Não foi possível confirmar os dados da solicitação. Confira o status antes de tentar novamente.", refresh: true };
    }
    return { status, expiresAt };
  }
  return { status };
}

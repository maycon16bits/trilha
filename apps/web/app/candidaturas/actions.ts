"use server";

import { coordinatorRequest, validId } from "../_coordinator/request";
import { correctionFields, decisions, type CorrectionField, type Decision, type DecisionResult } from "./decision";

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

export async function getApplication(studentId: string) {
  if (!validId(studentId)) {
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
  if (!validId(studentId) || typeof decision !== "string" || !Object.hasOwn(decisions, decision)) {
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
    if (!validId(correctionRequestId) || typeof expiresAt !== "string" || Number.isNaN(Date.parse(expiresAt))) {
      return { error: "Não foi possível confirmar os dados da solicitação. Confira o status antes de tentar novamente.", refresh: true };
    }
    return { status, expiresAt };
  }
  return { status };
}

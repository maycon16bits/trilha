import type { InvitationKind, InvitationSummary } from "./invitations";
import { validId } from "./request";

// A fila de alunos chama de AWAITING_SUBMISSION o mesmo estado que o convite docente chama de OPEN.
// Projetar os campos explicitamente impede que telefone ou token entrem na listagem.
export function readInvitationSummary(input: unknown, kind: InvitationKind): InvitationSummary | null {
  if (!input || typeof input !== "object") return null;
  const { invitationId, email, status, createdAt, expiresAt } = input as Record<string, unknown>;
  const openStatus = kind === "student" ? "AWAITING_SUBMISSION" : "OPEN";
  if (
    !validId(invitationId) || typeof email !== "string" || !email ||
    typeof createdAt !== "string" || !Number.isFinite(Date.parse(createdAt)) ||
    typeof expiresAt !== "string" || !Number.isFinite(Date.parse(expiresAt))
  ) return null;

  const summary = { invitationId, email, createdAt, expiresAt };
  if (status === openStatus) return { ...summary, status: "OPEN" };
  if (status === "USED" || status === "EXPIRED" || status === "REVOKED") return { ...summary, status };
  return null;
}

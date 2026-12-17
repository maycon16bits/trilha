export const statuses = {
  AWAITING_SUBMISSION: ["Convite enviado", "invite"],
  INVITATION_EXPIRED: ["Convite expirado", "neutral"],
  INVITATION_REVOKED: ["Convite revogado", "neutral"],
  PENDING: ["Em análise", "pending"],
  CORRECTION_REQUESTED: ["Correção solicitada", "correction"],
  CORRECTION_EXPIRED: ["Correção expirada", "correction"],
  APPROVED: ["Aprovada", "approved"],
  REJECTED: ["Rejeitada", "rejected"],
} as const;

export type ApplicationFilters = { search: string; status: string; page: number };

export function applicationQuery({ search, status, page }: ApplicationFilters) {
  const params = new URLSearchParams({ page: String(page) });
  if (search) params.set("search", search);
  if (status) params.set("status", status);
  return params.toString();
}


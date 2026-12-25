export type InvitationKind = "student" | "teacher";

export const invitationTargets = {
  student: { recipient: "aluno", path: "/convite" },
  teacher: { recipient: "professor", path: "/convite/professor" },
} as const;

export const teacherStatuses = {
  OPEN: ["Em aberto", "invite"],
  USED: ["Aceito", "approved"],
  EXPIRED: ["Expirado", "pending"],
  REVOKED: ["Cancelado", "rejected"],
} as const;

export type InvitationStatus = keyof typeof teacherStatuses;

export type InvitationSummary = {
  invitationId: string;
  email: string;
  status: InvitationStatus;
  createdAt: string;
  expiresAt: string;
};

export type InvitationDetailsData = InvitationSummary & {
  phone: string;
  linkStatus: "AVAILABLE" | "UNRECOVERABLE" | "CLOSED";
  token: string | null;
};

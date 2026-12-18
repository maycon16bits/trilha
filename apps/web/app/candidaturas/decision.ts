export const decisions = {
  approve: { title: "Aprovar candidatura", confirm: "Confirmar aprovação", status: "APPROVED" },
  reject: { title: "Rejeitar candidatura", confirm: "Confirmar rejeição", status: "REJECTED" },
  "request-correction": {
    title: "Solicitar correção",
    confirm: "Solicitar correção",
    status: "CORRECTION_REQUESTED",
  },
} as const;

export type Decision = keyof typeof decisions;

export const correctionFields = {
  name: "Nome completo",
  birthDate: "Data de nascimento",
  educationLevel: "Escolaridade",
  schoolName: "Nome da escola",
  schoolSituation: "Situação escolar",
  schoolType: "Tipo de escola",
  "emergencyContact.name": "Nome do contato de emergência",
  "emergencyContact.relationship": "Parentesco",
  "emergencyContact.phone": "Telefone de emergência",
  "emergencyContact.isGuardian": "Responsável legal",
};

export type CorrectionField = keyof typeof correctionFields;

export type DecisionResult =
  | { error: string; refresh?: boolean }
  | { status: "APPROVED" | "REJECTED" }
  | { status: "CORRECTION_REQUESTED"; token: string; expiresAt: string };

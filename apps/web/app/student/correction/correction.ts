import { correctionFields, type CorrectionField } from "../../student-applications/decision";

export const educationLevels = {
  HIGH_SCHOOL_1: "1º ano do Ensino Médio",
  HIGH_SCHOOL_2: "2º ano do Ensino Médio",
  HIGH_SCHOOL_3: "3º ano do Ensino Médio",
  HIGH_SCHOOL_COMPLETED: "Ensino Médio completo",
  HIGHER_ED_INCOMPLETE: "Ensino Superior incompleto",
  HIGHER_ED_COMPLETED: "Ensino Superior completo",
  OTHER: "Outro",
};

export const schoolSituations = { STUDYING: "Cursando", FINISHED: "Concluído" };
export const schoolTypes = { PUBLIC: "Pública", PRIVATE: "Privada" };

export type CorrectionValue = string | boolean | null;

export type CorrectionFormData = {
  correctionRequestId: string;
  reason: string | null;
  expiresAt: string;
  fields: CorrectionField[];
  values: Partial<Record<CorrectionField, CorrectionValue>>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

export function isCorrectionField(field: unknown): field is CorrectionField {
  return typeof field === "string" && Object.hasOwn(correctionFields, field);
}

export function isCorrectionRequestId(value: unknown): value is string {
  return typeof value === "string" && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value);
}

function isFieldValue(field: CorrectionField, value: unknown): value is CorrectionValue {
  if (field === "emergencyContact.isGuardian") return typeof value === "boolean";
  if (field === "schoolType" && value === null) return true;
  if (typeof value !== "string") return false;
  if (field === "educationLevel") return Object.hasOwn(educationLevels, value);
  if (field === "schoolSituation") return Object.hasOwn(schoolSituations, value);
  if (field === "schoolType") return Object.hasOwn(schoolTypes, value);
  return true;
}

// A API devolve o contato aninhado, mas o envio usa chaves com ponto.
export function readCorrectionForm(data: unknown): CorrectionFormData | null {
  if (!isRecord(data)) return null;
  const { correctionRequestId, reason, expiresAt, fields, form } = data;
  if (
    !isCorrectionRequestId(correctionRequestId) ||
    (reason !== null && typeof reason !== "string") ||
    typeof expiresAt !== "string" || !Number.isFinite(Date.parse(expiresAt)) ||
    !Array.isArray(fields) || !fields.length || !fields.every(isCorrectionField) ||
    new Set(fields).size !== fields.length || !isRecord(form)
  ) return null;

  const values: CorrectionFormData["values"] = {};
  for (const field of fields) {
    const value = field.startsWith("emergencyContact.")
      ? isRecord(form.emergencyContact) ? form.emergencyContact[field.split(".")[1]] : undefined
      : form[field];
    if (!isFieldValue(field, value)) return null;
    values[field] = value;
  }
  return { correctionRequestId, reason, expiresAt, fields, values };
}

export function readCorrectionChanges(form: FormData): Partial<Record<CorrectionField, CorrectionValue>> | null {
  const changes: Partial<Record<CorrectionField, CorrectionValue>> = {};
  for (const [field, value] of form.entries()) {
    if (field === "correctionRequestId") continue;
    if (!isCorrectionField(field) || typeof value !== "string" || Object.hasOwn(changes, field)) return null;

    let parsed: CorrectionValue = value.trim();
    if (field === "emergencyContact.isGuardian") {
      if (value !== "true" && value !== "false") return null;
      parsed = value === "true";
    } else if (field === "schoolType" && value === "") {
      parsed = null;
    }
    if (!isFieldValue(field, parsed) || parsed === "") return null;
    changes[field] = parsed;
  }
  return Object.keys(changes).length ? changes : null;
}

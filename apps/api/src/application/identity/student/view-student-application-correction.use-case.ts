import { Inject, Service } from "typedi";
import { CORRECTION_ACCESS } from "../../tokens";
import { loadCorrection, type CorrectionAccess } from "./student-application-correction";

@Service()
export class ViewStudentApplicationCorrectionUseCase {
  constructor(@Inject(CORRECTION_ACCESS) private readonly access: CorrectionAccess) {}

  async execute({ userId }: { userId: string }) {
    const { request, user, student } = await loadCorrection(this.access, userId);

    const fields = new Set(request.fields);
    const contact = student.emergencyContact.toJSON();
    const emergencyContact = Object.fromEntries(
      Object.entries(contact).filter(([key]) => request.fields.some((field) => field === "emergencyContact." + key)),
    );

    return {
      correctionRequestId: request.id.toString(),
      reason: request.reason,
      requestedAt: request.createdAt,
      fields: request.fields,
      expiresAt: request.expiresAt,
      form: {
        ...(fields.has("name") && { name: user.name }),
        ...(fields.has("birthDate") && { birthDate: student.birthDate.toISOString().slice(0, 10) }),
        ...(fields.has("educationLevel") && { educationLevel: student.educationLevel }),
        ...(fields.has("schoolName") && { schoolName: student.schoolName }),
        ...(fields.has("schoolSituation") && { schoolSituation: student.schoolSituation }),
        ...(fields.has("schoolType") && { schoolType: student.schoolType }),
        ...(Object.keys(emergencyContact).length && { emergencyContact }),
      },
    };
  }
}

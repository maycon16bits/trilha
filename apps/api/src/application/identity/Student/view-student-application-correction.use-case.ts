import { Inject, Service } from "typedi";
import { CORRECTION_ACCESS } from "../../tokens";
import { loadCorrection, type CorrectionAccess } from "./student-application-correction";

@Service()
export class ViewStudentApplicationCorrectionUseCase {
  constructor(@Inject(CORRECTION_ACCESS) private readonly access: CorrectionAccess) {}

  async execute({ token }: { token: string }) {
    const { request, user, student } = await loadCorrection(this.access, token);

    return {
      fields: request.fields,
      expiresAt: request.expiresAt,
      form: {
        name: user.name,
        birthDate: student.birthDate.toISOString().slice(0, 10),
        educationLevel: student.educationLevel,
        schoolName: student.schoolName,
        schoolSituation: student.schoolSituation,
        schoolType: student.schoolType,
        emergencyContact: student.emergencyContact.toJSON(),
      },
    };
  }
}

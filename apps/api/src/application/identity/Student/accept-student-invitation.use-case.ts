import { Inject, Service } from "typedi";
import { USER_REPOSITORY, INVITATION_REPOSITORY, STUDENT_REGISTRATION_REPOSITORY, CRYPTO_SERVICE } from "../../tokens";
import { ConflictError } from "../../../domain/errors/conflict.error";
import { InvalidInvitationError } from "../../../domain/errors/invalid-invitation.error";
import type { Invitation } from "../../../domain/identity/entities/invitation.entity";
import { Student, type CreateStudentInput } from "../../../domain/identity/entities/student.entity";
import { User } from "../../../domain/identity/entities/user.entity";
import { UserRole } from "../../../domain/identity/enums";
import type { InvitationRepository } from "../../../domain/identity/repositories/invitation.repository";
import type { UserRepository } from "../../../domain/identity/repositories/user.repository";
import { ValidatePasswordService } from "../../../domain/shared/services/validate-password.service";

export interface AcceptStudentInvitationInput extends Omit<CreateStudentInput, "userId"> {
  token: string;
  name: string;
  password: string;
}

interface InvitationCredentials {
  hashToken(token: string): string;
  hashPassword(password: string): Promise<string>;
}

export interface StudentRegistrationRepository {
  save(user: User, student: Student, invitation: Invitation): Promise<void>;
}

@Service()
export class AcceptStudentInvitationUseCase {
  constructor(
    @Inject(INVITATION_REPOSITORY) private readonly invitations: Pick<InvitationRepository, "findByTokenHash">,
    @Inject(CRYPTO_SERVICE) private readonly credentials: InvitationCredentials,
    @Inject(USER_REPOSITORY) private readonly users: Pick<UserRepository, "existsByEmail">,
    @Inject(STUDENT_REGISTRATION_REPOSITORY) private readonly registrations: StudentRegistrationRepository,
  ) {}

  async execute(input: AcceptStudentInvitationInput) {
    const invitation = await this.invitations.findByTokenHash(this.credentials.hashToken(input.token));
    if (!invitation || invitation.role !== UserRole.STUDENT) {
      throw new InvalidInvitationError();
    }
    invitation.assertOpen(new Date());

    ValidatePasswordService.validate(input.password);
    const passwordHash = await this.credentials.hashPassword(input.password);

    const now = new Date();
    const user = User.create(
      {
        name: input.name,
        email: invitation.email.value,
        phone: invitation.phone.value,
        role: invitation.role,
        passwordHash,
      },
      now,
    );
    const student = Student.create(
      {
        userId: user.id,
        birthDate: input.birthDate,
        educationLevel: input.educationLevel,
        schoolName: input.schoolName,
        schoolSituation: input.schoolSituation,
        schoolType: input.schoolType,
        emergencyContact: input.emergencyContact,
      },
      now,
    );

    const currentInvitation = await this.invitations.findByTokenHash(invitation.tokenHash);
    if (!currentInvitation) {
      throw new ConflictError("O convite não está disponível", "INVITATION_UPDATE_CONFLICT");
    }
    currentInvitation.assertOpen(new Date());

    if (await this.users.existsByEmail(user.email)) {
      throw new ConflictError("Já existe uma conta para este e-mail", "USER_EMAIL_ALREADY_EXISTS");
    }

    currentInvitation.accept(user.id, new Date());
    await this.registrations.save(user, student, currentInvitation);

    return { userId: user.id.toString(), approvalStatus: student.approvalStatus };
  }
}

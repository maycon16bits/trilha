import { Inject, Service } from "typedi";
import { CRYPTO_SERVICE, INVITATION_REPOSITORY, TEACHER_REGISTRATION_REPOSITORY, USER_REPOSITORY } from "../../tokens";
import { ConflictError } from "../../../domain/errors/conflict.error";
import { InvalidInvitationError } from "../../../domain/errors/invalid-invitation.error";
import { type Invitation, StaffProfile, User } from "../../../domain/identity/entities";
import { UserRole } from "../../../domain/identity/enums";
import type {
  InvitationRepository,
  TeacherRegistrationRepository,
  UserRepository,
} from "../../../domain/identity/repositories";
import { ValidatePasswordService } from "../../../domain/shared/services/validate-password.service";

export interface AcceptTeacherInvitationInput {
  token: string;
  name: string;
  password: string;
}

interface InvitationCredentials {
  hashToken(token: string): string;
  hashPassword(password: string): Promise<string>;
}

@Service()
export class AcceptTeacherInvitationUseCase {
  constructor(
    @Inject(INVITATION_REPOSITORY) private readonly invitations: Pick<InvitationRepository, "findByTokenHash">,
    @Inject(CRYPTO_SERVICE) private readonly credentials: InvitationCredentials,
    @Inject(USER_REPOSITORY) private readonly users: Pick<UserRepository, "existsByEmail">,
    @Inject(TEACHER_REGISTRATION_REPOSITORY) private readonly registrations: TeacherRegistrationRepository,
  ) {}

  async execute({ token, name, password }: AcceptTeacherInvitationInput) {
    const tokenHash = this.credentials.hashToken(token);
    await this.findOpenTeacherInvitation(tokenHash);
    ValidatePasswordService.validate(password);
    const passwordHash = await this.credentials.hashPassword(password);

    // O convite pode ter expirado, sido revogado ou usado durante o cálculo do hash.
    const invitation = await this.findOpenTeacherInvitation(tokenHash);
    if (await this.users.existsByEmail(invitation.email)) throw this.emailConflict();

    const now = new Date();
    const user = User.create(
      {
        name,
        passwordHash,
        email: invitation.email.value,
        phone: invitation.phone.value,
        role: UserRole.TEACHER,
      },
      now,
    );
    const profile = StaffProfile.create({ userId: user.id }, now);
    invitation.accept(user.id, now);
    await this.saveRegistration(user, profile, invitation);

    return { userId: user.id.toString(), role: user.role, status: user.status };
  }

  private async findOpenTeacherInvitation(tokenHash: string): Promise<Invitation> {
    const invitation = await this.invitations.findByTokenHash(tokenHash);
    if (invitation?.role !== UserRole.TEACHER) throw new InvalidInvitationError();
    invitation.assertOpen(new Date());
    return invitation;
  }

  private async saveRegistration(user: User, profile: StaffProfile, invitation: Invitation): Promise<void> {
    try {
      await this.registrations.save(user, profile, invitation);
    } catch (error) {
      if (error instanceof ConflictError && error.code === "USER_ALREADY_EXISTS") throw this.emailConflict();
      throw error;
    }
  }

  private emailConflict() {
    return new ConflictError("Já existe uma conta para este e-mail", "USER_EMAIL_ALREADY_EXISTS");
  }
}

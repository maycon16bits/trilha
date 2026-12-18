import { Inject, Service } from "typedi";
import {
  USER_REPOSITORY,
  STAFF_PROFILE_REPOSITORY,
  INVITATION_REPOSITORY,
  INVITATION_TOKEN_CIPHER,
  CRYPTO_SERVICE,
  STUDENT_APPLICATION_VALIDITY,
  SEVEN_DAYS_IN_MS,
} from "../../tokens";
import { ConflictError } from "../../../domain/errors/conflict.error";
import { UnauthorizedError } from "../../../domain/errors/unauthorized.error";
import { StaffProfile } from "../../../domain/identity/entities";
import { Invitation } from "../../../domain/identity/entities/invitation.entity";
import { UserRole, UserStatus } from "../../../domain/identity/enums";
import { InvitationRepository, StaffProfileRepository, UserRepository } from "../../../domain/identity/repositories";
import { Email, Phone } from "../../../domain/identity/value-objects";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";

import type { InvitationTokenCipher } from "./invitation-token-cipher";

interface CreateStudentInvitationInput {
  coordinatorId: string;
  email: string;
  phone: string;
}

interface InvitationTokenService {
  generateToken(): string;
  hashToken(token: string): string;
}

@Service()
export class CreateStudentInvitationUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    @Inject(STAFF_PROFILE_REPOSITORY) private readonly staffProfiles: Pick<StaffProfileRepository, "findById">,
    @Inject(INVITATION_REPOSITORY) private readonly invitations: InvitationRepository,
    @Inject(CRYPTO_SERVICE) private readonly tokens: InvitationTokenService,
    @Inject(INVITATION_TOKEN_CIPHER) private readonly cipher: InvitationTokenCipher,
    @Inject(STUDENT_APPLICATION_VALIDITY) private readonly validityInMs = SEVEN_DAYS_IN_MS,
  ) {}

  async execute(
    input: CreateStudentInvitationInput,
  ): Promise<{ invitationId: string; token: string; expiresAt: Date }> {
    const staffProfile = await this.findStaffProfile(input.coordinatorId);

    const email = Email.create(input.email);
    const phone = Phone.create(input.phone);
    if (await this.users.existsByEmail(email)) {
      throw new ConflictError("Já existe uma conta para este e-mail", "USER_EMAIL_ALREADY_EXISTS");
    }

    const now = new Date();
    if (await this.invitations.findOpenByEmail(email, now)) {
      throw new ConflictError("Já existe um convite aberto para este e-mail", "INVITATION_ALREADY_OPEN");
    }

    const token = this.tokens.generateToken();
    const id = new UniqueEntityId();
    const invitation = Invitation.create(
      {
        role: UserRole.STUDENT,
        email,
        phone,
        tokenHash: this.tokens.hashToken(token),
        encryptedToken: this.cipher.encrypt(token, id.toString()),
        invitedBy: staffProfile.id,
        expiresAt: new Date(now.getTime() + this.validityInMs),
      },
      now,
      id,
    );

    await this.invitations.add(invitation);

    return { invitationId: invitation.id.toString(), token, expiresAt: invitation.expiresAt };
  }

  private async findStaffProfile(id: string): Promise<StaffProfile> {
    const coordinatorId = new UniqueEntityId(id);
    const coordinator = await this.users.findById(coordinatorId);

    if (!coordinator) {
      throw new UnauthorizedError("Apenas coordenadores podem criar convites");
    }

    if (coordinator?.role !== UserRole.COORDINATOR || coordinator.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedError("Apenas coordenadores ativos podem criar convites");
    }

    const staffProfile = await this.staffProfiles.findById(coordinatorId);
    if (!staffProfile) {
      throw new UnauthorizedError("O coordenador precisa ter um perfil de equipe");
    }

    return staffProfile;
  }
}

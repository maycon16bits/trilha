import { Inject, Service } from "typedi";
import {
  CRYPTO_SERVICE,
  INVITATION_REPOSITORY,
  INVITATION_TOKEN_CIPHER,
  SEVEN_DAYS_IN_MS,
  STAFF_PROFILE_REPOSITORY,
  STUDENT_APPLICATION_VALIDITY,
  USER_REPOSITORY,
} from "../../tokens";
import { Invitation } from "../../../domain/identity/entities/invitation.entity";
import type {
  InvitationRepository,
  StaffProfileRepository,
  UserRepository,
} from "../../../domain/identity/repositories";
import { ConflictError } from "../../../domain/errors/conflict.error";
import { UnauthorizedError } from "../../../domain/errors/unauthorized.error";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";
import type { InvitationTokenCipher } from "./invitation-token-cipher";
import { findStudentInvitation, recoverInvitationToken, type InvitationAccessInput } from "./invitation-access";

@Service()
export class ReissueStudentInvitationUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    @Inject(STAFF_PROFILE_REPOSITORY) private readonly staffProfiles: Pick<StaffProfileRepository, "findById">,
    @Inject(INVITATION_REPOSITORY) private readonly invitations: InvitationRepository,
    @Inject(CRYPTO_SERVICE) private readonly tokens: { generateToken(): string; hashToken(token: string): string },
    @Inject(INVITATION_TOKEN_CIPHER) private readonly cipher: InvitationTokenCipher,
    @Inject(STUDENT_APPLICATION_VALIDITY) private readonly validityInMs = SEVEN_DAYS_IN_MS,
  ) {}

  async execute(input: InvitationAccessInput) {
    const previous = await findStudentInvitation(input, this.users, this.invitations);
    const staff = await this.staffProfiles.findById(new UniqueEntityId(input.coordinatorId));
    if (!staff) throw new UnauthorizedError("O coordenador precisa ter um perfil de equipe");
    if (await this.users.existsByEmail(previous.email)) {
      throw new ConflictError("Já existe uma conta para este e-mail", "USER_EMAIL_ALREADY_EXISTS");
    }
    const now = new Date();
    previous.assertOpen(now);
    if (recoverInvitationToken(previous, now, this.cipher, this.tokens)) {
      throw new ConflictError("O link original está disponível", "INVITATION_LINK_AVAILABLE");
    }
    const id = new UniqueEntityId();
    const token = this.tokens.generateToken();
    const replacement = Invitation.create(
      {
        role: previous.role,
        email: previous.email,
        phone: previous.phone,
        tokenHash: this.tokens.hashToken(token),
        encryptedToken: this.cipher.encrypt(token, id.toString()),
        invitedBy: staff.id,
        expiresAt: new Date(now.getTime() + this.validityInMs),
      },
      now,
      id,
    );
    previous.revoke(now);
    await this.invitations.replace(previous, replacement);
    return { invitationId: id.toString(), token, expiresAt: replacement.expiresAt };
  }
}

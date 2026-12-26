import { Inject, Service } from "typedi";
import {
  CRYPTO_SERVICE,
  INVITATION_REPOSITORY,
  INVITATION_TOKEN_CIPHER,
  INVITATION_VALIDITY,
  SEVEN_DAYS_IN_MS,
  STAFF_PROFILE_REPOSITORY,
  USER_REPOSITORY,
} from "../../tokens";
import { ConflictError } from "../../../domain/errors/conflict.error";
import { UnauthorizedError } from "../../../domain/errors/unauthorized.error";
import { Invitation } from "../../../domain/identity/entities/invitation.entity";
import type {
  InvitationRepository,
  StaffProfileRepository,
  UserRepository,
} from "../../../domain/identity/repositories";
import type {
  InvitationTokenCipher,
  InvitationTokenService,
} from "../../../domain/identity/services/invitation-token-cipher";
import { Email, Phone } from "../../../domain/identity/value-objects";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";
import { requireActiveCoordinator } from "../require-active-coordinator";
import {
  findInvitation,
  type InvitationAccessInput,
  type InvitationRole,
  recoverInvitationToken,
} from "./invitation-access";

export interface CreateInvitationInput {
  coordinatorId: string;
  email: string;
  phone: string;
}

@Service()
export class InvitationIssuer {
  constructor(
    @Inject(USER_REPOSITORY) private readonly users: Pick<UserRepository, "findById" | "existsByEmail">,
    @Inject(STAFF_PROFILE_REPOSITORY) private readonly staffProfiles: Pick<StaffProfileRepository, "findById">,
    @Inject(INVITATION_REPOSITORY)
    private readonly invitations: Pick<InvitationRepository, "findById" | "findOpenByEmail" | "add" | "replace">,
    @Inject(CRYPTO_SERVICE) private readonly tokens: InvitationTokenService,
    @Inject(INVITATION_TOKEN_CIPHER) private readonly cipher: InvitationTokenCipher,
    @Inject(INVITATION_VALIDITY) private readonly validityInMs = SEVEN_DAYS_IN_MS,
  ) {}

  async create(input: CreateInvitationInput, role: InvitationRole) {
    const coordinatorId = await requireActiveCoordinator(input.coordinatorId, this.users);
    const invitedBy = await this.findInviter(coordinatorId);
    const email = Email.create(input.email);
    const phone = Phone.create(input.phone);
    await this.assertEmailAvailable(email);

    const now = new Date();
    if (await this.invitations.findOpenByEmail(email, now)) {
      throw new ConflictError("Já existe um convite aberto para este e-mail", "INVITATION_ALREADY_OPEN");
    }

    const { invitation, result } = this.issue(role, email, phone, invitedBy, now);
    await this.invitations.add(invitation);
    return result;
  }

  async reissue(input: InvitationAccessInput, role: InvitationRole) {
    const previous = await findInvitation(input, role, this.users, this.invitations);
    const invitedBy = await this.findInviter(new UniqueEntityId(input.coordinatorId));
    await this.assertEmailAvailable(previous.email);

    const now = new Date();
    previous.assertOpen(now);
    if (recoverInvitationToken(previous, now, this.cipher, this.tokens)) {
      throw new ConflictError("O link original está disponível", "INVITATION_LINK_AVAILABLE");
    }

    const { invitation, result } = this.issue(role, previous.email, previous.phone, invitedBy, now);
    previous.revoke(now);
    await this.invitations.replace(previous, invitation);
    return result;
  }

  private async findInviter(coordinatorId: UniqueEntityId) {
    const staff = await this.staffProfiles.findById(coordinatorId);
    if (!staff) throw new UnauthorizedError("O coordenador precisa ter um perfil de equipe");
    return staff.id;
  }

  private async assertEmailAvailable(email: Email) {
    if (await this.users.existsByEmail(email)) {
      throw new ConflictError("Já existe uma conta para este e-mail", "USER_EMAIL_ALREADY_EXISTS");
    }
  }

  private issue(role: InvitationRole, email: Email, phone: Phone, invitedBy: UniqueEntityId, now: Date) {
    const token = this.tokens.generateToken();
    const id = new UniqueEntityId();
    const invitation = Invitation.create(
      {
        role,
        email,
        phone,
        tokenHash: this.tokens.hashToken(token),
        encryptedToken: this.cipher.encrypt(token, id.toString()),
        invitedBy,
        expiresAt: new Date(now.getTime() + this.validityInMs),
      },
      now,
      id,
    );
    return { invitation, result: { invitationId: id.toString(), token, expiresAt: invitation.expiresAt } };
  }
}

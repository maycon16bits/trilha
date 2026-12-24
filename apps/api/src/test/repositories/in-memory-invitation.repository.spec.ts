import { Invitation } from "../../domain/identity/entities/invitation.entity";
import { UserRole } from "../../domain/identity/enums";
import { Email, Phone } from "../../domain/identity/value-objects";
import { UniqueEntityId } from "../../domain/shared/unique-entity-id";
import { InMemoryInvitationRepository } from "./in-memory-invitation.repository";
import { invitationRepositoryContract } from "./repository.contract";

describe("InMemoryInvitationRepository contract", () => {
  invitationRepositoryContract(() => ({
    repository: new InMemoryInvitationRepository(),
    inviterId: new UniqueEntityId(),
    studentId: new UniqueEntityId(),
  }));
});

const createdAt = new Date("2026-12-06T19:00:00Z");
const expiresAt = new Date("2026-12-07T19:00:00Z");
const now = new Date("2026-12-06T20:00:00Z");
const email = Email.create("ana@example.com");
const otherEmail = Email.create("bruno@example.com");
const invitedBy = new UniqueEntityId();
const userId = new UniqueEntityId();
const tokenHash = "a".repeat(64);
const otherHash = "b".repeat(64);

function makeInvitation(address = email, hash = tokenHash) {
  return Invitation.create(
    {
      role: UserRole.STUDENT,
      email: address,
      phone: Phone.create("81999999999"),
      tokenHash: hash,
      invitedBy,
      expiresAt,
    },
    createdAt,
  );
}

describe("InMemoryInvitationRepository", () => {
  let repository: InMemoryInvitationRepository;
  let invitation: Invitation;

  beforeEach(() => {
    repository = new InMemoryInvitationRepository();
    invitation = makeInvitation();
  });

  describe("findByTokenHash", () => {
    it("returns null when the token hash is not found", async () => {
      await repository.add(invitation);

      await expect(repository.findByTokenHash(otherHash)).resolves.toBeNull();
    });

    it("restores all stored invitation fields, including the token hash", async () => {
      invitation.accept(userId, now);
      await repository.add(invitation);

      const found = await repository.findByTokenHash(tokenHash);

      expect(found).toBeInstanceOf(Invitation);
      expect(found).not.toBe(invitation);
      expect(found?.toJSON()).toEqual(invitation.toJSON());
      expect(found?.tokenHash).toBe(invitation.tokenHash);
    });
  });

  describe("findOpenByEmail", () => {
    it("returns the open invitation at its creation time when the email matches", async () => {
      await repository.add(invitation);

      const found = await repository.findOpenByEmail(email, createdAt);

      expect(found?.toJSON()).toEqual(invitation.toJSON());
      expect(found?.tokenHash).toBe(tokenHash);
    });

    it("returns null when the email does not match", async () => {
      await repository.add(invitation);

      await expect(repository.findOpenByEmail(otherEmail, now)).resolves.toBeNull();
    });

    it.each([
      ["before creation", new Date(createdAt.getTime() - 1)],
      ["at expiration", expiresAt],
      ["after expiration", new Date(expiresAt.getTime() + 1)],
    ])("returns null when queried %s", async (_description, searchedAt) => {
      await repository.add(invitation);

      await expect(repository.findOpenByEmail(email, searchedAt)).resolves.toBeNull();
    });

    it("returns null when the invitation is used", async () => {
      invitation.accept(userId, now);
      await repository.add(invitation);

      await expect(repository.findOpenByEmail(email, now)).resolves.toBeNull();
    });

    it("returns null when the invitation is revoked", async () => {
      invitation.revoke(now);
      await repository.add(invitation);

      await expect(repository.findOpenByEmail(email, now)).resolves.toBeNull();
    });

    it("returns null when createdAt is later than expiresAt", async () => {
      const inconsistent = Invitation.restore(
        {
          role: invitation.role,
          email,
          phone: invitation.phone,
          tokenHash,
          invitedBy,
          createdAt: expiresAt,
          expiresAt: createdAt,
          usedAt: null,
          revokedAt: null,
          userId: null,
        },
        invitation.id,
      );
      await repository.add(inconsistent);

      await expect(repository.findOpenByEmail(email, now)).resolves.toBeNull();
    });
  });

  describe("add", () => {
    it("stores a new invitation", async () => {
      await expect(repository.add(invitation)).resolves.toBeUndefined();

      expect((await repository.findByTokenHash(tokenHash))?.id).toEqual(invitation.id);
    });

    it("rejects an invitation with a duplicate token hash", async () => {
      await repository.add(invitation);

      await expect(repository.add(makeInvitation(otherEmail))).rejects.toMatchObject({
        code: "INVITATION_ALREADY_EXISTS",
        message: "Invitation already exists",
      });
    });

    it("rejects a second open invitation for the same email", async () => {
      await repository.add(invitation);

      await expect(repository.add(makeInvitation(email, otherHash))).rejects.toMatchObject({
        code: "INVITATION_ALREADY_OPEN",
        message: "An open invitation already exists for this email",
      });
      await expect(repository.findByTokenHash(otherHash)).resolves.toBeNull();
    });
  });

  describe("save", () => {
    it("updates an existing invitation with the linked account and acceptance time", async () => {
      await repository.add(invitation);
      invitation.accept(userId, now);

      expect((await repository.findByTokenHash(tokenHash))?.usedAt).toBeNull();
      await expect(repository.save(invitation)).resolves.toBeUndefined();

      const saved = await repository.findByTokenHash(tokenHash);
      expect(saved?.usedAt).toEqual(now);
      expect(saved?.userId?.toString()).toBe(userId.toString());
    });

    it("rejects an account already linked to another invitation", async () => {
      const second = makeInvitation(otherEmail, otherHash);
      invitation.accept(userId, now);
      await repository.add(invitation);
      await repository.add(second);
      second.accept(userId, now);

      await expect(repository.save(second)).rejects.toMatchObject({
        code: "INVITATION_ALREADY_EXISTS",
        message: "Account is already linked to another invitation",
      });
      expect((await repository.findByTokenHash(otherHash))?.userId).toBeNull();
    });

    it("rejects an update to an invitation that has not been stored", async () => {
      invitation.revoke(now);

      await expect(repository.save(invitation)).rejects.toMatchObject({
        code: "INVITATION_UPDATE_CONFLICT",
        message: "Invitation is unavailable for update",
      });
    });

    it("rejects an update to an invitation that was already revoked", async () => {
      await repository.add(invitation);
      const stale = (await repository.findByTokenHash(tokenHash))!;
      invitation.revoke(now);
      await repository.save(invitation);
      stale.accept(userId, now);

      await expect(repository.save(stale)).rejects.toMatchObject({ code: "INVITATION_UPDATE_CONFLICT" });
      expect((await repository.findByTokenHash(tokenHash))?.revokedAt).toEqual(now);
    });
  });

  it("includes used student invitations and excludes teacher invitations", async () => {
    invitation.accept(userId, now);
    await repository.add(invitation);
    await repository.add(
      Invitation.create(
        {
          role: UserRole.TEACHER,
          email: otherEmail,
          phone: invitation.phone,
          tokenHash: otherHash,
          invitedBy,
          expiresAt,
        },
        createdAt,
      ),
    );

    expect((await repository.findStudentInvitations()).map((item) => item.toJSON())).toEqual([invitation.toJSON()]);
  });
});

describe("InMemoryInvitationRepository replacement", () => {
  it("finds by id and atomically revokes and replaces", async () => {
    const repository = new InMemoryInvitationRepository();
    const old = makeInvitation();
    const replacement = makeInvitation(email, otherHash);
    await repository.add(old);
    expect((await repository.findById(old.id))?.tokenHash).toBe(tokenHash);
    old.revoke(now);
    await repository.replace(old, replacement);
    expect((await repository.findById(old.id))?.revokedAt).toEqual(now);
    expect((await repository.findOpenByEmail(email, now))?.id).toEqual(replacement.id);
    expect(await repository.findById(new UniqueEntityId())).toBeNull();
  });
  it("rolls back the revocation when replacement conflicts", async () => {
    const repository = new InMemoryInvitationRepository();
    const old = makeInvitation();
    await repository.add(old);
    old.revoke(now);
    await expect(repository.replace(old, makeInvitation())).rejects.toMatchObject({
      code: "INVITATION_ALREADY_EXISTS",
    });
    expect((await repository.findById(old.id))?.revokedAt).toBeNull();
  });
});

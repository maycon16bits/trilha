import { Invitation } from "../../../domain/identity/entities/invitation.entity";
import { UserRole } from "../../../domain/identity/enums";
import { Email, Phone } from "../../../domain/identity/value-objects";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";
import { Prisma, type Invitation as InvitationRow } from "../../../generated/prisma/client";
import { PrismaInvitationRepository } from "./prisma-invitation.repository";

const createdAt = new Date("2026-12-06T19:00:00Z");
const expiresAt = new Date("2026-12-07T19:00:00Z");
const now = new Date("2026-12-06T20:00:00Z");
const userId = new UniqueEntityId("e149f1f7-7937-4790-9a46-12ce71cef777");

const row: InvitationRow = {
  id: "6fd46041-b6ea-4939-a894-de885febe55b",
  role: UserRole.STUDENT,
  email: "ana@example.com",
  phone: "81999999999",
  tokenHash: "a".repeat(64),
  encryptedToken: null,
  invitedBy: "0c8f9a61-d62e-4a28-b4b3-3bfbb8945195",
  createdAt,
  expiresAt,
  usedAt: null,
  revokedAt: null,
  userId: null,
};

function uniqueViolation() {
  return new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
    code: "P2002",
    clientVersion: "test",
  });
}

describe("PrismaInvitationRepository", () => {
  let repository: PrismaInvitationRepository;
  let invitation: Invitation;
  const prisma = {
    invitation: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      updateMany: jest.fn(),
    },
  };

  beforeEach(() => {
    jest.resetAllMocks();
    repository = new PrismaInvitationRepository(prisma);
    invitation = Invitation.create(
      {
        role: UserRole.STUDENT,
        email: Email.create("ana@example.com"),
        phone: Phone.create("81999999999"),
        tokenHash: "a".repeat(64),
        invitedBy: new UniqueEntityId("0c8f9a61-d62e-4a28-b4b3-3bfbb8945195"),
        expiresAt,
      },
      createdAt,
      new UniqueEntityId("6fd46041-b6ea-4939-a894-de885febe55b"),
    );
  });

  it("finds by id and restores the encrypted envelope", async () => {
    prisma.invitation.findUnique.mockResolvedValue({ ...row, encryptedToken: "encrypted" });
    expect((await repository.findById(invitation.id))?.encryptedToken).toBe("encrypted");
    expect(prisma.invitation.findUnique).toHaveBeenCalledWith({ where: { id: row.id } });
    prisma.invitation.findUnique.mockResolvedValue(null);
    expect(await repository.findById(invitation.id)).toBeNull();
  });

  it("revokes and creates through the same transaction", async () => {
    const replacement = Invitation.create(
      {
        role: invitation.role,
        email: invitation.email,
        phone: invitation.phone,
        invitedBy: invitation.invitedBy,
        tokenHash: "b".repeat(64),
        expiresAt,
      },
      now,
    );
    const transaction = jest.fn(async (work: (tx: typeof prisma) => Promise<void>) => work(prisma));
    const transactional = new PrismaInvitationRepository({ ...prisma, $transaction: transaction as never });
    invitation.revoke(now);
    prisma.invitation.updateMany.mockResolvedValue({ count: 1 });
    await transactional.replace(invitation, replacement);
    expect(transaction).toHaveBeenCalledTimes(1);
    expect(prisma.invitation.updateMany).toHaveBeenCalledWith({
      where: { id: row.id, usedAt: null, revokedAt: null, expiresAt: { gt: now } },
      data: { usedAt: null, revokedAt: now, encryptedToken: null, userId: null },
    });
    expect(prisma.invitation.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ id: replacement.id.toString(), tokenHash: replacement.tokenHash }),
    });
    expect(prisma.invitation.updateMany.mock.invocationCallOrder[0]).toBeLessThan(
      prisma.invitation.create.mock.invocationCallOrder[0]!,
    );
  });

  describe("findByTokenHash", () => {
    it("returns null when the token hash is not found", async () => {
      const missingHash = "b".repeat(64);
      prisma.invitation.findUnique.mockResolvedValue(null);

      await expect(repository.findByTokenHash(missingHash)).resolves.toBeNull();
      expect(prisma.invitation.findUnique).toHaveBeenCalledWith({ where: { tokenHash: missingHash } });
    });

    it("restores all persisted invitation fields, including the token hash", async () => {
      invitation.accept(userId, now);
      prisma.invitation.findUnique.mockResolvedValue({ ...row, usedAt: now, userId: userId.toString() });

      const found = await repository.findByTokenHash(invitation.tokenHash);

      expect(prisma.invitation.findUnique).toHaveBeenCalledWith({ where: { tokenHash: row.tokenHash } });
      expect(found).toBeInstanceOf(Invitation);
      expect(found).not.toBe(invitation);
      expect(found?.toJSON()).toEqual(invitation.toJSON());
      expect(found?.tokenHash).toBe(invitation.tokenHash);
    });
  });

  describe("findOpenByEmail", () => {
    // Simulates a row lookup using the filters passed by the adapter.
    function returnMatchingRow(candidate: InvitationRow) {
      prisma.invitation.findFirst.mockImplementation(async ({ where }: { where: Prisma.InvitationWhereInput }) => {
        const filters = where as {
          email?: string;
          usedAt?: null;
          revokedAt?: null;
          createdAt?: { lte: Date };
          expiresAt?: { gt: Date };
        };
        if (
          (filters.email !== undefined && candidate.email !== filters.email) ||
          (filters.usedAt === null && candidate.usedAt !== null) ||
          (filters.revokedAt === null && candidate.revokedAt !== null) ||
          (filters.createdAt && candidate.createdAt > filters.createdAt.lte) ||
          (filters.expiresAt && candidate.expiresAt <= filters.expiresAt.gt)
        ) {
          return null;
        }
        return candidate;
      });
    }

    it("returns the open invitation at its creation time when the email matches", async () => {
      returnMatchingRow(row);

      const found = await repository.findOpenByEmail(invitation.email, createdAt);

      expect(found?.toJSON()).toEqual(invitation.toJSON());
      expect(prisma.invitation.findFirst).toHaveBeenCalledWith({
        where: {
          email: row.email,
          usedAt: null,
          revokedAt: null,
          createdAt: { lte: createdAt },
          expiresAt: { gt: createdAt },
        },
      });
    });

    it("returns null when the email does not match", async () => {
      returnMatchingRow(row);

      await expect(repository.findOpenByEmail(Email.create("outro@example.com"), now)).resolves.toBeNull();
    });

    it.each([
      ["before creation", new Date(createdAt.getTime() - 1)],
      ["at expiration", expiresAt],
      ["after expiration", new Date(expiresAt.getTime() + 1)],
    ])("returns null when queried %s", async (_description, searchedAt) => {
      returnMatchingRow(row);

      await expect(repository.findOpenByEmail(invitation.email, searchedAt)).resolves.toBeNull();
    });

    it.each([
      ["used", { usedAt: now }],
      ["revoked", { revokedAt: now }],
    ])("returns null when the invitation is %s", async (_status, state) => {
      returnMatchingRow({ ...row, ...state });

      await expect(repository.findOpenByEmail(invitation.email, now)).resolves.toBeNull();
    });

    it("returns null when createdAt is later than expiresAt", async () => {
      returnMatchingRow({ ...row, createdAt: expiresAt, expiresAt: createdAt });

      await expect(repository.findOpenByEmail(invitation.email, now)).resolves.toBeNull();
    });
  });

  describe("add", () => {
    it("passes the invitation data to Prisma for creation", async () => {
      prisma.invitation.create.mockResolvedValue(row);

      await expect(repository.add(invitation)).resolves.toBeUndefined();
      expect(prisma.invitation.create).toHaveBeenCalledTimes(1);
      expect(prisma.invitation.create).toHaveBeenCalledWith({ data: row });
    });

    it("maps a unique constraint violation for an existing invitation", async () => {
      prisma.invitation.create.mockRejectedValue(uniqueViolation());

      await expect(repository.add(invitation)).rejects.toMatchObject({
        code: "INVITATION_ALREADY_EXISTS",
        message: "Invitation already exists",
      });
    });

    it("maps a conflict with an open invitation for the same email", async () => {
      prisma.invitation.create.mockRejectedValue(
        new Error('conflicting key value violates exclusion constraint "invitations_no_overlapping_open_email"'),
      );

      await expect(repository.add(invitation)).rejects.toMatchObject({ code: "INVITATION_ALREADY_OPEN" });
    });
  });

  describe("save", () => {
    it("updates an existing invitation with the linked account and acceptance time", async () => {
      prisma.invitation.create.mockResolvedValue(row);
      prisma.invitation.updateMany.mockResolvedValue({ count: 1 });
      await repository.add(invitation);
      invitation.accept(userId, now);

      await expect(repository.save(invitation)).resolves.toBeUndefined();
      expect(prisma.invitation.updateMany).toHaveBeenCalledTimes(1);
      expect(prisma.invitation.updateMany).toHaveBeenCalledWith({
        where: { id: row.id, usedAt: null, revokedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now, encryptedToken: null, revokedAt: null, userId: userId.toString() },
      });
    });

    it("rejects an account already linked to another invitation", async () => {
      invitation.accept(userId, now);
      prisma.invitation.updateMany.mockRejectedValue(uniqueViolation());

      await expect(repository.save(invitation)).rejects.toMatchObject({
        code: "INVITATION_ALREADY_EXISTS",
        message: "Account is already linked to another invitation",
      });
    });

    it("rejects the update when no row is updated", async () => {
      invitation.revoke(now);
      prisma.invitation.updateMany.mockResolvedValue({ count: 0 });

      await expect(repository.save(invitation)).rejects.toMatchObject({ code: "INVITATION_UPDATE_CONFLICT" });
    });
  });

  it("lists and restores only student invitations", async () => {
    prisma.invitation.findMany.mockResolvedValue([row]);

    expect((await repository.findStudentInvitations()).map((item) => item.toJSON())).toEqual([invitation.toJSON()]);
    expect(prisma.invitation.findMany).toHaveBeenCalledWith({ where: { role: UserRole.STUDENT } });
  });
});

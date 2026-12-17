import { User } from "../../../domain/identity/entities/user.entity";
import { UserRole, UserStatus } from "../../../domain/identity/enums";
import { Email } from "../../../domain/identity/value-objects";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";
import { Prisma, type User as UserRow } from "../../../generated/prisma/client";
import { PrismaUserRepository } from "./prisma-user.repository";

const createdAt = new Date("2026-12-06T19:00:00Z");
const updatedAt = new Date("2026-12-07T19:00:00Z");

const row = {
  id: "6fd46041-b6ea-4939-a894-de885febe55b",
  name: "Ana",
  email: "ana@example.com",
  phone: "81999999999",
  passwordHash: "test-password-hash",
  role: UserRole.STUDENT,
  status: UserStatus.ACTIVE,
  createdAt,
  updatedAt: createdAt,
} satisfies UserRow;

describe("PrismaUserRepository", () => {
  const prisma = {
    user: { findMany: jest.fn(), findUnique: jest.fn(), create: jest.fn(), updateMany: jest.fn() },
  };
  let repository: PrismaUserRepository;
  let user: User;

  beforeEach(() => {
    jest.resetAllMocks();
    repository = new PrismaUserRepository(prisma);
    user = User.create(
      {
        name: "Ana",
        email: "ANA@example.com",
        phone: "(81) 99999-9999",
        passwordHash: "test-password-hash",
        role: UserRole.STUDENT,
      },
      createdAt,
      new UniqueEntityId(row.id),
    );
  });

  it("only replaces the matching password hash of an active account", async () => {
    prisma.user.updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
    await expect(repository.replacePasswordHash(user.id, "old", "new")).resolves.toBe(true);
    expect(prisma.user.updateMany).toHaveBeenCalledWith({
      where: { id: user.id.toString(), passwordHash: "old", status: "ACTIVE" },
      data: { passwordHash: "new" },
    });
    await expect(repository.replacePasswordHash(user.id, "old", "other")).resolves.toBe(false);
  });

  describe("findById", () => {
    it("finds and restores the user by ID", async () => {
      prisma.user.findUnique.mockResolvedValue(row);

      const found = await repository.findById(user.id);

      expect(prisma.user.findUnique).toHaveBeenCalledWith({ where: { id: row.id } });
      expect(found).toBeInstanceOf(User);
      expect(found?.toJSON()).toEqual(user.toJSON());
      expect(found?.passwordHash).toBe(user.passwordHash);
    });

    it("returns null when the ID is not found", async () => {
      const id = new UniqueEntityId();
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(repository.findById(id)).resolves.toBeNull();
      expect(prisma.user.findUnique).toHaveBeenCalledWith({ where: { id: id.toString() } });
    });

    it("rejects a stored user whose phone is missing", async () => {
      prisma.user.findUnique.mockResolvedValue({ ...row, phone: null });

      await expect(repository.findById(user.id)).rejects.toMatchObject({
        code: "INVALID_USER",
        message: "Phone is required to restore a user",
      });
    });
  });

  describe("findByEmail", () => {
    it("finds and restores the user by canonical email", async () => {
      prisma.user.findUnique.mockResolvedValue(row);

      const found = await repository.findByEmail(Email.create("ANA@example.com"));

      expect(prisma.user.findUnique).toHaveBeenCalledWith({ where: { email: row.email } });
      expect(found?.toJSON()).toEqual(user.toJSON());
      expect(found?.passwordHash).toBe(user.passwordHash);
    });

    it("returns null when the email is not found", async () => {
      const email = Email.create("missing@example.com");
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(repository.findByEmail(email)).resolves.toBeNull();
      expect(prisma.user.findUnique).toHaveBeenCalledWith({ where: { email: email.value } });
    });
  });

  describe("existsByEmail", () => {
    it.each([
      [true, { id: row.id }],
      [false, null],
    ])("returns %s for the email lookup", async (exists, result) => {
      prisma.user.findUnique.mockResolvedValue(result);

      await expect(repository.existsByEmail(user.email)).resolves.toBe(exists);
      expect(prisma.user.findUnique).toHaveBeenCalledWith({ where: { email: row.email }, select: { id: true } });
    });
  });

  describe("add", () => {
    it("passes all user fields to Prisma, including the password hash", async () => {
      prisma.user.create.mockResolvedValue(row);

      await expect(repository.add(user)).resolves.toBeUndefined();
      expect(prisma.user.create).toHaveBeenCalledTimes(1);
      expect(prisma.user.create).toHaveBeenCalledWith({ data: row });
    });

    it("maps a duplicate email error to a user conflict", async () => {
      prisma.user.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError("Unique constraint failed on email", {
          code: "P2002",
          clientVersion: "test",
        }),
      );

      await expect(repository.add(user)).rejects.toMatchObject({
        code: "USER_ALREADY_EXISTS",
        message: "User already exists",
      });
    });
  });

  describe("save", () => {
    it("updates status and updatedAt for an existing user and restores all stored fields", async () => {
      prisma.user.findUnique
        .mockResolvedValueOnce(row)
        .mockResolvedValueOnce({ ...row, status: UserStatus.INACTIVE, updatedAt });
      prisma.user.updateMany.mockResolvedValue({ count: 1 });
      const existing = (await repository.findById(user.id))!;
      existing.deactivate(updatedAt);

      await expect(repository.save(existing)).resolves.toBeUndefined();

      expect(prisma.user.updateMany).toHaveBeenCalledTimes(1);
      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: { id: row.id },
        data: { status: UserStatus.INACTIVE, updatedAt },
      });
      const stored = await repository.findById(user.id);
      expect(stored?.toJSON()).toEqual(existing.toJSON());
      expect(stored?.passwordHash).toBe(existing.passwordHash);
    });

    it("rejects an update when no user matches the ID", async () => {
      prisma.user.updateMany.mockResolvedValue({ count: 0 });

      await expect(repository.save(user)).rejects.toMatchObject({
        code: "USER_UPDATE_CONFLICT",
        message: "User not found for update",
      });
    });
  });

  it("selects only student account summaries for the requested IDs", async () => {
    const summary = { id: row.id, name: row.name, email: row.email };
    prisma.user.findMany.mockResolvedValue([summary]);

    await expect(repository.findStudentAccountsByIds([row.id])).resolves.toEqual([summary]);
    await expect(repository.findStudentAccountsByIds([])).resolves.toEqual([]);
    expect(prisma.user.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.user.findMany).toHaveBeenCalledWith({
      where: { id: { in: [row.id] }, role: UserRole.STUDENT },
      select: { id: true, name: true, email: true },
    });
  });
});

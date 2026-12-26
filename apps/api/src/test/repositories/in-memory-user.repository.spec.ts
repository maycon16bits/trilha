import { randomUUID } from "node:crypto";
import { User } from "../../domain/identity/entities/user.entity";
import { UserRole, UserStatus } from "../../domain/identity/enums";
import { Email } from "../../domain/identity/value-objects";
import { UniqueEntityId } from "../../domain/shared/unique-entity-id";
import { classSubjectFixture } from "../class-subject-fixture";
import { InMemoryUserRepository } from "./in-memory-user.repository";

const now = new Date("2026-12-06T19:00:00Z");
const expiresAt = new Date("2026-12-07T19:00:00Z");

function makeUser(email = `${randomUUID()}@example.com`) {
  return User.create(
    { name: "Ana", email, passwordHash: "test-password-hash", role: UserRole.STUDENT, phone: "81999999999" },
    now,
  );
}

describe("InMemoryUserRepository", () => {
  it("lists only active teachers with staff profiles and exposes only ID and name", async () => {
    const f = await classSubjectFixture();
    const teacher = await f.account("Ana");
    await f.account("Sem perfil", { withProfile: false });
    await f.account("Inativo", { active: false });
    await f.account("Coordenação", { role: UserRole.COORDINATOR });
    await f.account("Aluno", { role: UserRole.STUDENT });
    expect(await f.users.findActiveTeachers()).toEqual([{ id: teacher.id.toString(), name: teacher.name }]);
  });

  let repository: InMemoryUserRepository;

  beforeEach(() => {
    repository = new InMemoryUserRepository();
  });

  it("only replaces the expected password hash on an active account", async () => {
    const user = makeUser();
    await repository.add(user);
    await expect(repository.replacePasswordHash(user.id, user.passwordHash, "new")).resolves.toBe(true);
    await expect(repository.replacePasswordHash(user.id, user.passwordHash, "stale")).resolves.toBe(false);
    user.deactivate(new Date());
    await repository.save(user);
    await expect(repository.replacePasswordHash(user.id, "new", "other")).resolves.toBe(false);
    expect((await repository.findById(user.id))?.passwordHash).toBe("new");
  });

  describe("saveCorrectedName", () => {
    it("persists the corrected name without changing other account data", async () => {
      const user = makeUser();
      await repository.add(user);
      repository.saveCorrectedName(user.id, "  Ana   Silva  ", expiresAt);

      const saved = await repository.findById(user.id);
      expect(saved?.toJSON()).toEqual({ ...user.toJSON(), name: "Ana Silva", updatedAt: expiresAt });
      expect(saved?.passwordHash).toBe(user.passwordHash);
    });

    it("rejects updates to an unknown account", () => {
      expect(() => repository.saveCorrectedName(new UniqueEntityId(), "Ana Silva", expiresAt)).toThrow();
    });
  });

  describe("findById", () => {
    it("finds the correct user by ID", async () => {
      const user = makeUser();
      await repository.add(makeUser());
      await repository.add(user);

      const found = await repository.findById(user.id);

      expect(found).toBeInstanceOf(User);
      expect(found).not.toBe(user);
      expect(found?.toJSON()).toEqual(user.toJSON());
      expect(found?.passwordHash).toBe(user.passwordHash);
    });

    it("returns null when no user matches the ID", async () => {
      await repository.add(makeUser());

      await expect(repository.findById(new UniqueEntityId())).resolves.toBeNull();
    });
  });

  describe("findByEmail", () => {
    it("finds the correct user by canonical email", async () => {
      const user = makeUser();
      await repository.add(makeUser());
      await repository.add(user);

      const found = await repository.findByEmail(Email.create(user.email.value.toUpperCase()));

      expect(found).toBeInstanceOf(User);
      expect(found?.toJSON()).toEqual(user.toJSON());
      expect(found?.passwordHash).toBe(user.passwordHash);
    });

    it("returns null when no user matches the email", async () => {
      await repository.add(makeUser());

      await expect(repository.findByEmail(makeUser().email)).resolves.toBeNull();
    });
  });

  describe("existsByEmail", () => {
    it("returns true when a user with the email exists", async () => {
      const user = makeUser();
      await repository.add(user);

      await expect(repository.existsByEmail(user.email)).resolves.toBe(true);
    });

    it("returns false when no user with the email exists", async () => {
      await repository.add(makeUser());

      await expect(repository.existsByEmail(makeUser().email)).resolves.toBe(false);
    });
  });

  describe("add", () => {
    it("stores all user fields, including the password hash", async () => {
      const user = makeUser();
      await repository.add(user);

      const stored = await repository.findById(user.id);
      expect(stored).not.toBe(user);
      expect(stored?.toJSON()).toEqual(user.toJSON());
      expect(stored?.passwordHash).toBe(user.passwordHash);
    });

    it("rejects a duplicate email and preserves the original user", async () => {
      const user = makeUser();
      await repository.add(user);

      const duplicate = makeUser(user.email.value);
      await expect(repository.add(duplicate)).rejects.toMatchObject({
        code: "USER_ALREADY_EXISTS",
        message: "User already exists",
      });
      await expect(repository.findById(duplicate.id)).resolves.toBeNull();
      expect((await repository.findByEmail(user.email))?.toJSON()).toEqual(user.toJSON());
    });
  });

  describe("save", () => {
    it("updates status and updatedAt while preserving all other stored fields", async () => {
      const user = makeUser();
      await repository.add(user);
      const updated = (await repository.findById(user.id))!;
      updated.deactivate(expiresAt);

      expect((await repository.findById(user.id))?.status).toBe(UserStatus.ACTIVE);
      await repository.save(updated);

      const stored = await repository.findById(user.id);
      expect(stored?.status).toBe(UserStatus.INACTIVE);
      expect(stored?.updatedAt).toEqual(expiresAt);
      expect(stored?.toJSON()).toEqual(updated.toJSON());
      expect(stored?.passwordHash).toBe(updated.passwordHash);
    });

    it("rejects an update when the user has not been stored", async () => {
      await expect(repository.save(makeUser())).rejects.toMatchObject({
        code: "USER_UPDATE_CONFLICT",
        message: "User not found for update",
      });
    });
  });

  it("lists only requested students without including credentials", async () => {
    const student = makeUser();
    const teacher = User.create(
      {
        name: "Professor",
        email: "teacher@example.com",
        passwordHash: "hash",
        role: UserRole.TEACHER,
        phone: "81999999999",
      },
      now,
    );
    await Promise.all([repository.add(student), repository.add(teacher), repository.add(makeUser())]);

    await expect(repository.findStudentAccountsByIds([student.id.toString(), teacher.id.toString()])).resolves.toEqual([
      { id: student.id.toString(), name: student.name, email: student.email.value },
    ]);
  });
});

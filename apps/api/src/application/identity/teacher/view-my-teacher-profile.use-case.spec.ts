import { StaffProfile, User } from "../../../domain/identity/entities";
import { UserRole } from "../../../domain/identity/enums";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";
import { InMemoryStaffProfileRepository } from "../../../test/repositories/in-memory-staff-profile.repository";
import { InMemoryUserRepository } from "../../../test/repositories/in-memory-user.repository";
import { ViewMyTeacherProfileUseCase } from "./view-my-teacher-profile.use-case";

async function setup(role = UserRole.TEACHER) {
  const users = new InMemoryUserRepository();
  const staffProfiles = new InMemoryStaffProfileRepository();
  const useCase = new ViewMyTeacherProfileUseCase(users, staffProfiles);
  const now = new Date();
  const user = User.create(
    { name: "Ana Silva", email: "ana@example.com", phone: "81988888888", role, passwordHash: "unused" },
    now,
  );
  await users.add(user);
  if (role !== UserRole.STUDENT) {
    await staffProfiles.add(StaffProfile.create({ userId: user.id, qualification: "Matemática", hiredAt: now }, now));
  }
  return { users, staffProfiles, useCase, user, input: { userId: user.id.toString() } };
}

describe("ViewMyTeacherProfileUseCase", () => {
  it("returns only the teacher's identity and contact information", async () => {
    const { useCase, input } = await setup();

    await expect(useCase.execute(input)).resolves.toStrictEqual({
      userId: input.userId,
      name: "Ana Silva",
      email: "ana@example.com",
      phone: "81988888888",
      role: UserRole.TEACHER,
    });
  });

  it("rejects an invalid user ID", async () => {
    const { useCase } = await setup();

    await expect(useCase.execute({ userId: "invalid" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("rejects a session whose account does not exist", async () => {
    const { useCase } = await setup();

    await expect(useCase.execute({ userId: new UniqueEntityId().toString() })).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
  });

  it.each([UserRole.STUDENT, UserRole.COORDINATOR])("rejects a %s account", async (role) => {
    const { useCase, input } = await setup(role);

    await expect(useCase.execute(input)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("checks account status again on every request", async () => {
    const { useCase, input, user, users } = await setup();
    await useCase.execute(input);
    user.deactivate(new Date());
    await users.save(user);

    await expect(useCase.execute(input)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("requires a staff profile belonging to the authenticated teacher", async () => {
    const { useCase, input, user, staffProfiles } = await setup();
    staffProfiles.remove(user.id);
    await staffProfiles.add(StaffProfile.create({ userId: new UniqueEntityId() }, new Date()));

    await expect(useCase.execute(input)).rejects.toMatchObject({ code: "TEACHER_PROFILE_NOT_FOUND" });
  });
});

import { UserRole, UserStatus } from "../../../domain/identity/enums";
import { classSubjectDatabaseFixture } from "../../../test/class-subject-database-fixture";

describe("PrismaUserRepository.findActiveTeachers", () => {
  const f = classSubjectDatabaseFixture();

  it("requires the teacher role, an active account and a staff profile", async () => {
    await f.actor(UserRole.COORDINATOR);
    await f.actor(UserRole.STUDENT);
    await f.teacher("Sem perfil", UserStatus.ACTIVE, false);
    await f.teacher("Inativo", UserStatus.INACTIVE);
    expect(await f.users.findActiveTeachers()).toEqual([]);
    const eligible = await f.teacher("Ana");
    expect(await f.users.findActiveTeachers()).toEqual([{ id: eligible.id, name: eligible.name }]);
  });
});

import { UserRole } from "../../../domain/identity/enums";
import { subjectFixture, unauthorizedSubjectActors } from "../../../test/subject-fixture";
import { CreateSubjectUseCase } from "./create-subject.use-case";

describe("CreateSubjectUseCase", () => {
  async function setup(role = UserRole.COORDINATOR, inactive = false) {
    const f = await subjectFixture(role, inactive);
    return { ...f, useCase: new CreateSubjectUseCase(f.users, f.subjects) };
  }

  it("stores a new active subject and returns its ID with the default permission", async () => {
    const { subjects, coordinatorId, useCase } = await setup();
    const result = await useCase.execute({ coordinatorId, name: "  Matemática " });
    const saved = await subjects.findByName("matematica");
    expect(result).toEqual({
      subjectId: saved?.id.toString(),
      name: "Matemática",
      isActive: true,
      allowsEssay: false,
    });
  });

  it("can enable essays on creation", async () => {
    const { subjects, coordinatorId, useCase } = await setup();
    await useCase.execute({ coordinatorId, name: "Redação", allowsEssay: true });
    expect((await subjects.findByName("redacao"))?.allowsEssay).toBe(true);
  });

  it.each([" ", "a".repeat(101)])("rejects invalid name %j", async (name) => {
    const { subjects, coordinatorId, useCase } = await setup();
    await expect(useCase.execute({ coordinatorId, name })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(await subjects.findAll()).toHaveLength(0);
  });

  it("rejects a duplicate regardless of accents and case", async () => {
    const { subjects, seed, coordinatorId, useCase } = await setup();
    await seed();
    await expect(useCase.execute({ coordinatorId, name: " MATEMATICA " })).rejects.toMatchObject({
      code: "SUBJECT_ALREADY_EXISTS",
    });
    expect(await subjects.findAll()).toHaveLength(1);
  });

  it.each(unauthorizedSubjectActors)("rejects %s (inactive: %s)", async (role, inactive) => {
    const { coordinatorId, useCase } = await setup(role, inactive);
    const input = { coordinatorId, name: "Física" };
    await expect(useCase.execute(input)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });
});

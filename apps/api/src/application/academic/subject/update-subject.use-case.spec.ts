import { randomUUID } from "node:crypto";
import { UserRole } from "../../../domain/identity/enums";
import { subjectFixture, unauthorizedSubjectActors } from "../../../test/subject-fixture";
import { UpdateSubjectUseCase } from "./update-subject.use-case";

describe("UpdateSubjectUseCase", () => {
  async function setup(role = UserRole.COORDINATOR, inactive = false) {
    const f = await subjectFixture(role, inactive);
    return { ...f, useCase: new UpdateSubjectUseCase(f.users, f.subjects) };
  }

  it("renames a linked subject without changing its identity or essay permission", async () => {
    const { subjects, seed, coordinatorId, useCase } = await setup();
    const subject = await seed("Redação", true);
    const subjectId = subject.id.toString();
    subjects.setUsage(subject.id, { classGroupsCount: 2 });
    const result = await useCase.execute({ coordinatorId, subjectId, name: "  Escrita " });
    expect(result).toEqual({ subjectId, name: "Escrita", isActive: true, allowsEssay: true });
    expect((await subjects.findById(subject.id))?.name).toBe("Escrita");
    expect(await subjects.hasLinks(subject.id)).toBe(true);
  });

  it("can change spelling and toggle essays without conflicting with its own name", async () => {
    const { seed, coordinatorId, useCase } = await setup();
    const subjectId = (await seed()).id.toString();
    const renamed = await useCase.execute({ coordinatorId, subjectId, name: "MATEMÁTICA", allowsEssay: true });
    expect(renamed.allowsEssay).toBe(true);
    const updated = await useCase.execute({ coordinatorId, subjectId, allowsEssay: false });
    expect(updated).toMatchObject({ name: "MATEMÁTICA", allowsEssay: false });
  });

  it("leaves the previous values intact when a new name is taken", async () => {
    const { seed, subjects, coordinatorId, useCase } = await setup();
    const original = await seed();
    await seed("Física");
    const input = { coordinatorId, subjectId: original.id.toString(), name: "fisica", allowsEssay: true };
    await expect(useCase.execute(input)).rejects.toMatchObject({ code: "SUBJECT_ALREADY_EXISTS" });
    expect((await subjects.findById(original.id))?.name).toBe("Matemática");
    expect((await subjects.findById(original.id))?.allowsEssay).toBe(false);
  });

  it.each([{}, { name: " " }, { name: "x".repeat(101) }])("rejects invalid changes %j", async (changes) => {
    const { seed, coordinatorId, useCase } = await setup();
    const subjectId = (await seed()).id.toString();
    await expect(useCase.execute({ coordinatorId, subjectId, ...changes })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
  });

  it("rejects missing subjects", async () => {
    const { coordinatorId, useCase } = await setup();
    await expect(useCase.execute({ coordinatorId, subjectId: randomUUID(), name: "Física" })).rejects.toMatchObject({
      code: "SUBJECT_NOT_FOUND",
    });
  });

  it.each(unauthorizedSubjectActors)("rejects %s (inactive: %s)", async (role, inactive) => {
    const { coordinatorId, useCase } = await setup(role, inactive);
    const input = { coordinatorId, subjectId: randomUUID(), name: "Física" };
    await expect(useCase.execute(input)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });
});

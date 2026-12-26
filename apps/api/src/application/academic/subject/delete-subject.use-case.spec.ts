import { randomUUID } from "node:crypto";
import { UserRole } from "../../../domain/identity/enums";
import { subjectFixture, unauthorizedSubjectActors } from "../../../test/subject-fixture";
import { DeleteSubjectUseCase } from "./delete-subject.use-case";

describe("DeleteSubjectUseCase", () => {
  async function setup(role = UserRole.COORDINATOR, inactive = false) {
    const f = await subjectFixture(role, inactive);
    return { ...f, useCase: new DeleteSubjectUseCase(f.users, f.subjects) };
  }

  it("deletes an unused subject", async () => {
    const { subjects, seed, coordinatorId, useCase } = await setup();
    const subject = await seed();
    await useCase.execute({ coordinatorId, subjectId: subject.id.toString() });
    expect(await subjects.findById(subject.id)).toBeNull();
  });

  it.each([{ classGroupsCount: 1 }, { topicsCount: 1 }, { questionsCount: 1 }])(
    "keeps the subject when linked through %j",
    async (usage) => {
      const { subjects, seed, coordinatorId, useCase } = await setup();
      const subject = await seed();
      subjects.setUsage(subject.id, usage);
      await expect(useCase.execute({ coordinatorId, subjectId: subject.id.toString() })).rejects.toMatchObject({
        code: "SUBJECT_IN_USE",
      });
      expect(await subjects.findById(subject.id)).not.toBeNull();
    },
  );

  it("rejects missing subjects", async () => {
    const { coordinatorId, useCase } = await setup();
    await expect(useCase.execute({ coordinatorId, subjectId: randomUUID() })).rejects.toMatchObject({
      code: "SUBJECT_NOT_FOUND",
    });
  });

  it.each(unauthorizedSubjectActors)("rejects %s (inactive: %s)", async (role, inactive) => {
    const { coordinatorId, useCase } = await setup(role, inactive);
    const input = { coordinatorId, subjectId: randomUUID() };
    await expect(useCase.execute(input)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });
});

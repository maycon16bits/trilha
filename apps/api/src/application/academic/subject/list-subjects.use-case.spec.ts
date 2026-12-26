import { UserRole } from "../../../domain/identity/enums";
import { subjectFixture, unauthorizedSubjectActors } from "../../../test/subject-fixture";
import { ListSubjectsUseCase } from "./list-subjects.use-case";

describe("ListSubjectsUseCase", () => {
  async function setup(role = UserRole.COORDINATOR, inactive = false) {
    const f = await subjectFixture(role, inactive);
    return { ...f, useCase: new ListSubjectsUseCase(f.users, f.subjects) };
  }

  it("returns an empty catalog", async () => {
    const { coordinatorId, useCase } = await setup();
    expect(await useCase.execute({ coordinatorId })).toEqual({ items: [] });
  });

  it("sorts subjects and distinguishes class counts from deletion restrictions", async () => {
    const { subjects, seed, coordinatorId, useCase } = await setup();
    const writing = await seed("Redação", true);
    const math = await seed();
    const physics = await seed("Física");
    const art = await seed("Arte");
    subjects.setUsage(math.id, { classGroupsCount: 2 });
    subjects.setUsage(physics.id, { topicsCount: 1 });
    subjects.setUsage(art.id, { questionsCount: 1 });
    const { items } = await useCase.execute({ coordinatorId });
    expect(items).toEqual([
      expect.objectContaining({ name: "Arte", classGroupsCount: 0, canDelete: false }),
      expect.objectContaining({ name: "Física", classGroupsCount: 0, canDelete: false }),
      expect.objectContaining({ name: "Matemática", classGroupsCount: 2, canDelete: false }),
      {
        subjectId: writing.id.toString(),
        name: "Redação",
        allowsEssay: true,
        isActive: true,
        classGroupsCount: 0,
        canDelete: true,
      },
    ]);
  });

  it("filters by a case and accent insensitive substring", async () => {
    const { seed, coordinatorId, useCase } = await setup();
    await seed();
    await seed("Química");
    const { items } = await useCase.execute({ coordinatorId, search: " Emati " });
    expect(items.map((item) => item.name)).toEqual(["Matemática"]);
    expect(await useCase.execute({ coordinatorId, search: "Geografia" })).toEqual({ items: [] });
  });

  it.each(unauthorizedSubjectActors)("rejects %s (inactive: %s)", async (role, inactive) => {
    const { coordinatorId, useCase } = await setup(role, inactive);
    const input = { coordinatorId };
    await expect(useCase.execute(input)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });
});

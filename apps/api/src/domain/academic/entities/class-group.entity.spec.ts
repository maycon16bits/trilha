import { UniqueEntityId } from "../../shared/unique-entity-id";
import { ClassGroupStatus } from "../enums/class-group-status.enum";
import { ClassGroup } from "./class-group.entity";

describe("ClassGroup", () => {
  it.each([1000, 2027, 9999])("uses school year %i for the name and starts active", (schoolYear) => {
    const now = new Date("2026-12-25T12:00:00Z");
    const group = ClassGroup.create({ schoolYear }, now);
    expect(group.name).toBe(`Pré Universitário - Turma de ${schoolYear}`);
    expect(group.schoolYear).toBe(schoolYear);
    expect(group.status).toBe(ClassGroupStatus.ACTIVE);
    expect(group.isClosed()).toBe(false);
    expect(group.closedAt).toBeNull();
    now.setTime(0);
    group.createdAt.setTime(0);
    expect(group.createdAt.toISOString()).toBe("2026-12-25T12:00:00.000Z");
  });

  it.each([-1, 0, 999, 10000, 2027.1, NaN, Infinity])("rejects an invalid school year %s", (schoolYear) => {
    expect(() => ClassGroup.create({ schoolYear }, new Date())).toThrow("O ano letivo deve ser um número inteiro");
  });

  it("restores historical data without regenerating the name, dates or identity", () => {
    const id = new UniqueEntityId();
    const closedAt = new Date("2025-12-20T22:00:00Z");
    const group = ClassGroup.restore(
      {
        schoolYear: 2025,
        name: "Turma de 2025",
        status: ClassGroupStatus.CLOSED,
        createdAt: new Date("2025-01-10T12:00:00Z"),
        closedAt,
      },
      id,
    );
    closedAt.setTime(0);
    group.closedAt?.setTime(0);
    expect(group.id).toEqual(id);
    expect(group.name).toBe("Turma de 2025");
    expect(group.isClosed()).toBe(true);
    expect(group.closedAt?.toISOString()).toBe("2025-12-20T22:00:00.000Z");
  });
});

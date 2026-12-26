import { Subject, subjectNameKey } from "./subject.entity";

describe("Subject", () => {
  const now = new Date("2026-12-25T12:00:00Z");

  it("keeps the display spelling and starts active without essay permission", () => {
    const subject = Subject.create({ name: "  Matemática  " }, now);
    expect(subject.name).toBe("Matemática");
    expect(subject.isActive).toBe(true);
    expect(subject.allowsEssay).toBe(false);
    expect(subject.createdAt).toEqual(now);
    expect(subject.createdAt).not.toBe(now);
  });

  it("accepts 100 characters after trimming and keeps the same identity on changes", () => {
    const subject = Subject.create({ name: " " + "A".repeat(100) + " ", allowsEssay: true }, now);
    const id = subject.id;
    subject.rename("  Português ");
    subject.setAllowsEssay(false);
    expect(subject.id).toBe(id);
    expect(subject.name).toBe("Português");
    expect(subject.allowsEssay).toBe(false);
    expect(subject.createdAt).toEqual(now);
  });

  it.each(["", " \t ", "a".repeat(101), "\0", "\u0301"])("rejects invalid names on create and rename: %j", (name) => {
    expect(() => Subject.create({ name }, now)).toThrow();
    const subject = Subject.create({ name: "Física" }, now);
    expect(() => subject.rename(name)).toThrow();
    expect(subject.name).toBe("Física");
  });

  it("preserves inactive subjects when restoring data", () => {
    const id = Subject.create({ name: "Química" }, now).id;
    const restored = Subject.restore({ name: "Química", allowsEssay: true, isActive: false, createdAt: now }, id);
    expect(restored.id).toBe(id);
    expect(restored.isActive).toBe(false);
    expect(restored.allowsEssay).toBe(true);
  });

  it.each(["Matemática", " MATEMATICA ", "matema\u0301tica"])("compares %s by normalized name", (name) => {
    expect(subjectNameKey(name)).toBe("matematica");
  });
});

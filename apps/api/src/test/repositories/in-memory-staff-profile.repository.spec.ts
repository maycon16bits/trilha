import { StaffProfile } from "../../domain/identity/entities";
import { UniqueEntityId } from "../../domain/shared/unique-entity-id";
import { InMemoryStaffProfileRepository } from "./in-memory-staff-profile.repository";

describe("InMemoryStaffProfileRepository", () => {
  it("keys the profile by user ID and preserves it on duplicate insertion", async () => {
    const repository = new InMemoryStaffProfileRepository();
    const userId = new UniqueEntityId();
    expect(await repository.findById(userId)).toBeNull();
    const profile = StaffProfile.create({ userId }, new Date());
    await repository.add(profile);
    const duplicate = StaffProfile.create({ userId, qualification: "Matemática" }, new Date());
    await expect(repository.add(duplicate)).rejects.toMatchObject({ code: "STAFF_PROFILE_ALREADY_EXISTS" });
    expect(await repository.findById(userId)).toStrictEqual(profile);
    repository.remove(userId);
    expect(await repository.findById(userId)).toBeNull();
  });
});

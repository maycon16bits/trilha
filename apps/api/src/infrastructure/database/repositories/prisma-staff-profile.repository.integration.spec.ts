import { StaffProfile } from "../../../domain/identity/entities";
import { UserRole } from "../../../domain/identity/enums";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";
import { createPrismaClient } from "../prisma";
import { PrismaStaffProfileRepository } from "./prisma-staff-profile.repository";

describe("PrismaStaffProfileRepository", () => {
  let prisma: ReturnType<typeof createPrismaClient>;

  beforeAll(() => {
    if (!process.env.TEST_DATABASE_URL) throw new Error("TEST_DATABASE_URL não foi configurada");
    prisma = createPrismaClient(process.env.TEST_DATABASE_URL);
  });

  afterAll(async () => {
    await prisma?.$disconnect();
  });

  it("stores the profile under the account ID and rejects a second profile", async () => {
    const repository = new PrismaStaffProfileRepository(prisma);
    const user = await prisma.user.create({
      data: {
        name: "Test Teacher",
        email: "teacher@example.com",
        phone: "81999999999",
        passwordHash: "unused",
        role: UserRole.TEACHER,
      },
    });
    const userId = new UniqueEntityId(user.id);
    expect(await repository.findById(userId)).toBeNull();
    const profile = StaffProfile.create({ userId }, new Date());
    await repository.add(profile);
    const duplicate = StaffProfile.create({ userId, qualification: "Matemática" }, new Date());
    await expect(repository.add(duplicate)).rejects.toMatchObject({ code: "STAFF_PROFILE_ALREADY_EXISTS" });
    expect((await repository.findById(userId))?.toJSON()).toEqual(profile.toJSON());
  });
});

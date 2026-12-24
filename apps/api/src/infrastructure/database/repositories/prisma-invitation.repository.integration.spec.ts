import { UserRole } from "../../../domain/identity/enums";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";
import { invitationRepositoryContract } from "../../../test/repositories/repository.contract";
import { createPrismaClient } from "../prisma";
import { PrismaInvitationRepository } from "./prisma-invitation.repository";

describe("PrismaInvitationRepository contract", () => {
  let prisma: ReturnType<typeof createPrismaClient>;

  beforeAll(() => {
    if (!process.env.TEST_DATABASE_URL) throw new Error("TEST_DATABASE_URL não foi configurada");
    prisma = createPrismaClient(process.env.TEST_DATABASE_URL);
  });

  afterAll(async () => {
    await prisma?.$disconnect();
  });

  invitationRepositoryContract(async () => {
    const account = { name: "Test User", phone: "81999999999", passwordHash: "unused" };
    const coordinator = await prisma.user.create({
      data: { ...account, email: "coord@example.com", role: UserRole.COORDINATOR, staffProfile: { create: {} } },
    });
    const student = await prisma.user.create({
      data: { ...account, email: "student@example.com", role: UserRole.STUDENT },
    });
    return {
      repository: new PrismaInvitationRepository(prisma),
      inviterId: new UniqueEntityId(coordinator.id),
      studentId: new UniqueEntityId(student.id),
    };
  });
});

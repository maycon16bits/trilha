import { AcceptStudentInvitationUseCase } from "../../../application/identity/Student";
import { Invitation } from "../../../domain/identity/entities/invitation.entity";
import { User } from "../../../domain/identity/entities/user.entity";
import { ApprovalStatus, EducationLevel, SchoolSituation, UserRole } from "../../../domain/identity/enums";
import { Email, Phone } from "../../../domain/identity/value-objects";
import { CryptoService } from "../../security/crypto.service";
import { createPrismaClient } from "../prisma";
import { PrismaInvitationRepository } from "./prisma-invitation.repository";
import { PrismaStudentRegistrationRepository } from "./prisma-student-registration.repository";
import { PrismaUserRepository } from "./prisma-user.repository";

describe("Student registration transaction", () => {
  const crypto = new CryptoService();
  let prisma: ReturnType<typeof createPrismaClient>;

  beforeAll(() => {
    const databaseUrl = process.env.TEST_DATABASE_URL;
    if (!databaseUrl) throw new Error("TEST_DATABASE_URL não foi configurada");
    prisma = createPrismaClient(databaseUrl);
  });

  afterAll(async () => {
    await prisma?.$disconnect();
  });

  async function setup(email: string) {
    const now = new Date();
    const users = new PrismaUserRepository(prisma);
    const invitations = new PrismaInvitationRepository(prisma);
    const registrations = new PrismaStudentRegistrationRepository(prisma);
    const coordinator = User.create(
      {
        name: "Coordenação",
        email: `coord-${email}`,
        phone: "81999999999",
        role: UserRole.COORDINATOR,
        passwordHash: "unused",
      },
      now,
    );
    await users.add(coordinator);
    await prisma.staffProfile.create({ data: { userId: coordinator.id.toString() } });

    const token = crypto.generateToken();
    const invitation = Invitation.create(
      {
        role: UserRole.STUDENT,
        email: Email.create(email),
        phone: Phone.create("81999998888"),
        tokenHash: crypto.hashToken(token),
        invitedBy: coordinator.id,
        expiresAt: new Date(now.getTime() + 60_000),
      },
      now,
    );
    await invitations.add(invitation);

    const input = {
      token,
      name: "Maria Silva",
      password: "senha1234",
      birthDate: new Date("2005-01-01"),
      educationLevel: EducationLevel.HIGH_SCHOOL_3,
      schoolName: "Escola Estadual",
      schoolSituation: SchoolSituation.STUDYING,
      emergencyContact: { name: "Joana Silva", relationship: "mãe", phone: "81988887777", isGuardian: true },
    };
    return {
      invitation,
      input,
      users,
      registrations,
      useCase: new AcceptStudentInvitationUseCase(invitations, crypto, users, registrations),
    };
  }

  it("commits the account, profile, emergency contact and invitation together", async () => {
    const { invitation, input, useCase } = await setup("registration@example.com");
    const { userId } = await useCase.execute(input);

    await expect(
      prisma.user.findUnique({
        where: { id: userId },
        include: { student: { include: { emergencyContact: true } }, invitation: true },
      }),
    ).resolves.toMatchObject({
      email: invitation.email.value,
      student: { approvalStatus: ApprovalStatus.PENDING, emergencyContact: { name: "Joana Silva" } },
      invitation: { id: invitation.id.toString(), usedAt: expect.any(Date) },
    });
  });

  it("rolls back the account and profile when the final update detects a revoked invitation", async () => {
    const { invitation, input, registrations, useCase, users } = await setup("rollback@example.com");
    const save = registrations.save.bind(registrations);
    let studentId: string | undefined;
    jest.spyOn(registrations, "save").mockImplementationOnce(async (user, student, acceptedInvitation) => {
      await prisma.invitation.update({
        where: { id: invitation.id.toString() },
        data: { revokedAt: new Date() },
      });
      studentId = student.id.toString();
      return save(user, student, acceptedInvitation);
    });

    await expect(useCase.execute(input)).rejects.toMatchObject({ code: "INVITATION_UPDATE_CONFLICT" });
    if (!studentId) throw new Error("O cadastro não chegou à etapa de persistência");
    await expect(prisma.student.findUnique({ where: { userId: studentId } })).resolves.toBeNull();
    await expect(users.findByEmail(invitation.email)).resolves.toBeNull();
  });
});

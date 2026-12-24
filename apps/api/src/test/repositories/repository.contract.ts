import { randomBytes, randomUUID } from "node:crypto";
import { Invitation } from "../../domain/identity/entities/invitation.entity";
import { UserRole } from "../../domain/identity/enums";
import type { InvitationRepository } from "../../domain/identity/repositories/invitation.repository";
import { Email, Phone } from "../../domain/identity/value-objects";
import { UniqueEntityId } from "../../domain/shared/unique-entity-id";

const now = new Date("2026-12-06T19:00:00Z");
const expiresAt = new Date("2026-12-07T19:00:00Z");

export function invitationRepositoryContract(
  setup: () =>
    | {
        repository: InvitationRepository;
        inviterId: UniqueEntityId;
        studentId: UniqueEntityId;
      }
    | Promise<{
        repository: InvitationRepository;
        inviterId: UniqueEntityId;
        studentId: UniqueEntityId;
      }>,
) {
  let fixture: Awaited<ReturnType<typeof setup>>;
  beforeEach(async () => {
    fixture = await setup();
  });

  function makeInvitation(
    email = Email.create(`${randomUUID()}@example.com`),
    startsAt = now,
    endsAt = expiresAt,
    role = UserRole.STUDENT,
  ) {
    return Invitation.create(
      {
        email,
        phone: Phone.create("81999999999"),
        role,
        tokenHash: randomBytes(32).toString("hex"),
        invitedBy: fixture.inviterId,
        expiresAt: endsAt,
      },
      startsAt,
    );
  }

  it("lists student and teacher invitations separately, including closed invitations", async () => {
    const { repository } = fixture;
    const student = makeInvitation();
    const teacher = makeInvitation(Email.create("teacher@example.com"), now, expiresAt, UserRole.TEACHER);
    await repository.add(student);
    expect(await repository.findTeacherInvitations()).toEqual([]);
    await repository.add(teacher);
    expect((await repository.findStudentInvitations()).map((item) => item.toJSON())).toEqual([student.toJSON()]);
    expect((await repository.findTeacherInvitations()).map((item) => item.toJSON())).toEqual([teacher.toJSON()]);
    teacher.revoke(now);
    await repository.save(teacher);
    expect((await repository.findTeacherInvitations()).map((item) => item.toJSON())).toEqual([teacher.toJSON()]);
  });

  it("prevents overlapping invitations across roles for the same email", async () => {
    const { repository } = fixture;
    const student = makeInvitation();
    const teacher = makeInvitation(student.email, now, expiresAt, UserRole.TEACHER);
    await repository.add(student);
    await expect(repository.add(teacher)).rejects.toMatchObject({ code: "INVITATION_ALREADY_OPEN" });
    expect(await repository.findTeacherInvitations()).toEqual([]);
  });

  it("restaura o convite pelo hash e inclui somente o período de validade na busca por e-mail", async () => {
    const { repository } = fixture;
    const invitation = makeInvitation();
    expect(await repository.findByTokenHash(invitation.tokenHash)).toBeNull();
    await repository.add(invitation);
    expect((await repository.findByTokenHash(invitation.tokenHash))?.toJSON()).toEqual(invitation.toJSON());
    expect((await repository.findOpenByEmail(invitation.email, now))?.tokenHash).toBe(invitation.tokenHash);
    expect(await repository.findOpenByEmail(invitation.email, expiresAt)).toBeNull();
    expect(await repository.findOpenByEmail(invitation.email, new Date(now.getTime() - 1))).toBeNull();
    expect(await repository.findOpenByEmail(Email.create("outro@example.com"), now)).toBeNull();
  });

  it("persiste a revogação apenas no save e recusa sobrescrita de convite revogado", async () => {
    const { repository } = fixture;
    const invitation = makeInvitation();
    await repository.add(invitation);
    const loaded = (await repository.findByTokenHash(invitation.tokenHash))!;
    loaded.revoke(now);
    expect(await repository.findOpenByEmail(invitation.email, now)).not.toBeNull();
    await repository.save(loaded);
    expect(await repository.findOpenByEmail(invitation.email, now)).toBeNull();
    expect((await repository.findByTokenHash(invitation.tokenHash))?.revokedAt).toEqual(now);
    await expect(repository.save(invitation)).rejects.toMatchObject({ code: "INVITATION_UPDATE_CONFLICT" });
  });

  it("exclui da busca por e-mail um convite usado e mantém o vínculo com a conta", async () => {
    const { repository, studentId } = fixture;
    const invitation = makeInvitation();
    await repository.add(invitation);
    invitation.accept(studentId, now);
    await repository.save(invitation);
    expect(await repository.findOpenByEmail(invitation.email, now)).toBeNull();
    expect((await repository.findByTokenHash(invitation.tokenHash))?.userId?.toString()).toBe(studentId.toString());
  });

  it("recusa gravações concorrentes sobrepostas e aceita novo convite após expirar", async () => {
    const { repository } = fixture;
    const first = makeInvitation();
    const second = makeInvitation(first.email);
    const results = await Promise.allSettled([repository.add(first), repository.add(second)]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    const rejection = results.find((result) => result.status === "rejected");
    expect(rejection?.reason).toMatchObject({ code: "INVITATION_ALREADY_OPEN" });

    const next = makeInvitation(first.email, expiresAt, new Date("2026-12-08T19:00:00Z"));
    await repository.add(next);
    expect((await repository.findOpenByEmail(first.email, expiresAt))?.tokenHash).toBe(next.tokenHash);
  });
}

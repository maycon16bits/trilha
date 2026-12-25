import { InvitationStatus, UserRole } from "../../../domain/identity/enums";
import { invitationFixture, unauthorizedInvitationActors } from "../../../test/invitation-fixture";
import { ListTeacherInvitationsUseCase } from "./list-teacher-invitations.use-case";

describe("ListTeacherInvitationsUseCase", () => {
  async function setup(role = UserRole.COORDINATOR, inactive = false) {
    const f = await invitationFixture(role, inactive);
    const useCase = new ListTeacherInvitationsUseCase(f.users, f.invitations);
    return { ...f, useCase, coordinatorId: f.coordinator.id.toString() };
  }

  it("returns an empty page when only student invitations exist", async () => {
    const { seed, useCase, coordinatorId } = await setup();
    await seed();
    expect(await useCase.execute({ coordinatorId })).toEqual({
      items: [],
      pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
    });
  });

  it("returns only public summary fields for each teacher invitation status", async () => {
    const { seed, useCase, coordinatorId } = await setup();
    await seed();
    for (const state of ["open", "used", "revoked", "expired"] as const) {
      const { invitation } = await seed(state, false, UserRole.TEACHER, state + "@example.com");
      const page = await useCase.execute({ coordinatorId, status: state.toUpperCase() });
      expect(page.items).toEqual([
        {
          invitationId: invitation.id.toString(),
          email: invitation.email.value,
          status: state.toUpperCase(),
          createdAt: invitation.createdAt,
          expiresAt: invitation.expiresAt,
        },
      ]);
    }
    expect((await useCase.execute({ coordinatorId })).pagination.total).toBe(4);
  });

  it("filters before pagination and breaks timestamp ties by invitation ID", async () => {
    const { seed, useCase, coordinatorId } = await setup();
    const old = await seed("open", false, UserRole.TEACHER, "first@example.com");
    const other = await seed("open", false, UserRole.TEACHER, "second@example.com");
    await seed("revoked", false, UserRole.TEACHER, "revoked@example.com");
    const ids = [old.input.invitationId, other.input.invitationId].sort((a, b) => a.localeCompare(b));
    const options = { coordinatorId, status: InvitationStatus.OPEN, limit: 1 };
    const first = await useCase.execute(options);
    const second = await useCase.execute({ ...options, page: 2 });
    expect(first.pagination).toEqual({ page: 1, limit: 1, total: 2, totalPages: 2 });
    expect([first.items[0]?.invitationId, second.items[0]?.invitationId]).toEqual(ids);
  });

  it.each([{ page: -1 }, { page: 0.5 }, { limit: 0 }, { limit: 101 }, { status: "PENDING" }])(
    "rejects invalid list options %j",
    async (options) => {
      const { coordinatorId, useCase } = await setup();
      await expect(useCase.execute({ coordinatorId, ...options })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    },
  );

  it.each(unauthorizedInvitationActors)("rejects %s (inactive: %s)", async (role, inactive) => {
    const { coordinatorId, useCase } = await setup(role, inactive);
    await expect(useCase.execute({ coordinatorId })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });
});

import {
  contacts,
  createTeacherInvitationsTestApp,
  teacherRoute,
} from "../../../test/create-teacher-invitations-test-app";
import { expectResponse, type PaginatedResponse } from "../../../test/make-request";

describe("GET /teacher-invitations (Prisma)", () => {
  const f = createTeacherInvitationsTestApp();

  it("keeps the teacher list, student applications and student search separate", async () => {
    const student = await f.issue("student@example.com", "/invitations");
    expect((await expectResponse<PaginatedResponse>(f.get(teacherRoute), 200)).body.items).toEqual([]);
    const teacher = await f.issue();
    const response = await expectResponse<PaginatedResponse>(f.get(teacherRoute), 200, {
      headers: { "Cache-Control": "no-store" },
    });
    expect(response.body).toEqual({
      items: [
        {
          invitationId: teacher.id,
          email: contacts.email,
          status: "OPEN",
          createdAt: expect.any(String),
          expiresAt: teacher.expiresAt,
        },
      ],
      pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
    });
    expect(JSON.stringify(response.body)).not.toContain(teacher.token);
    const applications = await expectResponse<PaginatedResponse>(f.get("/student-applications"), 200);
    expect(applications.body.items).toEqual([expect.objectContaining({ invitationId: student.id })]);
    expect(applications.body.pagination.total).toBe(1);
    const search = await expectResponse<PaginatedResponse>(
      { ...f.post("/student-applications/search"), body: { search: contacts.email } },
      200,
    );
    expect(search.body.items).toEqual([]);
    expect(search.body.pagination.total).toBe(0);
  });

  it("filters by derived status before paging from newest to oldest", async () => {
    const oldest = await f.issue("oldest@example.com");
    await f.prisma.invitation.update({
      where: { id: oldest.id },
      data: { createdAt: new Date(Date.now() - 60_000) },
    });
    const latest = await f.issue("latest@example.com");
    const revoked = await f.seed("revoked");
    const first = await expectResponse<PaginatedResponse>(
      { ...f.get(teacherRoute), query: { status: "OPEN", page: 1, limit: 1 } },
      200,
    );
    const second = await expectResponse<PaginatedResponse>(
      { ...f.get(teacherRoute), query: { status: "OPEN", page: 2, limit: 1 } },
      200,
    );
    expect(first.body.items).toEqual([expect.objectContaining({ invitationId: latest.id })]);
    expect(second.body.items).toEqual([expect.objectContaining({ invitationId: oldest.id })]);
    expect(second.body.pagination).toEqual({ page: 2, limit: 1, total: 2, totalPages: 2 });
    const closed = await expectResponse<PaginatedResponse>(
      { ...f.get(teacherRoute), query: { status: "REVOKED" } },
      200,
    );
    expect(closed.body.items).toEqual([expect.objectContaining({ invitationId: revoked.id })]);
  });

  it.each(["page=0", "page=1.5", "limit=101", "status=PENDING", "status=OPEN&status=USED"])(
    "rejects invalid query parameters: %s",
    async (query) => {
      await expectResponse(f.get(teacherRoute + "?" + query), 400);
    },
  );
});

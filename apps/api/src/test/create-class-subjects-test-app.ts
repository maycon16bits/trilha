import { UserRole } from "../domain/identity/enums";
import { classSubjectDatabaseFixture } from "./class-subject-database-fixture";
import { createClassGroupsTestApp } from "./create-class-groups-test-app";
import { bearerHeaders } from "./make-request";

export function createClassSubjectsTestApp() {
  const base = createClassGroupsTestApp();
  const f = classSubjectDatabaseFixture(base);
  const path = (id: string) => "/class-groups/" + id + "/subjects";

  async function gradeApi() {
    const jwt = await base.tokenFor(UserRole.COORDINATOR);
    return {
      teachers: () => ({ method: "get", path: "/teachers/active", headers: bearerHeaders(jwt) }) as const,
      list: (id: string) => ({ method: "get", path: path(id), headers: bearerHeaders(jwt) }) as const,
      assign: (id: string) => ({ method: "post", path: path(id), headers: bearerHeaders(jwt) }) as const,
      change: (id: string, link: string) =>
        ({ method: "patch", path: path(id) + "/" + link, headers: bearerHeaders(jwt) }) as const,
      deleteSubject: (id: string) =>
        ({ method: "delete", path: "/subjects/" + id, headers: bearerHeaders(jwt) }) as const,
    };
  }

  return { ...base, ...f, gradeApi, path };
}

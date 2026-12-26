import request from "supertest";
import { UserRole } from "../domain/identity/enums";
import { classSubjectDatabaseFixture } from "./class-subject-database-fixture";
import { createClassGroupsTestApp } from "./create-class-groups-test-app";

export function createClassSubjectsTestApp() {
  const base = createClassGroupsTestApp();
  const f = classSubjectDatabaseFixture(base);
  const path = (id: string) => "/class-groups/" + id + "/subjects";

  async function gradeApi() {
    const jwt = await base.tokenFor(UserRole.COORDINATOR);
    const client = () => request(base.app);
    return {
      teachers: () => client().get("/teachers/active").auth(jwt, { type: "bearer" }),
      list: (id: string) => client().get(path(id)).auth(jwt, { type: "bearer" }),
      assign: (id: string) => client().post(path(id)).auth(jwt, { type: "bearer" }),
      change: (id: string, link: string) => client().patch(path(id) + "/" + link).auth(jwt, { type: "bearer" }),
      deleteSubject: (id: string) => client().delete("/subjects/" + id).auth(jwt, { type: "bearer" }),
    };
  }

  return { ...base, ...f, gradeApi, path };
}

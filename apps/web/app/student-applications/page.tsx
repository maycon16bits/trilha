import { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { sessionCookie } from "../api";
import { searchApplications } from "./search";
import { ApplicationList } from "./application-list";
import { applicationQuery, statuses, type ApplicationFilters } from "./filters";

async function InitialList({ filters }: { filters: ApplicationFilters }) {
  return <ApplicationList initial={await searchApplications(filters)} />;
}

export default async function StudentApplicationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const token = (await cookies()).get(sessionCookie)?.value;
  if (!token) redirect("/?session=invalid");

  const input = await searchParams;
  if (input.search !== undefined) redirect("/student-applications");
  const status = typeof input.status === "string" && Object.hasOwn(statuses, input.status) ? input.status : "";
  const requestedPage = typeof input.page === "string" ? Number(input.page) : 1;
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;

  const filters = { search: "", status, page };

  return (
    <>
      <p className="overline">Coordenação</p>
      <h1>Candidaturas</h1>
      <p className="intro">Acompanhe convites e inscrições do processo seletivo.</p>
      <section className="panel" aria-labelledby="list-title">
        <Suspense key={applicationQuery(filters)} fallback={
          <p className="notice" role="status">Carregando inscrições e convites…</p>
        }>
          <InitialList filters={filters} />
        </Suspense>
      </section>
    </>
  );
}

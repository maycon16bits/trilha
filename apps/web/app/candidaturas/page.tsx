import { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { sessionCookie } from "../api";
import { ApplicationFilterForm } from "./application-filter-form";
import { ApplicationList } from "./application-list";
import { applicationQuery, statuses } from "./filters";

export default async function CandidaturasPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const token = (await cookies()).get(sessionCookie)?.value;
  if (!token) redirect("/?sessao=invalida");

  const input = await searchParams;
  const search = typeof input.search === "string" ? input.search.trim() : "";
  const status = typeof input.status === "string" && Object.hasOwn(statuses, input.status) ? input.status : "";
  const requestedPage = typeof input.page === "string" ? Number(input.page) : 1;
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;

  const filters = { search, status, page };

  return (
    <>
      <p className="overline">Coordenação</p>
      <h1>Candidaturas</h1>
      <p className="intro">Acompanhe convites e inscrições do processo seletivo.</p>
      <section className="panel" aria-labelledby="list-title">
        <div className="application-list-header">
          <h2 id="list-title">Inscrições e convites</h2>
          <ApplicationFilterForm search={search} status={status} />
        </div>
        <Suspense key={applicationQuery(filters)} fallback={
          <p className="notice" role="status">Carregando inscrições e convites…</p>
        }>
          <ApplicationList token={token} filters={filters} />
        </Suspense>
      </section>
    </>
  );
}

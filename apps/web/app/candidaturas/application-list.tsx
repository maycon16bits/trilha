"use client";

import { useActionState, useTransition } from "react";
import { ApplicationDetails } from "./application-details";
import { ApplicationFilterForm } from "./application-filter-form";
import { statuses, type ApplicationFilters } from "./filters";
import { NewInvitation } from "../_coordinator/new-invitation";
import { searchApplications } from "./search";

const dateFormatter = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Recife" });

type ListState = Awaited<ReturnType<typeof searchApplications>>;

export function ApplicationList({ initial }: { initial: ListState }) {
  const [{ result, filters }, run, pending] = useActionState(
    (_previous: ListState, input: ApplicationFilters) => searchApplications(input),
    initial,
  );
  const [refreshing, startRefresh] = useTransition();
  const { page, search, status } = filters;
  function refresh() {
    startRefresh(() => run(filters));
  }

  function changePage(target: number) {
    return () => run({ ...filters, page: target });
  }

  return (
    <>
      <div className="application-list-header">
        <div className="list-heading">
          <h2 id="list-title">Inscrições e convites</h2>
          <NewInvitation kind="student" disabled={pending} onCreated={refresh} />
        </div>
        <ApplicationFilterForm search={search} status={status} run={run} pending={pending} />
      </div>
      {pending && !refreshing ? (
        <p className="notice" role="status">Carregando inscrições e convites…</p>
      ) : !result ? (
        <form className="notice error" role="alert" action={changePage(page)}>Não foi possível carregar as candidaturas. <button>Tentar novamente</button></form>
      ) : result.items.length === 0 ? (
        <p className="notice">{search || status ? "Nenhuma inscrição encontrada com esses filtros." : "Ainda não há inscrições ou convites."}</p>
      ) : (
        <>
          <div className="table-wrap" aria-busy={refreshing}>
            <table>
              <thead><tr><th scope="col">Candidato</th><th scope="col">Status</th><th scope="col">Envio ou convite</th><th scope="col">Ação</th></tr></thead>
              <tbody>{result.items.map(item => {
                const [label, tone] = statuses[item.status];
                const date = item.submittedAt ?? item.invitedAt;
                return (
                  <tr key={item.studentId ?? item.invitationId ?? item.email}>
                    <td><strong>{item.name ?? "Convite de aluno"}</strong><small>{item.email}</small></td>
                    <td><span className={"pill " + tone}>{label}</span></td>
                    <td>{date ? <time dateTime={date}>{dateFormatter.format(new Date(date))}</time> : "—"}</td>
                    <td><ApplicationDetails item={item} onChanged={refresh} /></td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
          <footer className="pagination">
            <span>{result.pagination.total} registro(s) · Página {result.pagination.page} de {result.pagination.totalPages}</span>
            {result.pagination.totalPages > 1 && (
              <nav aria-label="Paginação">
                {page > 1 && <form action={changePage(page - 1)}><button>Anterior</button></form>}
                {page < result.pagination.totalPages && <form action={changePage(page + 1)}><button>Próxima</button></form>}
              </nav>
            )}
          </footer>
        </>
      )}
    </>
  );
}

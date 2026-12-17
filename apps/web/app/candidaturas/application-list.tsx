import Link from "next/link";
import { redirect } from "next/navigation";
import { apiRequest } from "../api";
import { applicationQuery, statuses, type ApplicationFilters } from "./filters";

type Status = keyof typeof statuses;
type CandidateList = {
  items: {
    studentId: string | null;
    invitationId: string | null;
    name: string | null;
    email: string;
    status: Status;
    submittedAt: string | null;
    invitedAt: string | null;
  }[];
  pagination: { page: number; total: number; totalPages: number };
};

const dateFormatter = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Recife" });

export async function ApplicationList({ token, filters }: { token: string; filters: ApplicationFilters }) {
  const { page, search, status } = filters;
  const query = (targetPage: number) => applicationQuery({ ...filters, page: targetPage });

  const response = await apiRequest("/student-applications?" + query(page), {
    headers: { Authorization: "Bearer " + token },
  });
  if (response?.status === 401 || response?.status === 403) redirect("/?sessao=invalida");

  const result: CandidateList | null = response?.ok ? await response.json().catch(() => null) : null;
  if (result && page > Math.max(1, result.pagination.totalPages)) {
    redirect("/candidaturas?" + query(Math.max(1, result.pagination.totalPages)));
  }

  return (
    <>
      {!result ? (
        <p className="notice error" role="alert">Não foi possível carregar as candidaturas. <Link href={"/candidaturas?" + query(page)}>Tentar novamente</Link></p>
      ) : result.items.length === 0 ? (
        <p className="notice">{search || status ? "Nenhuma inscrição encontrada com esses filtros." : "Ainda não há inscrições ou convites."}</p>
      ) : (
        <>
          <div className="table-wrap">
            <table>
              <thead><tr><th scope="col">Candidato</th><th scope="col">Status</th><th scope="col">Envio ou convite</th></tr></thead>
              <tbody>{result.items.map(item => {
                const [label, tone] = statuses[item.status];
                const date = item.submittedAt ?? item.invitedAt;
                return (
                  <tr key={item.studentId ?? item.invitationId ?? item.email}>
                    <td><strong>{item.name ?? "Convite de aluno"}</strong><small>{item.email}</small></td>
                    <td><span className={"pill " + tone}>{label}</span></td>
                    <td>{date ? <time dateTime={date}>{dateFormatter.format(new Date(date))}</time> : "—"}</td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
          <footer className="pagination">
            <span>{result.pagination.total} registro(s) · Página {result.pagination.page} de {result.pagination.totalPages}</span>
            {result.pagination.totalPages > 1 && (
              <nav aria-label="Paginação">
                {page > 1 && <Link href={"/candidaturas?" + query(page - 1)} scroll={false}>Anterior</Link>}
                {page < result.pagination.totalPages && <Link href={"/candidaturas?" + query(page + 1)} scroll={false}>Próxima</Link>}
              </nav>
            )}
          </footer>
        </>
      )}
    </>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { InvitationDetails } from "../_coordinator/invitation-details";
import { NewInvitation } from "../_coordinator/new-invitation";
import { teacherStatuses, type InvitationStatus, type InvitationSummary } from "../_coordinator/invitations";

const date = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Recife" });
const pageSize = 8;
type Filter = InvitationStatus | "";
type Props = { items: InvitationSummary[]; error?: never } | { items?: never; error: string };

const cards = [
  { status: "", label: "Todos os convites", icon: "M3 5h18v14H3z M3 6l9 7 9-7" },
  { status: "OPEN", label: "Em aberto", icon: "M21 3 15 21l-4-8-8-4 18-6ZM11 13 21 3" },
  { status: "USED", label: "Aceitos", icon: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0m-13 0 3 3 5-6" },
  { status: "EXPIRED", label: "Expirados", icon: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2" },
] as const;

export function TeacherInvitations({ items, error }: Props) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<Filter>("");
  const [page, setPage] = useState(1);

  function updateStatus(next: Filter) {
    setStatus(next);
    setPage(1);
  }

  function clearFilters() {
    setSearch("");
    updateStatus("");
  }

  function refresh() {
    startRefresh(() => router.refresh());
  }

  function showNewest() {
    clearFilters();
    refresh();
  }

  if (!items) {
    return (
      <>
        <h1>Convites docentes</h1>
        <div className="notice error list-heading" role="alert">
          {error}
          <button type="button" onClick={refresh} disabled={refreshing}>
            {refreshing ? "Carregando…" : "Tentar novamente"}
          </button>
        </div>
      </>
    );
  }

  const term = search.trim().toLowerCase();
  const filtered = items.filter((item) =>
    (!status || item.status === status) && item.email.toLowerCase().includes(term),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const current = Math.min(page, pages);
  const offset = (current - 1) * pageSize;
  const visible = filtered.slice(offset, offset + pageSize);

  return (
    <div className="teacher-invitations" aria-busy={refreshing}>
      <div className="list-heading teacher-heading">
        <div>
          <p className="overline">Coordenação</p>
          <h1>Convites docentes</h1>
          <p className="intro">Gerencie o acesso dos professores ao Trilha.</p>
        </div>
        <NewInvitation kind="teacher" disabled={refreshing} onCreated={showNewest} />
      </div>

      <div className="invitation-metrics" role="group" aria-label="Filtrar convites por situação">
        {cards.map((card) => (
          <button key={card.status} type="button" aria-pressed={status === card.status}
            onClick={() => updateStatus(card.status)}>
            <span>{card.label}<strong>
              {card.status ? items.filter((item) => item.status === card.status).length : items.length}
            </strong></span>
            <span className={card.status ? teacherStatuses[card.status][1] : "total-icon"}>
              <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none"
                stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d={card.icon} />
              </svg>
            </span>
          </button>
        ))}
      </div>

      <section className="panel" aria-labelledby="teacher-list-title">
        <div className="application-list-header">
          <div className="list-heading">
            <h2 id="teacher-list-title">Convites enviados</h2>
            <button className="refresh-invitations" type="button" onClick={refresh} disabled={refreshing}>
              {refreshing ? "Atualizando…" : "Atualizar lista"}
            </button>
          </div>
          <div className="teacher-filters">
            <label>
              <span className="sr-only">Buscar por e-mail</span>
              <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none"
                stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <circle cx="10" cy="10" r="7" /><path d="m15 15 6 6" />
              </svg>
              <input type="search" autoComplete="off" maxLength={254} placeholder="Buscar por e-mail"
                value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
            </label>
            <select aria-label="Situação do convite" value={status} onChange={(event) => updateStatus(event.target.value as Filter)}>
              <option value="">Todas as situações</option>
              {Object.entries(teacherStatuses).map(([value, [label]]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>
        </div>

        {items.length === 0 ? (
          <p role="status" className="notice">Nenhum convite docente enviado. Use “Novo convite” para convidar um professor.</p>
        ) : !visible.length ? (
          <div className="notice list-heading" role="status">
            Nenhum convite encontrado.
            <button type="button" onClick={clearFilters}>Limpar filtros</button>
          </div>
        ) : (
          <>
            <table aria-labelledby="teacher-list-title">
              <thead>
                <tr>
                  <th scope="col">E-mail do professor</th>
                  <th scope="col">Situação</th>
                  <th scope="col">Criado em</th>
                  <th scope="col">Validade</th>
                  <th scope="col" className="sr-only">Ação</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((item) => {
                  const [label, tone] = teacherStatuses[item.status];
                  return (
                    <tr key={item.invitationId}>
                      <td><strong>{item.email}</strong></td>
                      <td><span className={"pill " + tone}>{label}</span></td>
                      <td><span className="mobile-label">Criado em </span>
                        <time dateTime={item.createdAt}>{date.format(new Date(item.createdAt))}</time>
                      </td>
                      <td><span className="mobile-label">Validade </span>
                        <time dateTime={item.expiresAt}>{date.format(new Date(item.expiresAt))}</time>
                      </td>
                      <td>
                        <InvitationDetails kind="teacher" invitationId={item.invitationId} email={item.email}
                          onChanged={(action) => action === "reissue" ? showNewest() : refresh()} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <footer className="pagination">
              <span role="status">{offset + 1}–{offset + visible.length} de {filtered.length} · Página {current} de {pages}</span>
              {pages > 1 && (
                <nav aria-label="Paginação dos convites docentes">
                  {current > 1 && <button type="button" onClick={() => setPage(current - 1)}>Anterior</button>}
                  {current < pages && <button type="button" onClick={() => setPage(current + 1)}>Próxima</button>}
                </nav>
              )}
            </footer>
          </>
        )}
      </section>
    </div>
  );
}

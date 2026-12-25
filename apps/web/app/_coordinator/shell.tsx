import Link from "next/link";
import type { ReactNode } from "react";
import { logout } from "../actions";
import { Brand } from "../brand";

const sections = [
  { href: "/student-applications", label: "Candidaturas", title: "Processo seletivo" },
  { href: "/teacher-invitations", label: "Convites docentes", title: "Equipe docente" },
] as const;

type Props = { active: (typeof sections)[number]["href"]; children: ReactNode };

export function CoordinatorShell({ active, children }: Props) {
  return (
    <div className="layout">
      <aside className="navigation">
        <Brand />
        <p>Área da coordenação</p>
        <nav aria-label="Coordenação">
          {sections.map(({ href, label }) => (
            <Link key={href} href={href} aria-current={active === href ? "page" : undefined} prefetch={false}>
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
                strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {href === "/student-applications" ? (
                  <path d="M8 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3M8 3h8v4H8zM8 12h8m-8 4h5" />
                ) : (
                  <path d="M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM2 7l10 7L22 7" />
                )}
              </svg>
              {label}
            </Link>
          ))}
        </nav>
        <form action={logout}><button className="sign-out">Sair</button></form>
      </aside>
      <div className="workspace">
        <header className="top">
          <span>{sections.find(({ href }) => href === active)?.title}</span>
          <span>Coordenação</span>
        </header>
        <main className="dashboard">{children}</main>
      </div>
    </div>
  );
}

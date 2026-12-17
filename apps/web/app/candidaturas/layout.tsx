import Link from "next/link";
import type { ReactNode } from "react";
import { logout } from "../actions";
import { Brand } from "../brand";

export default function CandidaturasLayout({ children }: { children: ReactNode }) {
  return (
    <div className="layout">
      <aside className="navigation">
        <Brand />
        <p>Área da coordenação</p>
        <nav aria-label="Coordenação"><Link href="/candidaturas" aria-current="page">Candidaturas</Link></nav>
        <form action={logout}><button className="sign-out">Sair</button></form>
      </aside>
      <div className="workspace">
        <header className="top"><span>Processo seletivo</span><span>Coordenação</span></header>
        <main className="dashboard">
          {children}
        </main>
      </div>
    </div>
  );
}

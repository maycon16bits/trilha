import type { Metadata } from "next";
import Link from "next/link";
import { Brand } from "../brand";
import { InvitationRegistration } from "./registration-form";

export const metadata: Metadata = {
  title: "Criar conta de aluno | Trilha",
};

export default function InvitationPage() {
  return (
    <div className="student-layout">
      <header className="student-header">
        <Brand />
        <Link href="/?area=student">Já tenho conta</Link>
      </header>
      <main className="registration-main">
        <p className="overline">Inscrição · Pré-vestibular Trilha</p>
        <h1>Criar conta de aluno</h1>
        <p className="intro">Preencha seus dados para enviar a candidatura à coordenação.</p>
        <InvitationRegistration kind="student" />
      </main>
    </div>
  );
}

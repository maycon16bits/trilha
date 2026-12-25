import type { Metadata } from "next";
import Link from "next/link";
import { Brand } from "../../brand";
import { InvitationRegistration } from "../registration-form";

export const metadata: Metadata = { title: "Criar conta docente | Trilha" };

export default function TeacherInvitationPage() {
  return (
    <div className="student-layout">
      <header className="student-header">
        <Brand />
        <Link href="/?area=professor">Já tenho conta</Link>
      </header>
      <main className="registration-main">
        <p className="overline">Convite para professor</p>
        <h1>Criar conta docente</h1>
        <p className="intro">Confira os contatos informados pela coordenação e complete seu cadastro.</p>
        <InvitationRegistration kind="teacher" />
      </main>
    </div>
  );
}

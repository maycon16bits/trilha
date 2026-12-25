import { Brand } from "../brand";

export default function LoadingTeacherPage() {
  return (
    <main className="student-main">
      <Brand />
      <p role="status" className="notice">Carregando a área do professor…</p>
    </main>
  );
}

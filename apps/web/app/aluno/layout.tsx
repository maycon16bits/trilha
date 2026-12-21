import { logout } from "../actions";
import { Brand } from "../brand";

export default function StudentLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="student-layout">
      <header className="student-header">
        <Brand />
        <form action={logout}><button>Sair</button></form>
      </header>
      {children}
    </div>
  );
}

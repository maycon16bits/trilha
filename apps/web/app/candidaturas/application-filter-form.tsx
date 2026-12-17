import Form from "next/form";
import Link from "next/link";
import { statuses } from "./filters";

export function ApplicationFilterForm({ search, status }: { search: string; status: string }) {
  return (
    <Form action="/candidaturas" scroll={false} className="filters">
      <label>Buscar por nome ou e-mail<input key={search} name="search" type="search" defaultValue={search} placeholder="Nome ou e-mail" /></label>
      <label>Status<select key={status} name="status" defaultValue={status}>
        <option value="">Todos os status</option>
        {Object.entries(statuses).map(([value, [label]]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      <button className="primary">Filtrar</button>
      {(search || status) && <Link href="/candidaturas" scroll={false}>Limpar</Link>}
    </Form>
  );
}

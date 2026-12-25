import { statuses, type ApplicationFilters } from "./filters";

type Props = {
  search: string;
  status: string;
  run: (filters: ApplicationFilters) => void;
  pending: boolean;
};

export function ApplicationFilterForm({ search, status, run, pending }: Props) {
  function submit(form: FormData) {
    const clear = form.has("clear");
    run({
      search: clear ? "" : String(form.get("search") ?? ""),
      status: clear ? "" : String(form.get("status") ?? ""),
      page: 1,
    });
  }
  return (
    <form action={submit} className="filters">
      <label>Buscar por nome ou e-mail<input key={search} name="search" type="search" maxLength={254} autoComplete="off" defaultValue={search} placeholder="Nome ou e-mail" /></label>
      <label>Status<select key={status} name="status" defaultValue={status}>
        <option value="">Todos os status</option>
        {Object.entries(statuses).map(([value, [label]]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      <button disabled={pending} className="primary">Filtrar</button>
      {(search || status) && <button disabled={pending} name="clear" value="1">Limpar</button>}
    </form>
  );
}

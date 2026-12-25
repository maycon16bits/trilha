// Protótipo local. Dados de exemplo, sem chamadas à API ou credenciais persistidas.
const $ = (selector, parent = document) => parent.querySelector(selector);
const app = $("#app");
const dialog = $("#dialog");
const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[c],
  );
const key = "trilha-design-e2-e4-v1";
const dataKey = "trilha-design-e2-e4-v2";
const uid = () =>
  crypto.randomUUID?.() ||
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
const same = (a, b) => normalize(a) === normalize(b);
const normalize = (term) => String(term).trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
const matches = (term, ...fields) => normalize(fields.join(" ")).includes(normalize(term));
const count = (n, singular, plural = singular + "s") => n + " " + (n === 1 ? singular : plural);
const day = 86400000;
const calendar = (t) => new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Recife" }).format(t);
const date = (t) => (typeof t === "string" ? t : calendar(t)).split("-").reverse().join("/");
const year = Number(calendar(Date.now()).slice(0, 4));
const byId = (items, id) => items.find((item) => item.id === id);
const clone = (value) => structuredClone(value);
const palette = ["mint", "blue", "purple", "gold", "rose", "teal"];
const roles = { coord: "Coordenação", teacher: "Professor", student: "Aluno" };
const homes = { coord: "teacher-invitations", teacher: "my-classes", student: "student" };
const examples = { coord: "c1", teacher: "p1", student: "s1" };
const icons = {
  mark: "M5 19 19 5M6 5h13v13",
  right: "m9 6 6 6-6 6",
  down: "m6 9 6 6 6-6",
  up: "m6 15 6-6 6 6",
  back: "M20 12H4m7-7-7 7 7 7",
  next: "M4 12h16m-7-7 7 7-7 7",
  plus: "M12 5v14M5 12h14",
  x: "M6 6l12 12M18 6 6 18",
  check: "m4 12 5 5L20 6",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6",
  menu: "M3 6h18M3 12h18M3 18h18",
  mail: "M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2Zm-2 2 10 7 10-7",
  send: "M21.5 2.5 15 21l-4-8-8-4 18.5-6.5ZM11 13 21.5 2.5",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2",
  done: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0m-13 0 3 3 5-6",
  stop: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M6 6l12 12",
  users: "M15 21v-2q0-4-4-4H6q-4 0-4 4v2M12.5 7.5a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM16 4a4 4 0 0 1 0 7.5M18 15q4 0 4 4v2",
  person: "M20 21v-1q0-5-5-5H9q-5 0-5 5v1M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
  cap: "m2 9 10-5 10 5-10 5L2 9Zm4 2v5c3 3 9 3 12 0v-5m4-2v7",
  book: "M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14",
  library: "M4 4v16M8 4v16M12 5v15m3-15 5-1 3 15-5 1z",
  list: "M8 5H5q-2 0-2 2v12q0 2 2 2h14q2 0 2-2V7q0-2-2-2h-3M8 3h8v4H8zM8 12h8m-8 4h5",
  layers: "m2 7 10-5 10 5-10 5L2 7Zm0 5 10 5 10-5M2 17l10 5 10-5",
  exit: "M10 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5m6-13 5 5-5 5m5-5H9",
  lock: "M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2Zm1 0V7a5 5 0 0 1 10 0v3m-5 4v3",
  copy: "M10 9h9q2 0 2 2v8q0 2-2 2h-9q-2 0-2-2v-8q0-2 2-2ZM15 6V5q0-2-2-2H5Q3 3 3 5v8q0 2 2 2",
  eye: "M2 12C7 2 17 2 22 12 17 22 7 22 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  trash: "M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15m-8 4v7m4-7v7",
  edit: "m4 15 12-12q1-1 2 0l3 3q1 1 0 2L9 20l-6 1 1-6Zm10-10 5 5",
  calendar: "M4 5h16q1 0 1 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 1-2ZM7 3v4m10-4v4M3 10h18",
  image: "M3 3h18v18H3ZM3 17l5-5 3 3 4-4 6 6M10 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0",
  reset: "M3 11a9 9 0 1 1 2 7M3 5v6h6",
  archive: "M3 4h18v5H3zM5 9v11h14V9m-9 4h4",
  grid: "M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z",
};
function icon(name, size = 19) {
  return name
    ? `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]}"/></svg>`
    : "";
}
const brand = `<span class="brand"><span class="mark">${icon("mark", 24)}</span>Trilha</span>`;
const action = (name, label, symbol = "", style = "", attrs = "") =>
  `<button type="button" data-action="${esc(name)}" class="${style}" ${attrs}>${icon(symbol)}${esc(label)}</button>`;
const mini = (name, title, symbol, disabled = false) =>
  action(name, "", symbol, "mini", `title="${esc(title)}" aria-label="${esc(title)}" ${disabled ? "disabled" : ""}`);
const goBtn = (target, ...args) => action("go:" + target, ...args);
const submit = (text, symbol = "") => `<button type="submit" class="primary">${icon(symbol)}${esc(text)}</button>`;
const pill = (text, tone = "gray") => `<span class="pill ${tone}">${esc(text)}</span>`;
const badge = (symbol, tone = "mint") => `<span class="badge ${tone}">${icon(symbol, 21)}</span>`;
const avatar = (name, index = 0) =>
  `<span aria-hidden="true" class="avatar ${palette[index % palette.length]}">${esc(
    name
      .split(/[ .@]+/)
      .slice(0, 2)
      .map((x) => x[0])
      .join("")
      .toUpperCase(),
  )}</span>`;
const search = (hint, id = "search", value = "") =>
  `<label class="search">${icon("search")}<input type="search" id="${id}" placeholder="${hint}" aria-label="${hint}" value="${esc(value)}"></label>`;
const field = (label, name, value = "", attrs = "") =>
  `<label>${label}<input name="${name}" value="${esc(value)}" ${attrs}></label>`;
const options = (items, value) =>
  items
    .map(
      ([id, text]) =>
        `<option value="${esc(id)}" ${String(id) === String(value) ? "selected" : ""}>${esc(text)}</option>`,
    )
    .join("");
const select = (label, name, items, value = "", attrs = "") =>
  `<label>${label}<select name="${name}" ${attrs}>${options(items, value)}</select></label>`;
const dropdown = (id, label, items, value = "") =>
  `<select id="${id}" aria-label="${label}">${options(items, value)}</select>`;
const empty = (symbol, title, detail = "", button = "") =>
  `<div class="empty">${badge(symbol)}<h3>${esc(title)}</h3><p>${esc(detail)}</p>${button}</div>`;
const pairs = (items) =>
  `<dl>${items.map(([label, value]) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join("")}</dl>`;
const errorBox = '<div class="error form-error" role="alert"></div>';
function error(message, root = dialog.open ? dialog : app) {
  const target = $(".form-error", root) || $(".error", root);
  if (!target) return toast(message);
  target.textContent = message;
  target.scrollIntoView({ block: "nearest" });
}
function heading(kicker, title, description = "", buttons = "") {
  return `<div class="hero"><div><div class="overline">${esc(kicker)}</div><h1>${esc(title)}</h1>
    ${description ? `<p>${esc(description)}</p>` : ""}</div><div class="actions">${buttons}</div></div>`;
}
function panel(title, body, buttons = "", style = "") {
  return `<section class="panel ${style}"><div class="between"><h2>${esc(title)}</h2>${buttons}</div>${body}</section>`;
}
function popup(title, body, kind = "drawer") {
  dialog.className = kind;
  dialog.innerHTML = `<header class="dialog-top"><h2 id="dialog-title">${esc(title)}</h2>${mini("close", "Fechar", "x")}</header>
    <div class="dialog-body stack">${body}</div>`;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  $("[autofocus]", dialog)?.focus();
}
function form(kind, content, label, id = "") {
  return `<form class="stack" data-form="${kind}" data-id="${esc(id)}">${content}${errorBox}
    <div class="actions end">${action("close", "Cancelar")}${submit(label)}</div></form>`;
}
function confirmAction(title, text, name, label, danger = false, detail = "") {
  popup(
    title,
    `<p>${esc(text)}</p>${detail}${errorBox}<div class="actions end">
    ${action("close", "Voltar")}${action(name, label, "", danger ? "destructive" : "primary")}</div>`,
    "modal",
  );
}
let toastTimer;
function toast(message) {
  $("#toast").textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($("#toast").textContent = ""), 4000);
}
function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(dataKey));
    if (saved) return saved;
    const previous = JSON.parse(localStorage.getItem(key));
    const initial = previous ? migrateAnnualGroups(previous) : seed();
    localStorage.setItem(dataKey, JSON.stringify(initial));
    return initial;
  } catch {
    return seed();
  }
}
function save(message) {
  try {
    localStorage.setItem(dataKey, JSON.stringify(db));
  } catch {
    toast("Sem espaço no navegador. As mudanças ficam nesta aba.");
    return;
  }
  if (message) toast(message);
}
function seed() {
  return {
    ...peopleData(),
    ...academicData(),
    ...exerciseData(),
  };
}
let db, user, route, param, subpage;
const actions = {},
  forms = {},
  views = {};
let afterRender;
function go(path) {
  if (dialog.open) dialog.close();
  if (location.hash === "#" + path) render();
  else location.hash = path;
}
function useAccount(id) {
  user = byId(db.people, id);
  try {
    sessionStorage.setItem(key, JSON.stringify({ id, until: Date.now() + 900000 }));
  } catch {}
}
function startAs(id, path) {
  useAccount(id);
  go(path || homes[user.role]);
}
function signOut(expired = false) {
  const role = user?.role || "teacher";
  useAccount(null);
  go("login/" + role + (expired ? "/expired" : ""));
}
function checkSession() {
  if (!user) return false;
  try {
    const session = JSON.parse(sessionStorage.getItem(key));
    if (!session || session.until <= Date.now() || session.id !== user.id) return false;
  } catch {}
  return user.active;
}
function allowed(role) {
  if (!checkSession() || user.role !== role) return false;
  return user.role !== "student" || user.approved;
}
const roleTitle = (role) =>
  ({ coord: "Área da coordenação", teacher: "Área do professor", student: "Área do aluno" })[role];
function nav() {
  const items = {
    coord: [
      ["mail", "Convites docentes", "teacher-invitations"],
      ["users", "Turmas", "class-groups"],
      ["book", "Disciplinas", "subjects"],
    ],
    teacher: [
      ["cap", "Minhas turmas", "my-classes"],
      ["library", "Banco de questões", "question-bank"],
      ["list", "Listas de exercícios", "question-lists"],
    ],
    student: user.approved ? [["cap", "Minhas turmas", "student"]] : [["person", "Minha inscrição", "student"]],
  }[user.role];
  const current = {
    "class-group": "class-groups",
    lesson: "my-classes",
    question: "question-bank",
    "question-list": "question-lists",
  }[route] || route;
  return `<nav aria-label="Menu principal">
    ${user.role === "coord" ? `<a href="e1.html#dashboard">${icon("list")}Candidaturas</a>` : ""}
    ${items.map(([symbol, label, url]) => `<a href="#${url}" ${current === url ? 'aria-current="page"' : ""}>${icon(symbol)}${label}</a>`).join("")}
  </nav><div class="side-end">${action("go:home", "Protótipos", "layers")}${action("logout", "Sair", "exit")}</div>`;
}
function shell(area, title, content) {
  return `<div class="layout"><aside class="sidebar">${brand}<p>${roleTitle(user.role)}</p>${nav()}</aside>
    <div class="workspace"><header class="top"><div class="trail">${action("menu", "", "menu", "mobile", "aria-label='Abrir menu'")}
      <span>${esc(area)}</span>${icon("right", 15)}<strong>${esc(title)}</strong></div>
      <button type="button" data-action="profile" class="who" aria-label="Perfil de ${esc(user.name)}">
        ${avatar(user.name)}<span>${esc(user.name)}<small>${roles[user.role]}</small></span>${icon("down", 16)}
      </button>
    </header><main>${content}</main></div></div>`;
}
actions.close = () => dialog.close();
actions.menu = () => popup("Trilha", nav(), "mobile-nav");
actions.profile = () =>
  popup(
    "Minha conta",
    `<div class="person">${avatar(user.name)}<div><h3>${esc(user.name)}</h3><p>${roles[user.role]}</p></div></div>
  ${pairs([
    ["E-mail", user.email],
    ["Telefone", phoneText(user.phone)],
  ])}<hr>
  ${goBtn("home", "Trocar visão do protótipo", "layers")}${action("logout", "Sair", "exit")}`,
    "modal",
  );
actions.logout = () => signOut();
actions.go = go;
actions.demo = (id, path) => startAs(id, path);
actions.reset = () =>
  confirmAction(
    "Restaurar exemplos?",
    "As alterações feitas neste protótipo serão apagadas neste navegador.",
    "restore",
    "Restaurar",
    true,
  );
actions.restore = () => {
  db = seed();
  save("Exemplos restaurados.");
  useAccount(null);
  go("home");
};

// Mantém os atalhos e links de convite salvos com os nomes anteriores das telas.
const legacyScreens = new Map([
  ["inicio", "home"],
  ["convites", "teacher-invitations"],
  ["convite", "invitation"],
  ["turmas", "class-groups"],
  ["turma", "class-group"],
  ["disciplinas", "subjects"],
  ["minhas-turmas", "my-classes"],
  ["aula", "lesson"],
  ["aluno", "student"],
  ["banco", "question-bank"],
  ["questao", "question"],
  ["listas", "question-lists"],
  ["lista", "question-list"],
]);

function render() {
  if (dialog.open) dialog.close();
  [route, param = "", subpage = ""] = (location.hash.slice(1) || document.body.dataset.start).split("/");
  route = legacyScreens.get(route) ?? route;
  if (route === "question-list" && param === "nova") param = "new";
  if (route === "class-group" && subpage === "alunos") subpage = "students";
  if (route === "login" && subpage === "criada") subpage = "created";
  if (route === "login" && subpage === "expirada") subpage = "expired";
  const view = Object.hasOwn(views, route) ? views[route] : views.home;
  afterRender = null;
  if (view.role && !allowed(view.role) && !(view.role === "student" && user?.role === "student" && checkSession())) {
    if (user && !checkSession()) return signOut(true);
    if (user?.role === "student" && !user.approved) return go("student");
    return go("login/" + view.role);
  }
  const markup = view.page();
  if (markup === undefined) return;
  app.innerHTML = markup;
  document.title = "Trilha | " + ($("h1", app)?.textContent || "Protótipos");
  window.scrollTo(0, 0);
  afterRender?.();
}
dialog.addEventListener("click", (event) => {
  const rect = dialog.getBoundingClientRect();
  if (
    event.target === dialog &&
    (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)
  )
    dialog.close();
});
window.addEventListener("hashchange", render);
// Um convite pode ser aceito em outra aba. Releia os dados para não exibir um link já usado.
window.addEventListener("storage", (event) => {
  if (event.key !== dataKey) return;
  db = load();
  user = byId(db.people, user?.id);
  if (route === "teacher-invitations" || route === "invitation" || route === "home") {
    invitationPage = 1;
    render();
  }
});
document.addEventListener("click", (event) => {
  if (event.target.closest("dialog nav a")) dialog.close();
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const [name, ...args] = button.dataset.action.split(":");
  if (views[route]?.role && !checkSession()) return signOut(true);
  actions[name]?.(...args);
});
document.addEventListener("submit", (event) => {
  const target = event.target;
  if (!target.dataset.form) return;
  event.preventDefault();
  if (views[route]?.role && !checkSession()) return signOut(true);
  forms[target.dataset.form]?.(Object.fromEntries(new FormData(target)), target.dataset.id, target);
});
window.addEventListener("DOMContentLoaded", () => {
  db = load();
  const entry = document.body.dataset.start;
  let session;
  try {
    session = JSON.parse(sessionStorage.getItem(key));
  } catch {}
  if (!location.hash && views[entry].role) useAccount(examples[views[entry].role]);
  else if (session) user = byId(db.people, session.id);
  render();
  setInterval(() => {
    if (views[route]?.role && !checkSession()) signOut(true);
  }, 15000);
});

// Ilustrações vetoriais locais para as capas das turmas e das seções.
function landscape(index) {
  const [sky, sun, far, near, front, line] = [
    ["#e2efe2", "#f9d475", "#b4d4bd", "#6fab8b", "#24654e", "#daef9b"],
    ["#e3ecfb", "#fcfbef", "#b7d1e9", "#769cca", "#335879", "#dfedfa"],
    ["#faf0da", "#edac53", "#efd09c", "#db9c73", "#964f3c", "#ffe5b2"],
    ["#ede9fa", "#fff4cf", "#cfc3ec", "#a598d5", "#685593", "#ece1ff"],
  ][index % 4];
  return `<svg class="landscape" viewBox="0 0 340 108" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <path fill="${sky}" d="M0 0h340v108H0z"/>
    <circle fill="${sun}" cx="${[251, 207, 267, 234][index % 4]}" cy="42" r="24"/>
    <g transform="${index % 2 ? "translate(340 0) scale(-1 1)" : ""}">
      <path fill="${far}" d="M0 74Q70 30 137 61T260 66T340 31V108H0"/>
      <path fill="${near}" d="M0 87C89 97 149 23 230 65S317 76 340 75V108H0"/>
      <path fill="${front}" d="M0 65C111 39 154 130 256 81Q304 56 340 54V108H0"/>
      <path fill="${line}" d="M115 108C208 81 121 79 188 65C138 80 239 84 155 108"/>
      <g fill="none" stroke="${line}" opacity=".55">${Array.from({ length: 6 }, (_, i) => `<path d="M-10 ${67 + i * 6}q49 -9 112 33M232 ${103 + i * 6}q80 -42 116 -38"/>`).join("")}</g>
    </g>
    <path fill="none" stroke="${front}" stroke-linecap="round" stroke-width="1.5" d="M155 28q5 -1 8 4 2 -5 8 -6m7 12q4 0 6 3 2-4 6-4"/>
  </svg>`;
}
actions.accounts = () => {
  const choices = db.people.filter((p) => p.active && p.role !== "coord").sort((a, b) => a.role.localeCompare(b.role));
  const situation = (p) => {
    if (p.role === "student" && !p.approved) return "Em análise";
    const total = db.groups.filter(
      (g) =>
        !g.closed && (p.role === "student" ? g.students.includes(p.id) : g.lessons.some((l) => l.teacher === p.id)),
    ).length;
    return total
      ? count(total, "turma ativa", "turmas ativas")
      : p.role === "student"
        ? "Sem matrícula"
        : "Sem disciplina";
  };
  popup(
    "Contas de demonstração",
    `<p>Abra a área de uma conta para ver os vínculos criados pela coordenação.</p>
    ${["teacher", "student"]
      .map(
        (role) => `<section class="panel"><h3>${role === "teacher" ? "Professores" : "Alunos"}</h3>
      ${choices
        .filter((p) => p.role === role)
        .map(
          (p) => `<div class="row"><div class="grow"><strong>${esc(p.name)}</strong>
        <p class="hint">${situation(p)}</p></div>${action("demo:" + p.id, "Abrir", "next", "compact")}</div>`,
        )
        .join("")}</section>`,
      )
      .join("")}`,
  );
};
function sectionArt(index) {
  const ink = ["#155744", "#315783", "#934b32", "#68469b"][index];
  const drawings = [
    `<rect x="14" y="10" width="72" height="87" rx="8" fill="white"/>
    <rect x="32" y="5" width="36" height="12" rx="4" fill="currentColor"/>
    <circle cx="49" cy="37" r="9"/><path d="M31 60c1-17 35-17 36 0ZM29 73h42M29 82h22"/>`,
    `<rect x="6" y="33" width="89" height="61" rx="6" fill="white"/>
    <path d="M6 39 51 7l44 32v6L51 72 6 45Z" fill="currentColor"/>
    <path d="M20 49V17h62v32L51 70Z" fill="white"/>
    <path d="M30 30h41M30 40h28M9 91l32-27M92 91 61 64"/>`,
    `<path d="M4 23q25-9 46 5 21-14 46-5v65q-25-9-46 5-21-14-46-5Z" fill="currentColor"/>
    <path d="M4 15q25-9 46 5 21-14 46-5v65q-25-9-46 5-21-14-46-5Z" fill="white"/>
    <path d="M50 20v65M15 30q12-3 24 2M15 41q12-3 24 2M15 52q12-3 24 2M61 32q12-5 24-2M61 43q12-5 24-2M61 54q12-5 24-2"/>`,
    `<rect x="10" y="8" width="67" height="89" rx="7" fill="white"/>
    <path d="M24 23h35M24 37h8v8h-8zM41 41h19M24 54h8v8h-8zM41 58h19M24 71h8v8h-8z"/>
    <path d="m50 74 36-49 11 8-36 49-15 8Z" fill="#e0f891"/><path d="m82 32 10 8M50 74l11 8"/>`,
  ];
  return `<svg class="section-art" aria-hidden="true" viewBox="0 0 100 105" fill="none" color="${ink}"
    stroke="currentColor" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round">${drawings[index]}</svg>`;
}
views.home = {
  page: () => {
    const paths = [
      ["Candidaturas", "Inscrições e convites de alunos", "e1.html"],
      ["Entrada do professor", "Convites, cadastro e acesso", "demo:c1:teacher-invitations"],
      ["Organização acadêmica", "Disciplinas, turmas e matrículas", "demo:c1:class-groups"],
      ["Criação e publicação de exercícios", "Banco de questões, rascunhos e listas", "demo:p1:question-lists"],
    ];
    return `<header class="portal-top">${brand}${action("reset", "Restaurar exemplos", "reset", "subtle-btn")}</header>
    <main class="hub">${heading("Pré-vestibular Trilha", "Protótipos", "Escolha uma etapa para navegar com dados de demonstração.")}
    <div class="hub-grid">${paths
      .map(([label, detail, target], i) => {
        const tag = i ? "button" : "a";
        return `<${tag} class="hub-link" ${i ? 'data-action="' + target + '"' : 'href="' + target + '"'}>
        <div class="art">${landscape(i)}${sectionArt(i)}<b>E${i + 1}</b></div><div class="hub-copy"><div><h2>${label}</h2><p>${detail}</p></div>${icon("next", 24)}</div>
      </${tag}>`;
      })
      .join("")}</div>
    <div class="shortcuts"><h2>Acesso rápido</h2><div class="actions">
      ${goBtn("login/teacher", "Login", "person")}
      ${action("sample", "Aceitar convite", "mail")}
      ${action("demo:p1:my-classes", "Visão do professor", "cap")}
      ${action("demo:s1:student", "Visão do aluno", "book")}
      ${action("demo:p1:question-bank", "Banco de questões", "library")}
      ${action("accounts", "Outras contas", "users")}
    </div></div><p class="hint">Use apenas dados fictícios. As alterações de E2 a E4 ficam neste navegador.</p></main>`;
  },
};

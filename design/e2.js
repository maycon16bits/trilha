// E2 · Convites, cadastro e sessão docente
function peopleData() {
  const people = [
    ["c1", "Clara Martins", "coord", "coordenacao"],
    ["p1", "Ana Souza", "teacher", "ana.souza"],
    ["p2", "Lucas Ferreira", "teacher", "lucas.ferreira"],
    ["p3", "Camila Rocha", "teacher", "camila.rocha"],
    ["p4", "Rafael Lima", "teacher", "rafael.lima"],
    ["p5", "Letícia Almeida", "teacher", "leticia.almeida"],
    ["p6", "Igor Ramos", "teacher", "igor.ramos"],
    ["p7", "Luana Alves", "teacher", "luana.alves"],
    ["p8", "Diego Silva", "teacher", "diego.silva"],
    ["s1", "Beatriz Lima", "student", "beatriz"],
    ["s2", "André Santos", "student", "andre"],
    ["s3", "Carolina Leal", "student", "carolina"],
    ["s4", "Júlia Menezes", "student", "julia"],
    ["s5", "Maria Braga", "student", "maria"],
    ["s6", "Pedro Silva", "student", "pedro.silva"],
    ["s7", "Vinícius Oliveira", "student", "vinicius"],
    ["s8", "Mariana Costa", "student", "mariana"],
  ].map(([id, name, role, login], i) => ({
    id,
    name,
    role,
    email: login + "@exemplo.com",
    phone: "819888800" + String(10 + i),
    active: id !== "p8",
    approved: id !== "s8",
  }));
  const invites = [
    ["isabela.costa", 0],
    ["p1", 1],
    ["bruno.melo", 2, "lost"],
    ["p2", 3],
    ["lara.gomes", 4],
    ["julio.silva", 5, "revoked"],
    ["p3", 6],
    ["elisa.ramos", 8],
    ["p4", 10],
    ["rosa.prado", 12],
    ["p5", 13],
    ["p6", 15],
    ["p7", 17],
    ["p8", 22],
  ].map(([name, days, state], i) => {
    const person = byId(people, name);
    const created = Date.now() - days * day;
    return {
      id: uid(),
      email: person?.email || name + "@exemplo.com",
      phone: person?.phone || "819887700" + (10 + i),
      created,
      until: created + 7 * day,
      state: person ? "used" : state || "open",
    };
  });
  // Reservas estudantis dos exemplos da E1. Não entram na listagem docente.
  const studentContacts = [
    { email: "rafael@exemplo.com", registered: true },
    { email: "pedro@exemplo.com", registered: true },
    { email: "luiza@exemplo.com", registered: false },
  ];
  return { people, invites, studentContacts };
}
const inviteStatus = {
  open: ["Em aberto", "blue"],
  used: ["Aceito", "mint"],
  expired: ["Expirado", "gold"],
  revoked: ["Cancelado", "rose"],
};
function statusOf(invite) {
  if (["used", "revoked"].includes(invite.state)) return invite.state;
  return invite.until <= Date.now() ? "expired" : "open";
}
const phoneText = (digits) =>
  digits.replace(
    /^(55)?(\d{2})(\d{4,5})(\d{4})$/,
    (_, country, ddd, start, end) => (country ? "+55 " : "") + "(" + ddd + ") " + start + "-" + end,
  );
const invitationLink = (id) => location.href.split("#")[0] + "#invitation/" + id;
let invitationFilter = "",
  invitationSearch = "",
  invitationPage = 1;
function invitationTable() {
  const filtered = db.invites.filter(
    (i) => (!invitationFilter || statusOf(i) === invitationFilter) && matches(invitationSearch, i.email),
  );
  const pages = Math.ceil(filtered.length / 6);
  const start = (invitationPage - 1) * 6;
  $("#invitations").innerHTML = filtered.length
    ? `<table><thead><tr><th>E-mail do professor</th><th>Situação</th>
    <th>Enviado em</th><th>Validade</th><th><span class="sr-only">Detalhes</span></th></tr></thead>
    <tbody>${filtered
      .slice(start, start + 6)
      .map(
        (i) => `<tr>
      <td><div class="person">${avatar(i.email, db.invites.indexOf(i))}<strong>${esc(i.email)}</strong></div></td>
      <td>${pill(...inviteStatus[statusOf(i)])}</td><td data-label="Enviado em">${date(i.created)}</td>
      <td data-label="Validade">${date(i.until)}</td><td>${action("invitation:" + i.id, "Ver detalhes", "", "compact")}</td>
    </tr>`,
      )
      .join("")}</tbody></table>
    <div class="pagination"><span>${start + 1}–${Math.min(start + 6, filtered.length)} de ${count(filtered.length, "convite")}</span>
      <div class="actions">${mini("invitePage:-1", "Página anterior", "back", invitationPage === 1)}
      ${invitationPage} de ${pages} ${mini("invitePage:1", "Próxima página", "next", invitationPage === pages)}</div></div>`
    : empty(
        "mail",
        "Nenhum convite encontrado",
        "Tente outro e-mail ou limpe os filtros.",
        action("clearInvites", "Limpar filtros"),
      );
  for (const card of document.querySelectorAll(".metric"))
    card.setAttribute("aria-pressed", card.dataset.action === "filter:" + invitationFilter);
}
views["teacher-invitations"] = {
  role: "coord",
  page: () => {
    const cards = [
      ["", "Todos os convites", "mail", "teal"],
      ["open", "Em aberto", "send", "blue"],
      ["used", "Aceitos", "done", "mint"],
      ["expired", "Expirados", "clock", "gold"],
    ];
    afterRender = () => {
      $("#search").oninput = (e) => {
        invitationSearch = e.target.value;
        invitationPage = 1;
        invitationTable();
      };
      $("#status").onchange = (e) => actions.filter(e.target.value);
      invitationTable();
    };
    return shell(
      "Coordenação",
      "Professores",
      heading(
        "Equipe docente",
        "Convites docentes",
        "Gerencie o acesso dos professores ao Trilha.",
        action("newInvite", "Novo convite", "plus", "primary"),
      ) +
        `<div class="metrics">${cards
          .map(
            ([id, label, symbol, tone]) => `<button class="metric" data-action="filter:${id}">
      <span>${label}<strong>${db.invites.filter((i) => !id || statusOf(i) === id).length}</strong></span>${badge(symbol, tone)}</button>`,
          )
          .join("")}</div>` +
        `<section class="panel roster"><div class="sticky"><h2>Convites enviados</h2>
      <div class="filters">${search("Buscar por e-mail", "search", invitationSearch)}
      ${dropdown("status", "Situação do convite", [["", "Todas as situações"], ...Object.entries(inviteStatus).map(([k, [v]]) => [k, v])], invitationFilter)}</div>
    </div><div id="invitations"></div></section>`,
    );
  },
};
actions.filter = (status) => {
  invitationFilter = status;
  invitationPage = 1;
  $("#status").value = status;
  invitationTable();
};
actions.clearInvites = () => {
  invitationSearch = "";
  $("#search").value = "";
  actions.filter("");
};
actions.invitePage = (offset) => {
  invitationPage += Number(offset);
  invitationTable();
};
actions.newInvite = () =>
  popup(
    "Novo convite",
    form(
      "invite",
      `<div>${badge("mail")}<h3 class="spaced">Convidar professor</h3>
  <p>O professor vai usar estes contatos no cadastro. Confira os dados antes de gerar o link.</p></div>
  ${field("E-mail do professor", "email", "", "type=email required maxlength=254 placeholder='nome@exemplo.com' autofocus")}
  ${field("Telefone com DDD", "phone", "", "type=tel required maxlength=22 placeholder='(81) 99999-9999'")}
  <p class="hint">O link é individual, de uso único e válido por 7 dias.</p>`,
      "Gerar link de convite",
    ),
  );
function issue(email, phone, previous) {
  if (!allowed("coord")) return;
  const student = db.studentContacts.find((contact) => same(contact.email, email));
  if (db.people.some((p) => same(p.email, email)) || student?.registered)
    return error("Já existe uma conta com este e-mail.");
  if (db.invites.some((i) => i !== previous && same(i.email, email) && statusOf(i) === "open") || student)
    return error("Já existe um convite aberto para este e-mail.");
  if (previous) previous.state = "revoked";
  const item = { email, phone, id: uid(), created: Date.now(), until: Date.now() + 7 * day, state: "open" };
  db.invites.unshift(item);
  save(previous ? "Novo link gerado. O anterior foi cancelado." : "Convite criado. Copie o link para compartilhar.");
  actions.clearInvites();
  actions.invitation(item.id);
}
forms.invite = ({ email, phone }) => {
  const digits = phone.replace(/\D/g, "");
  if (!/^(55)?[1-9]{2}9?\d{8}$/.test(digits) || /[^\d()+\s-]/.test(phone))
    return error("Informe um telefone válido com DDD.");
  issue(email.trim().toLowerCase(), digits);
};
actions.invitation = (id) => {
  const i = byId(db.invites, id);
  if (!allowed("coord") || !i) return;
  const state = statusOf(i);
  const link = i.state === "open" && state === "open";
  const detail =
    state === "open"
      ? (link
          ? `<section class="panel stack"><h3>Link de cadastro</h3>
      <input readonly id="url" aria-label="Link de cadastro" value="${esc(invitationLink(id))}">
      <div class="actions">${action("copy:" + id, "Copiar link", "copy", "primary")}${goBtn("invitation/" + id, "Abrir convite", "mark")}</div>
      <p class="hint">Compartilhe o link apenas com a pessoa convidada.</p></section>`
          : `<section class="panel stack"><h3>Link indisponível</h3><p>O link original não pode ser recuperado. Reemita o convite para gerar outro.</p>
      ${action("reissue:" + id, "Reemitir convite", "reset", "primary")}</section>`) +
        action("revoke:" + id, "Cancelar convite", "stop", "danger")
      : `<p class="notice">${state === "used" ? "Este convite já foi usado para criar uma conta docente." : "Este link perdeu a validade. Crie outro convite se precisar."}</p>`;
  popup(
    "Detalhes do convite",
    `<section class="panel">${pill(...inviteStatus[state])}<h3 class="spaced">${esc(i.email)}</h3>
    ${pairs([
      ["Telefone", phoneText(i.phone)],
      ["Perfil", "Professor"],
      ["Enviado em", date(i.created)],
      ["Validade", date(i.until)],
    ])}
    </section>${detail}`,
  );
};
actions.copy = async (id) => {
  if (!allowed("coord") || byId(db.invites, id)?.state !== "open" || statusOf(byId(db.invites, id)) !== "open") return;
  try {
    await navigator.clipboard.writeText(invitationLink(id));
    $('[data-action^="copy:"]', dialog).textContent = "Link copiado";
  } catch {
    $("#url").select();
    $('[data-action^="copy:"]', dialog).textContent = "Use Ctrl + C para copiar";
  }
};
actions.revoke = (id) =>
  confirmAction(
    "Cancelar convite?",
    "O link deixará de funcionar e o e-mail ficará livre para outro convite.",
    "cancelInvite:" + id,
    "Cancelar convite",
    true,
  );
actions.cancelInvite = (id) => {
  const i = byId(db.invites, id);
  if (!allowed("coord") || !i || statusOf(i) !== "open") return;
  i.state = "revoked";
  save("Convite cancelado.");
  invitationPage = 1;
  render();
};
actions.reissue = (id) =>
  confirmAction(
    "Reemitir convite?",
    "O link anterior será cancelado. O novo convite terá validade de 7 dias.",
    "replaceInvite:" + id,
    "Reemitir",
  );
actions.replaceInvite = (id) => {
  const i = byId(db.invites, id);
  if (i?.state === "lost" && statusOf(i) === "open") issue(i.email, i.phone, i);
};
actions.sample = () => {
  const sample = db.invites.find((i) => i.state === "open" && statusOf(i) === "open");
  if (sample) go("invitation/" + sample.id);
  else {
    startAs("c1");
    toast("Crie um convite para visualizar o cadastro.");
  }
};
const portal = (
  body,
) => `<header class="portal-top">${brand}${goBtn("login/teacher", "Ir para o login", "mark")}</header>
  <main class="registration">${body}</main>`;
function unavailable(i) {
  const used = i?.state === "used";
  return portal(
    heading(
      "Cadastro docente",
      used ? "Convite já utilizado" : "Convite indisponível",
      used
        ? "A conta já foi criada. Entre com o e-mail do convite e sua senha."
        : "O link é inválido, expirou ou foi cancelado. Solicite outro à coordenação.",
    ) + goBtn("login/teacher", "Ir para o login", "next", "primary"),
  );
}
views.invitation = {
  page: () => {
    const i = byId(db.invites, param);
    if (!i || i.state !== "open" || statusOf(i) !== "open") return unavailable(i);
    return portal(
      heading(
        "Convite para professor",
        "Criar conta docente",
        "Confira os contatos informados pela coordenação e complete seu cadastro.",
      ) +
        `<form data-form="registration" data-id="${i.id}" class="panel stack">
      <div class="between"><h2>Contatos do convite</h2><span class="locked">${icon("lock", 15)}Dados bloqueados</span></div>
      <div class="two">${field("E-mail", "email", i.email, "readonly disabled")}${field("Telefone", "phone", phoneText(i.phone), "readonly disabled")}</div>
      <p class="hint">Se algum dado estiver incorreto, solicite um novo convite à coordenação.</p>
      <hr><h2>Dados de acesso</h2>
      ${field("Nome completo", "name", "", "required maxlength=150 autocomplete=off")}
      ${field("Crie uma senha", "password", "", "type=password required minlength=8 maxlength=72 autocomplete=new-password")}
      <p class="hint">Use de 8 a 72 caracteres, sem espaços, com pelo menos uma letra e um número. Use dados fictícios.</p>
      ${errorBox}<hr><div class="between"><p>Acesso liberado assim que a conta for criada.</p>${submit("Criar conta", "check")}</div>
    </form>`,
    );
  },
};
let registeredEmail = "";
forms.registration = ({ name, password }, id) => {
  const i = byId(db.invites, id);
  if (!i || i.state !== "open" || statusOf(i) !== "open") return render();
  if (!name.trim()) return error("Informe seu nome.");
  if (!/^(?=.*\p{L})(?=.*[0-9])\S{8,72}$/u.test(password))
    return error("Confira o tamanho da senha e inclua letras e números, sem espaços.");
  if (db.people.some((p) => same(p.email, i.email))) return error("Já existe uma conta com este e-mail.");
  db.people.push({ id: uid(), name: name.trim(), email: i.email, phone: i.phone, role: "teacher", active: true });
  registeredEmail = i.email;
  i.state = "used";
  save();
  useAccount(null);
  go("login/teacher/created");
};
views.login = {
  page: () => {
    const role = Object.hasOwn(roles, param) ? param : "teacher";
    const email = subpage === "created" && registeredEmail ? registeredEmail : byId(db.people, examples[role]).email;
    return `<div class="login"><section class="cover">${brand}<div><div class="cover-title">Seu caminho começa aqui.</div>
    <p>Pré-vestibular Trilha</p></div></section><main class="login-body">
    <div class="overline">Portal de acesso</div><h1>Entrar no Trilha</h1>
    ${subpage === "created" ? '<p class="notice">Conta criada! Entre com o e-mail do convite.</p>' : subpage === "expired" ? '<p class="notice">Sua sessão expirou. Entre novamente.</p>' : ""}
    <div class="tabs">${Object.entries(roles)
      .map(([key, label]) => goBtn("login/" + key, label, "", "", `aria-pressed="${role === key}"`))
      .join("")}</div>
    <form data-form="login" data-id="${role}" class="stack">
      ${field("E-mail", "email", email, "type=email required autocomplete=off")}
      ${field("Senha", "password", "", "type=password required autocomplete=off")}
      ${errorBox}${submit("Entrar")}<p class="hint">Demonstração local. Use qualquer senha fictícia. A senha não fica salva.</p>
    </form><hr>${goBtn("home", "Ver protótipos", "back", "plain")}</main></div>`;
  },
};
forms.login = ({ email }, role) => {
  const account = db.people.find((p) => same(p.email, email) && p.active && p.role === role);
  if (!account) return error("Confira o e-mail e a área selecionada. Use uma conta ativa de demonstração.");
  startAs(account.id);
};

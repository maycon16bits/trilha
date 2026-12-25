// E3 · Catálogo, grade, matrículas e visões acadêmicas
function academicData() {
  return {
    subjects: [
      "Matemática",
      "Física",
      "Língua Portuguesa",
      "Biologia",
      "História",
      "Redação",
      "Química",
      "Geografia",
    ].map((name, i) => ({
      id: "d" + (i + 1),
      name,
      essay: i === 5,
    })),
    groups: [
      annualGroup("g1", year, false, [[1, 1], [2, 1], [3, 2], [4, 3], [5, 4], [6, 5], [7, 6]], [1, 2, 3, 4, 5, 6]),
      annualGroup("g6", year - 1, true, [[1, 1], [3, 2], [4, 3]], [1, 2, 3, 4, 5]),
    ],
  };
}
function annualGroup(id, schoolYear, closed = false, lessons = [], students = []) {
  return {
    id,
    year: schoolYear,
    name: "Turma de " + schoolYear,
    art: closed ? 1 : 0,
    closed,
    lessons: lessons.map(([s, p]) => ({ subject: "d" + s, teacher: "p" + p })),
    students: students.map((n) => "s" + n),
    withdrawn: [],
  };
}

// Consolida os exemplos antigos por ano, preservando o primeiro responsável por disciplina.
function migrateAnnualGroups(data) {
  const annual = new Map();
  for (const group of data.groups) {
    if (!annual.has(group.year)) annual.set(group.year, annualGroup(group.id, group.year, group.closed));
    const target = annual.get(group.year);
    target.closed = target.closed && group.closed;
    for (const lesson of group.lessons) {
      if (!target.lessons.some((l) => l.subject === lesson.subject)) target.lessons.push(lesson);
    }
    target.students = [...new Set([...target.students, ...group.students])];
    target.withdrawn.push(...group.withdrawn);
    for (const list of data.lists) {
      if (list.group === group.id) list.group = target.id;
    }
  }
  data.groups = [...annual.values()];
  return data;
}
const subjectName = (id) => byId(db.subjects, id)?.name || "";
const personName = (id) => byId(db.people, id)?.name || "";
const asOptions = (items) => items.map((i) => [i.id, i.name]);
const groupName = (g) => g.name + " · Noturno";
const statusPill = (g) => (g.closed ? pill("Encerrada") : pill("Ativa", "mint"));
const readOnly = `<div class="notice">${icon("lock")}Turma encerrada. O histórico está disponível apenas para consulta.</div>`;
const backLink = (target, title) => goBtn(target, title, "back", "plain back");
const canManage = (g) => g && !g.closed && allowed("coord");
const ownLessons = (g) => g.lessons.filter((l) => l.teacher === user.id);
function ownGroups() {
  if (allowed("teacher")) return db.groups.filter((g) => ownLessons(g).length);
  if (allowed("student")) return db.groups.filter((g) => g.students.includes(user.id));
  return allowed("coord") ? db.groups : [];
}
function teacherSubjects() {
  if (!allowed("teacher")) return [];
  return db.subjects.filter((s) => db.groups.some((g) => !g.closed && ownLessons(g).some((l) => l.subject === s.id)));
}
function classCard(g) {
  const teacher = user.role === "teacher",
    coord = user.role === "coord";
  const lessons = teacher ? ownLessons(g) : g.lessons;
  const path = coord ? "class-group/" + g.id : teacher ? "lesson/" + g.id : "student/" + g.id;
  return `<a class="class-card" href="#${path}"><div class="art">${landscape(g.art)}<b>Noturno</b></div>
    <div class="card-body"><div class="between">${statusPill(g)}${icon(g.closed ? "lock" : "next")}</div><h2>${esc(g.name)}</h2>
    ${
      teacher
        ? `<p>${lessons.map((l) => esc(subjectName(l.subject))).join(" · ")}</p>`
        : `<div class="meta"><span>${icon("book", 17)}${count(lessons.length, "disciplina")}</span>
      ${coord ? `<span>${icon("users", 17)}${count(g.students.length, "aluno")}</span>` : ""}</div>`
    }</div></a>`;
}
function groupsView() {
  const coord = user.role === "coord",
    teacher = user.role === "teacher";
  const groups = [...ownGroups()].sort((a, b) => b.year - a.year);
  const title = coord ? "Turmas" : "Minhas turmas";
  const intro = coord
    ? "Consulte a turma noturna de cada ano para organizar a grade e as matrículas."
    : teacher
      ? "Selecione uma turma para consultar as disciplinas que você leciona."
      : "Consulte suas matrículas e as disciplinas de cada turma.";
  const emptyText = coord
    ? "Crie uma turma para montar a primeira grade."
    : teacher
      ? "A coordenação ainda não atribuiu uma disciplina a você."
      : "Sua inscrição foi aprovada. Aguarde a coordenação realizar a matrícula.";
  afterRender = () => {
    if (!groups.length) return;
    const filter = () => {
      const filtered = groups.filter((g) => {
        const lessons = teacher ? ownLessons(g) : g.lessons;
        return matches($("#search").value, groupName(g), ...lessons.map((l) => subjectName(l.subject)));
      });
      $("#groups").innerHTML = filtered.length
        ? `<div class="grid">${filtered.map(classCard).join("")}</div>`
        : empty(
            "search",
            "Nenhuma turma encontrada",
            "Tente outro ano ou disciplina.",
            action("resetGroups", "Limpar busca"),
          );
    };
    $("#search").oninput = filter;
    actions.resetGroups = () => {
      $("#search").value = "";
      filter();
    };
    filter();
  };
  return shell(
    coord ? "Coordenação" : roles[user.role],
    title,
    heading(
      coord ? "Organização acadêmica" : roleTitle(user.role),
      title,
      intro,
      coord ? action("newGroup", "Nova turma", "plus", "primary") : "",
    ) +
      (groups.length
        ? `<div class="filters bar">${search("Buscar por ano ou disciplina")}</div><div id="groups"></div>`
        : empty("cap", "Nenhuma turma vinculada", emptyText)),
  );
}
views["class-groups"] = { role: "coord", page: groupsView };
views["my-classes"] = { role: "teacher", page: groupsView };
actions.newGroup = () => {
  let nextYear = year;
  while (db.groups.some((g) => g.year === nextYear)) nextYear++;
  popup(
    "Nova turma",
    form(
      "group",
      field("Ano letivo", "year", nextYear, "type=number required min=1000 max=9999 autofocus") +
        '<p class="hint">O pré-universitário tem uma turma por ano, sempre no período noturno. Depois de criar a turma, monte a grade e matricule os alunos.</p>',
      "Criar turma",
    ),
  );
};
forms.group = (values) => {
  if (!allowed("coord")) return;
  const schoolYear = Number(values.year);
  if (db.groups.some((g) => g.year === schoolYear)) return error("Já existe uma turma para " + schoolYear + ".");
  const group = annualGroup(uid(), schoolYear);
  db.groups.unshift(group);
  save("Turma criada.");
  go("class-group/" + group.id);
};
function subjectUses(id) {
  return db.groups.filter((g) => g.lessons.some((l) => l.subject === id));
}
function linked(id) {
  return (
    subjectUses(id).length || db.topics.some((t) => t.subject === id) || db.questions.some((q) => q.subject === id)
  );
}
views.subjects = {
  role: "coord",
  page: () => {
    afterRender = () => {
      const refresh = () => {
        const rows = db.subjects.filter((s) => matches($("#search").value, s.name));
        $("#subjects").innerHTML = rows.length
          ? rows
              .map(
                (s) => `<div class="row">
        <div class="person grow">${badge("book", palette[db.subjects.indexOf(s) % 6])}<div><h3>${esc(s.name)}</h3>
        <p class="hint">${count(subjectUses(s.id).length, "turma vinculada", "turmas vinculadas")}</p></div></div>
        ${s.essay ? pill("Permite redação", "purple") : ""}${action("subject:" + s.id, "Editar", "edit", "compact")}</div>`,
              )
              .join("")
          : empty("search", "Nenhuma disciplina encontrada", "Tente outro nome.");
      };
      $("#search").oninput = refresh;
      refresh();
    };
    return shell(
      "Coordenação",
      "Disciplinas",
      heading(
        "Organização acadêmica",
        "Disciplinas",
        "Mantenha um catálogo único para todas as turmas e anos letivos.",
        action("subject", "Nova disciplina", "plus", "primary"),
      ) + panel("Catálogo de disciplinas", '<div id="subjects"></div>', search("Buscar disciplina")),
    );
  },
};
actions.subject = (id) => {
  const s = byId(db.subjects, id);
  const remove = !s
    ? ""
    : linked(id)
      ? `<p class="notice">${icon("lock")}A disciplina está em uso. Você pode editar os dados, mas não removê-la.</p>`
      : action("removeSubject:" + id, "Remover disciplina", "trash", "danger");
  popup(
    s ? "Editar disciplina" : "Nova disciplina",
    form(
      "subject",
      field("Nome da disciplina", "name", s?.name, "maxlength=100 required autofocus") +
        `<label class="check"><input type="checkbox" name="essay" ${s?.essay ? "checked" : ""}>Permitir redações</label>
    <p class="hint">Habilita o registro de redações nesta disciplina.</p>${remove}`,
      s ? "Salvar alterações" : "Criar disciplina",
      id,
    ),
  );
};
forms.subject = ({ name, essay }, id) => {
  if (!allowed("coord")) return;
  name = name.trim();
  if (!name || db.subjects.some((s) => s.id !== id && same(s.name, name)))
    return error("Informe um nome de disciplina disponível.");
  const data = { name, essay: !!essay };
  if (id) Object.assign(byId(db.subjects, id), data);
  else db.subjects.unshift({ id: uid(), ...data });
  save("Disciplina salva.");
  render();
};
actions.removeSubject = (id) =>
  confirmAction(
    "Remover disciplina?",
    subjectName(id) + " será removida do catálogo.",
    "deleteSubject:" + id,
    "Remover",
    true,
  );
actions.deleteSubject = (id) => {
  if (!allowed("coord") || linked(id)) return;
  db.subjects = db.subjects.filter((s) => s.id !== id);
  save("Disciplina removida.");
  render();
};

function grade(g) {
  const edit = canManage(g);
  return panel(
    "Grade da turma",
    g.lessons.length
      ? g.lessons
          .map(
            (l, i) => `<div class="row">
    <div class="person grow">${badge("book", palette[i % 6])}<div><h3>${esc(subjectName(l.subject))}</h3>
    <p>${esc(personName(l.teacher))}</p></div></div>
    ${edit ? action("assign:" + l.subject, "Trocar professor", "edit", "compact") : ""}</div>`,
          )
          .join("")
      : empty(
          "book",
          "Grade vazia",
          edit ? "Escolha a disciplina e o professor responsável." : "A coordenação ainda não montou a grade.",
        ),
    edit ? action("assign", "Adicionar disciplina", "plus", "primary compact") : "",
  );
}
views["class-group"] = {
  role: "coord",
  page: () => {
    const g = byId(db.groups, param);
    if (!g) return go("class-groups");
    const roster = subpage === "students";
    return shell(
      "Turmas",
      g.name,
      backLink("class-groups", "Todas as turmas") +
        heading(
          "Pré-universitário · Noturno",
          g.name,
          count(g.lessons.length, "disciplina") +
            " · " +
            count(g.students.length, "aluno matriculado", "alunos matriculados"),
          statusPill(g),
        ) +
        (g.closed ? readOnly : "") +
        `<div class="tabs underline">
      ${goBtn("class-group/" + g.id, "Grade", "book", "", `aria-pressed="${!roster}"`)}
      ${goBtn("class-group/" + g.id + "/students", "Alunos", "users", "", `aria-pressed="${roster}"`)}</div>` +
        (roster ? enrollments(g) : grade(g)),
    );
  },
};
actions.assign = (subject = "") => {
  const g = byId(db.groups, param);
  if (!canManage(g)) return;
  const current = g.lessons.find((l) => l.subject === subject);
  const available = db.subjects.filter((s) => !g.lessons.some((l) => l.subject === s.id));
  const teachers = db.people.filter((p) => p.role === "teacher" && p.active);
  if (!current && !available.length)
    return popup(
      "Grade completa",
      "<p>Todas as disciplinas do catálogo já fazem parte da grade.</p>" +
        goBtn("subjects", "Abrir catálogo", "book"),
    );
  popup(
    current ? "Trocar professor" : "Adicionar disciplina",
    form(
      "assign",
      `<p>${esc(groupName(g))}</p>` +
        (current
          ? `<h3>${esc(subjectName(subject))}</h3>`
          : select(
              "Disciplina",
              "subject",
              [["", "Selecione a disciplina"], ...asOptions(available)],
              "",
              "required",
            )) +
        select(
          "Professor responsável",
          "teacher",
          [["", "Selecione o professor"], ...asOptions(teachers)],
          current?.teacher,
          "required",
        ) +
        '<p class="hint">Apenas professores com conta ativa aparecem nesta lista.</p>',
      "Salvar vínculo",
      subject,
    ),
  );
};
forms.assign = ({ subject, teacher }, previous) => {
  const g = byId(db.groups, param),
    p = byId(db.people, teacher);
  if (!canManage(g) || !p?.active || p.role !== "teacher") return error("Confira a turma e o professor.");
  if (previous) g.lessons.find((l) => l.subject === previous).teacher = teacher;
  else if (!byId(db.subjects, subject) || g.lessons.some((l) => l.subject === subject))
    return error("Escolha uma disciplina disponível.");
  else g.lessons.push({ subject, teacher });
  save("Grade atualizada.");
  render();
};
function enrollments(g) {
  const rows = g.students
    .map(
      (id, i) => `<div class="row"><div class="person grow">${avatar(personName(id), i)}
    <div><h3>${esc(personName(id))}</h3><p class="hint">${esc(byId(db.people, id).email)}</p></div></div>
    ${g.closed ? "" : action("withdraw:" + id, "Desmatricular", "", "compact danger")}</div>`,
    )
    .join("");
  return (
    panel(
      "Alunos matriculados",
      rows || empty("users", "Nenhum aluno matriculado", "A matrícula é uma etapa separada da aprovação."),
      g.closed ? "" : action("enroll", "Matricular aluno", "plus", "primary compact"),
    ) +
    (g.withdrawn.length
      ? panel(
          "Histórico de saídas",
          g.withdrawn
            .map(
              (w) => `<div class="row"><strong class="grow">${esc(personName(w.id))}</strong>
    Desmatrícula em ${date(w.when)}</div>`,
            )
            .join(""),
        )
      : "")
  );
}
actions.enroll = () => {
  const g = byId(db.groups, param);
  if (!canManage(g)) return;
  popup(
    "Matricular aluno",
    `<p>${esc(groupName(g))} · Apenas alunos aprovados</p>${search("Buscar por nome ou e-mail", "lookup")}<div id="candidates"></div>`,
  );
  const refresh = () => {
    const rows = db.people.filter(
      (p) =>
        p.role === "student" &&
        p.approved &&
        p.active &&
        !g.students.includes(p.id) &&
        matches($("#lookup").value, p.name, p.email),
    );
    $("#candidates").innerHTML = rows.length
      ? rows
          .map(
            (p) => `<div class="row"><div class="grow"><h3>${esc(p.name)}</h3><p class="hint">${esc(p.email)}</p></div>
      ${action("enrollStudent:" + p.id, "Selecionar", "", "compact")}</div>`,
          )
          .join("")
      : empty("users", "Nenhum aluno disponível", "Alunos já matriculados ficam fora da busca.");
  };
  $("#lookup").oninput = refresh;
  refresh();
};
actions.enrollStudent = (id) =>
  confirmAction(
    "Confirmar matrícula?",
    personName(id) + " terá acesso à turma " + groupName(byId(db.groups, param)) + ".",
    "membership:" + id + ":in",
    "Matricular",
  );
actions.withdraw = (id) =>
  confirmAction(
    "Encerrar matrícula?",
    personName(id) + " perderá o acesso à turma. O histórico ficará preservado.",
    "membership:" + id + ":out",
    "Desmatricular",
    true,
  );
actions.membership = (id, direction) => {
  const g = byId(db.groups, param),
    student = byId(db.people, id);
  if (!canManage(g) || student?.role !== "student") return;
  if (direction === "in") {
    if (!student.active || !student.approved || g.students.includes(id))
      return error("Aluno indisponível para matrícula.");
    g.students.push(id);
  } else {
    if (!g.students.includes(id)) return;
    g.students = g.students.filter((x) => x !== id);
    g.withdrawn.unshift({ id, when: Date.now() });
  }
  save(direction === "in" ? "Matrícula confirmada." : "Matrícula encerrada.");
  render();
};
views.lesson = {
  role: "teacher",
  page: () => {
    const g = byId(ownGroups(), param);
    if (!g) return go("my-classes");
    const lessons = ownLessons(g);
    const active = lessons.find((l) => l.subject === subpage) || lessons[0];
    const lists = db.lists.filter((l) => l.group === g.id && l.subject === active.subject);
    return shell(
      "Minhas turmas",
      g.name,
      backLink("my-classes", "Minhas turmas") +
        heading("Pré-universitário · Noturno", g.name, "Selecione a disciplina para ver suas listas.", statusPill(g)) +
        (g.closed ? readOnly : "") +
        `<div class="tabs">${lessons.map((l) => goBtn("lesson/" + g.id + "/" + l.subject, subjectName(l.subject), "", "", `aria-pressed="${l === active}"`)).join("")}</div>` +
        panel(
          "Listas da disciplina",
          lists.length ? lists.map(listRow).join("") : empty("list", "Nenhuma lista nesta disciplina"),
          g.closed ? "" : action("newList:" + g.id + ":" + active.subject, "Nova lista", "plus", "primary compact"),
        ),
    );
  },
};
views.student = {
  role: "student",
  page: () => {
    if (!user.approved)
      return shell(
        "Aluno",
        "Inscrição",
        heading("Área do aluno", "Minha inscrição") +
          panel(
            "Status da inscrição",
            "<p>Recebemos seus dados. Aguarde a análise da coordenação.</p>",
            pill("Em análise", "gold"),
          ),
      );
    if (!param) return groupsView();
    const g = byId(ownGroups(), param);
    if (!g) return go("student");
    const visible = db.lists.filter(
      (l) => l.group === g.id && l.published && g.lessons.some((s) => s.subject === l.subject),
    );
    return shell(
      "Minhas turmas",
      g.name,
      backLink("student", "Minhas turmas") +
        heading("Pré-universitário · Noturno", g.name, "Suas disciplinas e professores responsáveis.", statusPill(g)) +
        (g.closed ? readOnly : "") +
        grade(g) +
        panel(
          "Listas publicadas",
          visible.length
            ? visible
                .map(
                  (l) =>
                    `<div class="row"><div class="grow"><h3>${esc(l.title)}</h3><p>${esc(subjectName(l.subject))} · ${count(l.items.length, "questão", "questões")}</p></div>${pill("Publicada", "mint")}</div>`,
                )
                .join("")
            : empty("list", "Nenhuma lista publicada"),
        ),
    );
  },
};

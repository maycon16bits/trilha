// E4 · Questões e listas
const sources = { AUTHORED: "Autoral", ENEM: "ENEM", OTHER_EXAM: "Outro vestibular" };
const types = {
  title: "Título",
  subtitle: "Subtítulo",
  text: "Texto",
  image: "Imagem",
  source: "Fonte",
  statement: "Enunciado",
};
const letter = (n) => String.fromCharCode(65 + n);
const block = (type, value = "") => ({ type, value });
const topicName = (id) => byId(db.topics, id)?.name || "";
function exerciseData() {
  const topics = ["Porcentagem", "Geometria plana", "Função afim", "Estatística", "Cinemática", "Energia"].map(
    (name, i) => ({
      id: "t" + i,
      subject: i < 4 ? "d1" : "d2",
      name,
    }),
  );
  const chart = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="194" viewBox="0 0 480 194">
    <rect width="480" height="194" fill="#f3f7f1" rx="12"/><g fill="#244438" font-family="sans-serif" font-size="14" text-anchor="middle">
    <text x="240" y="26" font-weight="bold">Livros emprestados por mês</text>
    <path stroke="#c4d3c5" d="M38 154h404M38 114h404M38 74h404"/>
    ${[60, 80, 100, 90]
      .map(
        (
          v,
          i,
        ) => `<rect x="${63 + 100 * i}" y="${154 - v}" width="54" height="${v}" rx="4" fill="${i === 2 ? "#2c755d" : "#91c5a6"}"/>
    <text x="${90 + 100 * i}" y="${147 - v}">${v}</text><text x="${90 + 100 * i}" y="176">${["Mar", "Abr", "Mai", "Jun"][i]}</text>`,
      )
      .join("")}</g></svg>`;
  const questions = [
    [
      0,
      "Empréstimos da biblioteca",
      "O gráfico mostra a quantidade de livros emprestados em quatro meses.",
      "Qual foi o aumento percentual de abril para maio?",
      ["10%", "15%", "20%", "25%", "30%"],
      3,
    ],
    [
      0,
      "Desconto na livraria",
      "Um livro custa R$ 80,00. A livraria oferece 15% de desconto.",
      "Qual é o preço final do livro?",
      ["R$ 12", "R$ 64", "R$ 68", "R$ 72", "R$ 76"],
      2,
    ],
    [
      1,
      "Área de um jardim",
      "Um jardim retangular tem 12 m de comprimento e 8 m de largura.",
      "Qual é a área desse jardim em metros quadrados?",
      ["20", "40", "64", "80", "96"],
      4,
    ],
    [
      2,
      "Corrida de táxi",
      "Uma corrida custa R$ 6,00 de taxa inicial e mais R$ 2,50 por quilômetro.",
      "Quanto custa percorrer 8 km?",
      ["R$ 20", "R$ 23", "R$ 26", "R$ 28", "R$ 32"],
      2,
    ],
    [
      3,
      "Notas da turma",
      "As notas de um grupo foram 6, 7, 7, 8 e 10.",
      "Qual é a mediana?",
      ["6", "7", "7,6", "8", "10"],
      1,
    ],
    [
      4,
      "Velocidade média",
      "Uma ciclista percorre 30 km em duas horas.",
      "Qual é a velocidade média, em km/h?",
      ["10", "12", "15", "20", "60"],
      2,
    ],
    [
      5,
      "Energia cinética",
      "Um corpo de massa 2 kg se desloca a 4 m/s. Considere E = mv²/2.",
      "Qual é a energia cinética em joules?",
      ["4", "8", "12", "16", "32"],
      3,
    ],
  ].map(([topic, title, text, statement, choices, correct], i) => ({
    id: "q" + i,
    author: "p1",
    subject: topics[topic].subject,
    topic: topics[topic].id,
    source: "AUTHORED",
    examYear: "",
    reference: "",
    blocks: [block("title", title), block("text", text), block("statement", statement)],
    choices,
    correct,
  }));
  questions[0].blocks.splice(2, 0, {
    type: "image",
    value: "data:image/svg+xml;charset=utf-8," + encodeURIComponent(chart),
    alt: "Março, 60 livros. Abril, 80. Maio, 100. Junho, 90.",
  });
  const lists = [
    ["Porcentagem no cotidiano", "g1", "d1", [0, 1], false, 2],
    ["Movimento e energia", "g1", "d2", [5, 6], true, -1],
    ["Revisão de matemática", "g1", "d1", [2, 3, 4, 1], true, -3],
    ["Leitura de gráficos e dados", "g1", "d1", [0, 4], false, 4],
    ["Funções e geometria", "g1", "d1", [3, 2], true, -6],
  ].map(([title, group, subject, numbers, published, days], i) => ({
    id: "l" + i,
    title,
    group,
    subject,
    items: numbers.map((n) => "q" + n),
    published,
    lesson: calendar(Date.now() + days * day),
  }));
  return { questions, topics, lists };
}
const qTitle = (q) => q.blocks[0].value;
const qLabel = (q) =>
  [subjectName(q.subject), topicName(q.topic), sources[q.source], q.examYear].filter(Boolean).join(" · ");
const accessible = (q) => q && byId(teacherSubjects(), q.subject);
const noSubject = () =>
  empty(
    "book",
    "Nenhuma disciplina ativa",
    "A coordenação precisa vincular você a uma disciplina em uma turma ativa.",
    goBtn("my-classes", "Minhas turmas"),
  );
function preview(q) {
  return `<article class="preview">${q.blocks
    .map((b) => {
      if (b.type === "image")
        return b.value
          ? `<img src="${esc(b.value)}" alt="${esc(b.alt)}">`
          : '<div class="placeholder">Imagem da questão</div>';
      const tag = { title: "h2", subtitle: "h3", text: "p", source: "small", statement: "strong" }[b.type];
      return `<${tag} class="${b.value ? "" : "muted"}">${esc(b.value || types[b.type])}</${tag}>`;
    })
    .join(
      "",
    )}<div class="answers">${q.choices.map((c, i) => `<div><span>${letter(i)}</span>${esc(c || "Alternativa " + letter(i))}</div>`).join("")}</div></article>`;
}
function questionRow(q) {
  return `<div class="row"><div class="person grow">${badge(q.blocks.some((b) => b.type === "image") ? "image" : "book", q.subject === "d1" ? "teal" : "blue")}
    <div><h3>${esc(qTitle(q))}</h3><p class="hint">${esc(qLabel(q))}</p></div></div>
    ${q.archived ? pill("Arquivada") : ""}${action("preview:" + q.id, "Ver questão", "eye", "compact")}</div>`;
}
views["question-bank"] = {
  role: "teacher",
  page: () => {
    const subjects = teacherSubjects();
    afterRender = () => {
      if (!subjects.length) return;
      const refresh = () => {
        const rows = db.questions.filter(
          (q) =>
            accessible(q) &&
            !!q.archived === ($("#archived").value === "yes") &&
            (!$("#subject").value || q.subject === $("#subject").value) &&
            (!$("#source").value || q.source === $("#source").value) &&
            matches($("#search").value, qTitle(q), topicName(q.topic)),
        );
        $("#bankItems").innerHTML = rows.length
          ? rows.map(questionRow).join("")
          : empty("library", "Nenhuma questão encontrada", "Ajuste os filtros ou cadastre uma questão.");
      };
      $(".filters").oninput = refresh;
      refresh();
    };
    return shell(
      "Professor",
      "Questões",
      heading(
        "Exercícios",
        "Banco de questões",
        "Reutilize questões da mesma disciplina em diferentes turmas.",
        subjects.length ? goBtn("question", "Nova questão", "plus", "primary") : "",
      ) +
        (subjects.length
          ? `<section class="panel"><div class="filters">${search("Buscar por título ou assunto")}
      ${dropdown("subject", "Disciplina", [["", "Todas as disciplinas"], ...asOptions(subjects)])}
      ${dropdown("source", "Origem", [["", "Todas as origens"], ...Object.entries(sources)])}
      ${dropdown("archived", "Situação", [
        ["no", "Ativas"],
        ["yes", "Arquivadas"],
      ])}</div><div id="bankItems"></div></section>`
          : noSubject()),
    );
  },
};
actions.preview = (id) => {
  const q = byId(db.questions, id);
  if (!accessible(q)) return;
  const manage = route === "question-bank" && q.author === user.id;
  popup(
    "Detalhes da questão",
    `<p>${esc(qLabel(q))}</p><div class="panel">${preview(q)}</div>
    <div class="notice">Gabarito do professor · Alternativa ${letter(q.correct)}</div>
    ${q.reference ? `<p>Fonte: ${esc(q.reference)}</p>` : ""}
    ${
      manage
        ? `<div class="actions end">${action("archive:" + id, q.archived ? "Restaurar" : "Arquivar", "archive")}
      ${q.archived ? "" : goBtn("question/" + q.id, "Editar questão", "edit", "primary")}</div>`
        : ""
    }`,
  );
};
actions.archive = (id) => {
  const q = byId(db.questions, id);
  if (!accessible(q) || q.author !== user.id) return;
  if (q.archived) return actions.toggleArchive(id);
  confirmAction(
    "Arquivar questão?",
    "A questão sai do banco ativo. As listas publicadas e o histórico ficam preservados.",
    "toggleArchive:" + id,
    "Arquivar",
  );
};
actions.toggleArchive = (id) => {
  const q = byId(db.questions, id);
  if (!accessible(q) || q.author !== user.id) return;
  q.archived = !q.archived;
  save(q.archived ? "Questão arquivada." : "Questão restaurada.");
  render();
};

let question, list;
function blankQuestion(subject) {
  return {
    subject,
    topic: "",
    source: "AUTHORED",
    reference: "",
    examYear: "",
    author: user.id,
    blocks: [block("title"), block("text"), block("statement")],
    choices: ["", "", "", "", ""],
    correct: -1,
  };
}
function orderButtons(kind, i, length) {
  return `<div class="order">${mini(kind + ":" + i + ":-1", "Mover para cima", "up", !i)}
    ${mini(kind + ":" + i + ":1", "Mover para baixo", "down", i === length - 1)}${mini(kind + ":" + i + ":0", "Remover", "trash")}</div>`;
}
function reorder(items, i, delta) {
  const index = Number(i),
    move = Number(delta);
  if (index + move < 0 || index + move >= items.length) return;
  const [item] = items.splice(index, 1);
  if (move) items.splice(index + move, 0, item);
}
function blockEditor(b, i) {
  const fixed = b.type === "title" || b.type === "statement";
  const hint = {
    title: "Dê um título à questão",
    text: "Escreva o texto de apoio",
    statement: "Qual pergunta o aluno deve responder?",
  };
  const attrs = `aria-label="${types[b.type]} do bloco ${i + 1}" data-block="${i}" placeholder="${hint[b.type] || types[b.type]}" required`;
  return `<div class="block"><div class="between"><strong><span class="number">${i + 1}</span>${types[b.type]}</strong>
      ${fixed ? icon("lock", 16) : orderButtons("moveBlock", i - 1, question.blocks.length - 2)}</div>
      ${
        b.type === "image"
          ? `${b.value ? `<img src="${esc(b.value)}" alt="${esc(b.alt)}">` : ""}
        <label class="upload">${icon("image")}${b.value ? "Substituir imagem" : "Selecionar imagem"}
        <input type="file" class="sr-only" data-file="${i}" accept="image/png,image/jpeg,image/webp"></label>
        <p class="hint">PNG, JPG ou WebP até 2 MB.</p><div class="error" role="alert"></div>
        ${field("Texto alternativo", "alt" + i, b.alt, `data-alt="${i}" required placeholder="Descreva a figura"`)}`
          : ["text", "statement"].includes(b.type)
            ? `<textarea ${attrs}>${esc(b.value)}</textarea>`
            : `<input ${attrs} value="${esc(b.value)}">`
      }
    </div>`;
}
actions.studentPreview = () => popup("Prévia do aluno", preview(question));
function refreshBlocks() {
  $("#blocks").innerHTML = question.blocks.map(blockEditor).join("");
  updatePreview();
}
function updatePreview() {
  $("#preview").innerHTML = preview(question);
}
function refreshChoices() {
  $("#choices").innerHTML = question.choices
    .map(
      (c, i) => `<div class="choice">
    <label><input type="radio" name="correct" value="${i}" required aria-label="Correta: ${letter(i)}" ${question.correct === i ? "checked" : ""}>${letter(i)}</label>
    <input data-choice="${i}" value="${esc(c)}" required aria-label="Alternativa ${letter(i)}" placeholder="Alternativa ${letter(i)}">
    ${mini("removeChoice:" + i, "Remover alternativa " + letter(i), "x", question.choices.length <= 2)}</div>`,
    )
    .join("");
  updatePreview();
}
actions.removeChoice = (index) => {
  const i = Number(index);
  question.choices.splice(i, 1);
  if (question.correct === i) question.correct = -1;
  if (question.correct > i) question.correct--;
  refreshChoices();
};
actions.addChoice = () => {
  if (question.choices.length >= 26) return toast("Todas as letras já estão em uso.");
  question.choices.push("");
  refreshChoices();
};
actions.moveBlock = (i, delta) => {
  const body = question.blocks.slice(1, -1);
  reorder(body, i, delta);
  question.blocks = [question.blocks[0], ...body, question.blocks.at(-1)];
  refreshBlocks();
};
actions.addBlock = (type) => {
  const i = question.blocks.length - 1;
  question.blocks.splice(i, 0, block(type));
  refreshBlocks();
  $("#blocks").children[i].querySelector("input,textarea")?.focus();
};
actions.topic = () => {
  popup(
    "Selecionar assunto",
    `<p>${esc(subjectName(question.subject))}</p>${search("Buscar ou criar assunto", "topicQuery")}
    <div id="topicResults"></div>${errorBox}`,
    "modal",
  );
  const update = () => {
    const text = $("#topicQuery").value.trim();
    const topics = db.topics.filter((t) => t.subject === question.subject && matches(text, t.name));
    $("#topicResults").innerHTML =
      topics.map((t) => action("choose:" + t.id, t.name, "book", "topic")).join("") +
      (text && !topics.some((t) => same(text, t.name))
        ? action("createTopic", "Criar “" + text + "”", "plus", "topic primary")
        : !topics.length
          ? "<p>Digite um nome para criar o primeiro assunto.</p>"
          : "");
  };
  $("#topicQuery").oninput = update;
  update();
  $("#topicQuery").focus();
};
actions.createTopic = () => {
  const name = $("#topicQuery").value.trim();
  if (!name || name.length > 150) return error("Use de 1 a 150 caracteres.");
  if (!accessible(question)) return;
  const topic = { id: uid(), subject: question.subject, name };
  db.topics.push(topic);
  save("Assunto criado.");
  actions.choose(topic.id);
};
actions.choose = (id) => {
  if (byId(db.topics, id)?.subject !== question.subject) return;
  $("#topicField .error").textContent = "";
  question.topic = id;
  $("#topicName").textContent = topicName(id);
  dialog.close();
};
async function loadImage(input) {
  const file = input.files[0],
    b = question.blocks[input.dataset.file],
    parent = input.closest(".block");
  if (!file) return;
  input.value = "";
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 2 * 1024 * 1024)
    return error("Escolha uma imagem PNG, JPG ou WebP de até 2 MB.", parent);
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1000 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, bitmap.width * scale);
    canvas.height = Math.max(1, bitmap.height * scale);
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    b.value = canvas.toDataURL("image/webp", 0.88);
    if (route === "question") refreshBlocks();
  } catch {
    error("Não foi possível abrir a imagem. Escolha outro arquivo.", parent);
  }
}
function bindEditor() {
  refreshBlocks();
  refreshChoices();
  $("#editor").oninput = (e) => {
    const el = e.target,
      attrs = el.dataset;
    if (el.type === "file") return;
    if (attrs.block != null) question.blocks[attrs.block].value = el.value;
    else if (attrs.alt != null) question.blocks[attrs.alt].alt = el.value;
    else if (attrs.choice != null) question.choices[attrs.choice] = el.value;
    else if (el.name === "correct") question.correct = Number(el.value);
    else {
      question[el.name] = el.value;
      if (el.name === "subject") {
        question.topic = "";
        $("#topicName").textContent = "Selecionar assunto";
      }
    }
    updatePreview();
  };
  $("#editor").onchange = (e) => {
    if (e.target.type === "file") loadImage(e.target);
  };
}
views.question = {
  role: "teacher",
  page: () => {
    const subjects = teacherSubjects();
    const old = byId(db.questions, param);
    if (!subjects.length || (param && (!accessible(old) || old.author !== user.id || old.archived))) return go("question-bank");
    question = old ? clone(old) : blankQuestion(subjects[0].id);
    const q = question;
    afterRender = bindEditor;
    return shell(
      "Banco de questões",
      "Editor",
      backLink("question-bank", "Banco de questões") +
        heading(
          "Exercícios",
          param ? "Editar questão" : "Nova questão",
          "Monte o conteúdo e confira a prévia antes de salvar.",
          action("studentPreview", "Ver prévia", "eye", "show-preview"),
        ) +
        `<form data-form="question" id="editor" class="split">
      <div class="stack">
        ${panel(
          "Identificação",
          `<div class="two">
          ${select("Disciplina", "subject", asOptions(subjects), q.subject, old && db.lists.some((l) => l.items.includes(q.id)) ? "disabled" : "")}
          <div class="label" id="topicField">Assunto<button type="button" class="select-like" data-action="topic"><span id="topicName">${esc(topicName(q.topic) || "Selecionar assunto")}</span>${icon("down", 16)}</button><div class="error" role="alert"></div></div>
          ${select("Origem", "source", Object.entries(sources), q.source)}
          ${field("Ano da prova (opcional)", "examYear", q.examYear, "type=number min=1000 max=9999")}
          <div class="full">${field("Fonte (opcional)", "reference", q.reference, "maxlength=200")}</div></div>`,
        )}
        ${panel(
          "Blocos da questão",
          `<p class="hint">Use pelo menos três blocos. O enunciado vem por último.</p>
          <div id="blocks"></div><div class="actions">${["text", "image", "subtitle", "source"].map((t) => action("addBlock:" + t, types[t], "plus", "compact")).join("")}</div>`,
        )}
        ${panel("Alternativas", `<p class="hint">Marque uma única resposta correta.</p><div id="choices"></div>${action("addChoice", "Alternativa", "plus", "compact")}`)}
        ${errorBox}<div class="actions end">${goBtn("question-bank", "Cancelar")}${submit("Salvar questão", "check")}</div>
      </div><aside class="panel floating"><div class="between"><h2>Prévia do aluno</h2>${icon("eye")}</div><div id="preview"></div></aside>
    </form>`,
    );
  },
};
forms.question = () => {
  const q = question;
  if (q.id && db.lists.some((l) => l.items.includes(q.id) && l.subject !== q.subject))
    return error("Uma questão incluída em lista deve manter a disciplina.", $("#editor"));
  if (!accessible(q) || byId(db.topics, q.topic)?.subject !== q.subject) {
    $('[data-action="topic"]').focus();
    return error("Selecione um assunto da disciplina.", $("#topicField"));
  }
  if (
    q.blocks.length < 3 ||
    !q.blocks.some((b) => ["image", "text"].includes(b.type)) ||
    q.blocks.at(-1).type !== "statement"
  )
    return error("Inclua um bloco de texto ou imagem entre o título e o enunciado.", $("#editor"));
  const invalid = q.blocks.findIndex((b) => !b.value.trim() || (b.type === "image" && !b.alt?.trim()));
  if (invalid >= 0) return error("Complete o bloco " + (invalid + 1) + " antes de salvar.", $("#editor"));
  if (
    !q.choices[q.correct] ||
    q.choices.some((c) => !c.trim()) ||
    new Set(q.choices.map(normalize)).size !== q.choices.length
  )
    return error("Preencha alternativas distintas e escolha uma única resposta correta.", $("#editor"));
  if (q.id) Object.assign(byId(db.questions, q.id), q);
  else db.questions.unshift({ ...q, id: uid() });
  save("Questão salva no banco.");
  go("question-bank");
};

function listAccess(l, write = false) {
  const g = byId(db.groups, l?.group);
  return (
    allowed("teacher") &&
    g &&
    ownLessons(g).some((x) => x.subject === l.subject) &&
    (!write || (!g.closed && !l.published))
  );
}
const itemCount = (l) => count(l.items.length, "questão", "questões");
const listStatus = (l) => (l.published ? pill("Publicada", "mint") : pill("Rascunho", "gold"));
function listRow(l) {
  const edit = listAccess(l, true);
  return `<div class="row list-row">
    <div class="person grow">${badge(l.published ? "list" : "edit", l.published ? "mint" : "gold")}
      <div><h3>${esc(l.title)}</h3><p>${esc(subjectName(l.subject))} · ${esc(groupName(byId(db.groups, l.group)))}</p>
      <div class="meta"><span>${icon("calendar", 16)}${l.lesson ? date(l.lesson) : "Sem data"}</span><span>${icon("layers", 16)}${itemCount(l)}</span></div>
      </div></div>${listStatus(l)}${goBtn("question-list/" + l.id, edit ? "Editar lista" : "Ver lista", "", "compact")}
    </div>`;
}
views["question-lists"] = {
  role: "teacher",
  page: () => {
    const lists = db.lists.filter((l) => listAccess(l));
    const subjects = teacherSubjects();
    afterRender = () => {
      const filter = () => {
        const visible = lists.filter(
          (l) =>
            (!$("#status").value || l.published === ($("#status").value === "published")) &&
            (!$("#group").value || l.group === $("#group").value) &&
            matches($("#search").value, l.title, subjectName(l.subject)),
        );
        $("#lists").innerHTML = visible.length
          ? visible.map(listRow).join("")
          : empty(
              "list",
              "Nenhuma lista encontrada",
              subjects.length
                ? "Crie uma lista ou altere os filtros."
                : "Você precisa lecionar em uma turma ativa para criar listas.",
            );
      };
      $(".filters").oninput = filter;
      filter();
    };
    return shell(
      "Professor",
      "Exercícios",
      heading(
        "Área do professor",
        "Listas de exercícios",
        "Organize as questões de cada aula e publique para suas turmas.",
        subjects.length ? action("newList", "Nova lista", "plus", "primary") : "",
      ) +
        `<section class="panel roster"><div class="sticky"><div class="between"><h2>Minhas listas</h2>${goBtn("question-bank", "Banco de questões", "library", "plain")}</div>
      <div class="filters">${search("Buscar lista ou disciplina")}
      ${dropdown("group", "Turma", [["", "Todas as turmas"], ...ownGroups().map((g) => [g.id, groupName(g)])])}
      ${dropdown("status", "Situação", [
        ["", "Todas as situações"],
        ["draft", "Rascunhos"],
        ["published", "Publicadas"],
      ])}</div>
      </div><div id="lists"></div></section>`,
    );
  },
};
actions.newList = (group, subject) => go("question-list/new/" + (group || "") + "-" + (subject || ""));
function listSummary(l) {
  return pairs([
    ["Turma", groupName(byId(db.groups, l.group))],
    ["Disciplina", subjectName(l.subject)],
    ["Aula", l.lesson ? date(l.lesson) : "Sem data"],
    ["Conteúdo", itemCount(l)],
  ]);
}
function selectedRows(l, edit) {
  return l.items.length
    ? l.items
        .map((id, i) => {
          const q = byId(db.questions, id);
          return `<div class="row"><span class="number">${i + 1}</span><div class="grow"><h3>${esc(qTitle(q))}</h3>
      <p class="hint">${esc(topicName(q.topic))}${edit && q.archived ? " · Arquivada, remova para publicar" : ""}</p></div>
      ${edit ? orderButtons("moveItem", i, l.items.length) : ""}</div>`;
        })
        .join("")
    : empty("list", "Lista vazia", "Adicione questões do banco para montar a atividade.");
}
function updateItems() {
  $("#quantity").textContent = itemCount(list);
  $("#selected").innerHTML = selectedRows(list, true);
  const available = db.questions.filter(
    (q) =>
      q.subject === list.subject &&
      !q.archived &&
      !list.items.includes(q.id) &&
      matches($("#query").value, qTitle(q), topicName(q.topic)) &&
      (!$("#origin").value || q.source === $("#origin").value),
  );
  $("#available").innerHTML = available.length
    ? available
        .map(
          (q) => `<div class="row"><div class="grow">
    <h3>${esc(qTitle(q))}</h3><p class="hint">${esc(topicName(q.topic))} · ${sources[q.source]}</p></div>
    ${mini("preview:" + q.id, "Visualizar questão", "eye")}${mini("pick:" + q.id, "Adicionar à lista", "plus")}</div>`,
        )
        .join("")
    : empty("library", "Nenhuma questão disponível", "Confira os filtros e os itens já adicionados.");
}
actions.pick = (id) => {
  const q = byId(db.questions, id);
  if (listAccess(list, true) && q?.subject === list.subject && !q.archived && !list.items.includes(id))
    list.items.push(id);
  updateItems();
};
actions.moveItem = (i, delta) => {
  reorder(list.items, i, delta);
  updateItems();
};
function lessonOptions() {
  return asOptions(db.subjects.filter((s) => ownLessons(byId(db.groups, list.group)).some((l) => l.subject === s.id)));
}
function bindList() {
  const form = $("#listEditor");
  const fields = form.elements;
  form.oninput = (e) => {
    if (e.target.name === "title" || e.target.name === "lesson") list[e.target.name] = e.target.value;
    if (e.target.id) updateItems();
  };
  form.onchange = (e) => {
    if (!["subject", "group"].includes(e.target.name)) return;
    const g = byId(db.groups, fields.group.value);
    const subject = ownLessons(g).some((l) => l.subject === fields.subject.value)
      ? fields.subject.value
      : ownLessons(g)[0].subject;
    const change = () => {
      if (subject !== list.subject) list.items = [];
      list.group = g.id;
      list.subject = subject;
      fields.group.value = list.group;
      fields.subject.innerHTML = options(lessonOptions(), list.subject);
      updateItems();
    };
    if (list.items.length && subject !== list.subject) {
      fields.group.value = list.group;
      fields.subject.value = list.subject;
      actions.switchLesson = () => {
        dialog.close();
        change();
      };
      confirmAction(
        "Trocar de disciplina?",
        "As questões selecionadas pertencem à disciplina anterior e serão removidas da lista.",
        "switchLesson",
        "Trocar disciplina",
      );
    } else change();
  };
  updateItems();
}
views["question-list"] = {
  role: "teacher",
  page: () => {
    const groups = ownGroups().filter((g) => !g.closed);
    const old = byId(db.lists, param);
    if ((old && !listAccess(old)) || (!old && (!groups.length || param !== "new"))) return go("question-lists");
    if (old && !listAccess(old, true)) {
      const g = byId(db.groups, old.group);
      return shell(
        "Listas",
        "Detalhes",
        backLink("question-lists", "Minhas listas") +
          heading("Exercícios", old.title, "", listStatus(old)) +
          (g.closed ? readOnly : "") +
          panel("Dados da lista", listSummary(old)) +
          panel(
            "Questões",
            old.items
              .map(
                (id, i) => `<details><summary>${i + 1}. ${esc(qTitle(byId(db.questions, id)))}</summary>
        ${preview(byId(db.questions, id))}</details>`,
              )
              .join(""),
          ),
      );
    }
    const g =
      groups.find((group) => ownLessons(group).some((l) => subpage === group.id + "-" + l.subject)) || groups[0];
    const subject = ownLessons(g).find((l) => subpage === g.id + "-" + l.subject)?.subject || ownLessons(g)[0].subject;
    list = old ? clone(old) : { title: "", subject, group: g.id, items: [], lesson: "", published: false };
    afterRender = bindList;
    return shell(
      "Listas",
      "Editor",
      backLink("question-lists", "Minhas listas") +
        heading(
          "Exercícios",
          old ? "Editar lista" : "Nova lista",
          "Enquanto for rascunho, só você poderá ver a lista.",
          listStatus(list),
        ) +
        `<form data-form="list" id="listEditor" class="stack">
    <div class="panel two">${field("Título da lista", "title", list.title, "required maxlength=150 placeholder='Ex.: Revisão da aula'")}
      ${field("Data da aula (opcional)", "lesson", list.lesson, "type=date")}
      ${select(
        "Turma",
        "group",
        groups.map((group) => [group.id, groupName(group)]),
        list.group,
      )}
      ${select("Disciplina", "subject", lessonOptions(), list.subject)}</div>
    <div class="split halves">
      ${panel(
        "Banco de questões",
        `<div class="filters">${search("Título ou assunto", "query")}
      ${dropdown("origin", "Origem", [["", "Todas as origens"], ...Object.entries(sources)])}</div><div id="available"></div>`,
      )}
      ${panel("Ordem da lista", '<div id="selected"></div>', '<span id="quantity" class="hint"></span>')}
    </div>${errorBox}<div class="actions end list-footer">${submit("Salvar rascunho")}${action("publish", "Publicar lista", "send", "primary")}</div></form>`,
    );
  },
};
function validList(publish) {
  if (!listAccess(list, true) || !list.title.trim()) {
    error("Informe um título e selecione uma turma e disciplina ativas.");
    return false;
  }
  if (
    publish &&
    (!list.items.length ||
      list.items.some((id) => {
        const q = byId(db.questions, id);
        return !q || q.archived || q.subject !== list.subject;
      }))
  ) {
    error("Para publicar, escolha ao menos uma questão e retire as arquivadas.");
    return false;
  }
  return true;
}
function storeList(publish) {
  if (!validList(publish)) return;
  list.published = publish;
  if (list.id) Object.assign(byId(db.lists, list.id), list);
  else db.lists.unshift({ ...list, id: uid() });
  save(publish ? "Lista publicada para a turma." : "Rascunho salvo.");
  go("question-lists");
}
forms.list = () => storeList(false);
actions.publish = () => {
  if (!$("#listEditor").reportValidity() || !validList(true)) return;
  confirmAction(
    "Publicar lista?",
    list.title + " ficará disponível para os alunos matriculados nesta turma.",
    "confirmPublish",
    "Confirmar publicação",
    false,
    listSummary(list),
  );
};
actions.confirmPublish = () => storeList(true);

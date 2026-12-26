-- RN-27. O ano continua reservado quando a turma é encerrada.
-- Anos duplicados interrompem a criação do índice sem alterar turmas ou vínculos.
CREATE UNIQUE INDEX "class_groups_school_year_key" ON "class_groups" ("school_year");

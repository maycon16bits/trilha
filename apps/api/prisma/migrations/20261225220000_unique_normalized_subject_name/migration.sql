-- A grafia de exibição fica em subjects.name. A chave serve apenas para comparar nomes.
-- Se já houver nomes equivalentes, o índice falha sem escolher ou excluir registros.
BEGIN;

CREATE FUNCTION subject_name_key(input_name text)
RETURNS text
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
RETURN lower(regexp_replace(normalize(btrim(input_name), NFD), U&'[\0300-\036F]', '', 'g'));

CREATE UNIQUE INDEX "subjects_normalized_name_key" ON "subjects" (subject_name_key("name"));

COMMIT;

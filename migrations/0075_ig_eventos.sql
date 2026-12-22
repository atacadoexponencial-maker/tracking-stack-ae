-- Eventos crus do Instagram (S18-01, spec-manychat-proprio.md).
--
-- Só tabela NOVA, nada existente muda: segura de aplicar antes do merge.
-- Uma linha por item do corpo da Meta (entry[].changes[] ou entry[].messaging[]).
-- `chave` = hash do item: a Meta reentrega o mesmo evento, e ele não pode
-- virar duas linhas (nem, mais tarde, duas respostas).
CREATE TABLE IF NOT EXISTS ig_eventos (
    chave        TEXT PRIMARY KEY,           -- sha256 hex do item
    conta        TEXT,                       -- entry[].id (conta profissional)
    campo        TEXT NOT NULL,              -- changes[].field, ou 'messaging'
    corpo        TEXT NOT NULL,              -- o item cru, em JSON
    recebido_em  INTEGER NOT NULL,           -- unix
    processado_em INTEGER                    -- preenchido pelo motor (S18-05)
);
CREATE INDEX IF NOT EXISTS idx_ig_eventos_recebido ON ig_eventos (recebido_em);

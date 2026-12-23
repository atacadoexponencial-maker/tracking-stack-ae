-- Fluxos do Instagram (S18-04, spec-manychat-proprio.md).
--
-- Só tabela NOVA, nada existente muda: segura de aplicar antes do merge.
-- rascunho = o que está sendo editado; publicado = o que o motor usa.
-- versao sobe a cada gravação: duas abas não se atropelam.
CREATE TABLE IF NOT EXISTS ig_fluxos (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    nome          TEXT NOT NULL,
    situacao      TEXT NOT NULL DEFAULT 'rascunho',   -- rascunho | ativo | pausado
    rascunho      TEXT NOT NULL,                      -- JSON { nos, arestas }
    publicado     TEXT,                               -- JSON, a versão no ar
    versao        INTEGER NOT NULL DEFAULT 1,
    criado_em     INTEGER NOT NULL,
    atualizado_em INTEGER NOT NULL,
    publicado_em  INTEGER
);
CREATE INDEX IF NOT EXISTS idx_ig_fluxos_situacao ON ig_fluxos (situacao);

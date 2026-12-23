-- Links que anotam o clique nos fluxos do Instagram (S19, spec-ig-recursos-manychat.md).
--
-- Só tabela NOVA, nada existente muda: segura de aplicar antes do merge.
-- Cada botão de link enviado a uma pessoa vira um código aleatório em
-- /ir/<codigo>, que grava o clique e leva ao destino.
CREATE TABLE IF NOT EXISTS ig_links (
    codigo             TEXT PRIMARY KEY,
    fluxo_id           INTEGER NOT NULL,
    no_id              TEXT NOT NULL,
    botao              INTEGER NOT NULL,
    pessoa_id          TEXT NOT NULL,
    destino            TEXT NOT NULL,
    criado_em          INTEGER NOT NULL,
    cliques            INTEGER NOT NULL DEFAULT 0,
    primeiro_clique_em INTEGER,
    ultimo_clique_em   INTEGER
);
CREATE INDEX IF NOT EXISTS idx_ig_links_pessoa ON ig_links (fluxo_id, pessoa_id, criado_em);
CREATE INDEX IF NOT EXISTS idx_ig_links_no ON ig_links (fluxo_id, no_id);

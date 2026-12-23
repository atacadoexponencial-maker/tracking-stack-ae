-- Motor dos fluxos do Instagram (S18-05, spec-manychat-proprio.md).
--
-- Só tabelas NOVAS, nada existente muda: seguras de aplicar antes do merge.
-- ig_fluxo_pessoas: onde cada pessoa está em cada fluxo e o que espera.
-- ig_fluxo_passos: um registro por cartão executado (base dos números, S18-07).
CREATE TABLE IF NOT EXISTS ig_fluxo_pessoas (
    fluxo_id      INTEGER NOT NULL,
    pessoa_id     TEXT NOT NULL,
    no_atual      TEXT,
    esperando     TEXT,                  -- botao | dado | tempo | NULL (terminou)
    acordar_em    INTEGER,               -- só em esperando = tempo
    contexto      TEXT NOT NULL DEFAULT '{}',   -- JSON: comentário que abriu, tentativas
    situacao      TEXT NOT NULL,         -- esperando | fim
    entrou_em     INTEGER NOT NULL,
    atualizado_em INTEGER NOT NULL,
    PRIMARY KEY (fluxo_id, pessoa_id)
);
CREATE INDEX IF NOT EXISTS idx_ig_fluxo_pessoas_acordar ON ig_fluxo_pessoas (esperando, acordar_em);
CREATE INDEX IF NOT EXISTS idx_ig_fluxo_pessoas_pessoa ON ig_fluxo_pessoas (pessoa_id);

CREATE TABLE IF NOT EXISTS ig_fluxo_passos (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    fluxo_id   INTEGER NOT NULL,
    no_id      TEXT NOT NULL,
    pessoa_id  TEXT NOT NULL,
    resultado  TEXT NOT NULL,            -- entrou | enviado | recusado | erro | clicou | dado | sim | nao | feito
    em         INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ig_fluxo_passos_fluxo ON ig_fluxo_passos (fluxo_id, em);

-- Contatos do Instagram (S18-03, spec-manychat-proprio.md).
--
-- Só tabela NOVA, nada existente muda: segura de aplicar antes do merge.
-- Uma linha por pessoa (id dela no Instagram, escopado à conta do Felipe).
-- Não vai para o ClickUp (decisão de 22/12/2026); lead_event_id guarda a
-- ligação com o lead do site quando e-mail ou telefone batem.
CREATE TABLE IF NOT EXISTS ig_contatos (
    pessoa_id           TEXT PRIMARY KEY,
    usuario             TEXT,
    nome                TEXT,
    email               TEXT,                  -- minúsculo
    telefone            TEXT,                  -- padronizado (_telefone.js)
    etiquetas           TEXT NOT NULL DEFAULT '[]',   -- JSON, sem repetição
    campos              TEXT NOT NULL DEFAULT '{}',   -- JSON
    segue               INTEGER,               -- 1 | 0 | NULL (nunca conferido)
    segue_conferido_em  INTEGER,
    ultima_mensagem_em  INTEGER,               -- abre a janela de 24 horas
    pausado             INTEGER NOT NULL DEFAULT 0,   -- conversa com a equipe
    lead_event_id       TEXT,
    criado_em           INTEGER NOT NULL,
    atualizado_em       INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ig_contatos_usuario ON ig_contatos (usuario);
CREATE INDEX IF NOT EXISTS idx_ig_contatos_atualizado ON ig_contatos (atualizado_em);

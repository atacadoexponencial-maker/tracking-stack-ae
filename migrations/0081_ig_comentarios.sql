-- Caixa de comentários do Instagram (S20, spec-ig-comentarios.md).
--
-- Tabela NOVA e preenchida com os comentários já recebidos em ig_eventos.
-- Nada existente muda: segura de aplicar antes do merge.
CREATE TABLE IF NOT EXISTS ig_comentarios (
    id             TEXT PRIMARY KEY,         -- id do comentário na Meta
    pai_id         TEXT,                     -- parent_id: é resposta a outro comentário
    pessoa_id      TEXT,
    usuario        TEXT,
    texto          TEXT,
    midia_id       TEXT,                     -- media.id (em anúncio, o anúncio)
    midia_original TEXT,                     -- media.original_media_id (o post do anúncio)
    anuncio        INTEGER NOT NULL DEFAULT 0,
    proprio        INTEGER NOT NULL DEFAULT 0, -- feito pela conta do Felipe (ManyChat, equipe ou sistema)
    recebido_em    INTEGER NOT NULL,
    respondido_em  INTEGER,                  -- primeira resposta da conta, pública ou no direct
    fluxo_id       INTEGER,                  -- funil em que a pessoa entrou por este comentário
    oculto         INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_ig_comentarios_recebido ON ig_comentarios (proprio, recebido_em);
CREATE INDEX IF NOT EXISTS idx_ig_comentarios_pai ON ig_comentarios (pai_id);

INSERT OR IGNORE INTO ig_comentarios (id, pai_id, pessoa_id, usuario, texto, midia_id, midia_original, anuncio, proprio, recebido_em)
SELECT json_extract(corpo, '$.value.id'), json_extract(corpo, '$.value.parent_id'),
       json_extract(corpo, '$.value.from.id'), json_extract(corpo, '$.value.from.username'),
       json_extract(corpo, '$.value.text'), json_extract(corpo, '$.value.media.id'),
       json_extract(corpo, '$.value.media.original_media_id'),
       CASE WHEN json_extract(corpo, '$.value.media.ad_id') IS NULL THEN 0 ELSE 1 END,
       CASE WHEN json_extract(corpo, '$.value.from.id') = conta THEN 1 ELSE 0 END,
       recebido_em
FROM ig_eventos WHERE campo = 'comments' AND json_extract(corpo, '$.value.id') IS NOT NULL;

UPDATE ig_comentarios SET respondido_em = (
  SELECT MIN(r.recebido_em) FROM ig_comentarios r WHERE r.pai_id = ig_comentarios.id AND r.proprio = 1
) WHERE proprio = 0 AND respondido_em IS NULL
  AND EXISTS (SELECT 1 FROM ig_comentarios r WHERE r.pai_id = ig_comentarios.id AND r.proprio = 1);

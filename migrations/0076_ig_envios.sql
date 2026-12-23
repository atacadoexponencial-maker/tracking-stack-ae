-- Envios pelo Instagram (S18-02, spec-manychat-proprio.md).
--
-- Só tabela NOVA, nada existente muda: segura de aplicar antes do merge.
-- Uma linha por tentativa de envio, inclusive as recusadas pelas regras da
-- Meta (para mostrar por que algo não saiu) e as que ficaram na fila do
-- limite por hora (`pedido` guarda o que mandar depois).
CREATE TABLE IF NOT EXISTS ig_envios (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    tipo         TEXT NOT NULL,              -- privada | direct | publica
    alvo         TEXT NOT NULL,              -- id do comentário (privada, publica) ou da pessoa (direct)
    status       TEXT NOT NULL,              -- enviado | recusado | fila | erro
    motivo       TEXT,                       -- por que foi recusado ou deu erro
    texto        TEXT,                       -- o que saiu (na pública, a variação sorteada)
    mensagem_id  TEXT,                       -- id devolvido pela Meta
    pedido       TEXT,                       -- JSON do pedido, só na fila
    criado_em    INTEGER NOT NULL            -- unix
);
CREATE INDEX IF NOT EXISTS idx_ig_envios_tipo ON ig_envios (tipo, status, criado_em);
CREATE INDEX IF NOT EXISTS idx_ig_envios_alvo ON ig_envios (alvo);

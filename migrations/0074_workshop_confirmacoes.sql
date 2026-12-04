-- Confirmação de presença no workshop (issue avulsa S15-01).
--
-- Só tabela NOVA, nada existente muda: segura de aplicar antes do merge.
-- Uma linha por evento + e-mail: quem confirma de novo atualiza a própria
-- linha em vez de aparecer repetido. Não é lead: não entra em event_log.
CREATE TABLE IF NOT EXISTS workshop_confirmacoes (
    evento         TEXT NOT NULL,              -- slug do evento (EVENTO.slug)
    email          TEXT NOT NULL,              -- minúsculo
    nome           TEXT NOT NULL,
    telefone       TEXT NOT NULL,              -- só dígitos, padronizado
    ip             TEXT,
    crm_situacao   TEXT,                       -- ok:<card> | sem_card | sem_credencial | erro: ...
    criado_em      INTEGER NOT NULL,           -- unix
    atualizado_em  INTEGER NOT NULL,
    PRIMARY KEY (evento, email)
);

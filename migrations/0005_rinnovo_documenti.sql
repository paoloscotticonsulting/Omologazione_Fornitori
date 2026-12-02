-- Rinnovo dei documenti in scadenza

-- Versioni: un documento rinnovato punta a quello che sostituisce.
-- review_status: NULL = caricato nel questionario (valutato con la sezione)
--                da_verificare | confermato | rifiutato = rinnovo controllato dal responsabile di sezione
ALTER TABLE files ADD COLUMN replaces_id INTEGER;
ALTER TABLE files ADD COLUMN review_status TEXT;
ALTER TABLE files ADD COLUMN review_note TEXT;
ALTER TABLE files ADD COLUMN reviewed_by TEXT;
ALTER TABLE files ADD COLUMN reviewed_at TEXT;
-- 1 = sostituito da una versione confermata: resta in archivio
ALTER TABLE files ADD COLUMN superseded INTEGER NOT NULL DEFAULT 0;
CREATE INDEX idx_files_review ON files(review_status);
CREATE INDEX idx_files_replaces ON files(replaces_id);

-- Avvisi di scadenza già inviati (stage = giorni di preavviso: 60, 30, 7, 0)
CREATE TABLE file_reminders (
  file_id  INTEGER NOT NULL REFERENCES files(id) ON DELETE CASCADE,
  stage    INTEGER NOT NULL,
  sent_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (file_id, stage)
);

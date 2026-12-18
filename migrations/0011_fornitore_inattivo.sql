-- Fornitore inattivo: niente controlli di scadenza e niente avvisi
ALTER TABLE suppliers ADD COLUMN inactive INTEGER NOT NULL DEFAULT 0;

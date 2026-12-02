-- Responsabili di sezione e valutazione per sezione

-- Sezioni principali di cui l'utente è responsabile (riceve la mail e può valutare)
CREATE TABLE user_sections (
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  section_code  TEXT NOT NULL,
  PRIMARY KEY (user_id, section_code)
);

-- Avanzamento e valutazione di ogni sezione principale per fornitore
CREATE TABLE section_reviews (
  supplier_id   INTEGER NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
  section_code  TEXT NOT NULL,
  progress      INTEGER NOT NULL DEFAULT 0,
  outcome       TEXT,            -- approvato | deroga | non_approvato (NULL = da valutare)
  note          TEXT,
  reviewer      TEXT,
  reviewed_at   TEXT,
  notified_at   TEXT,            -- mail ai responsabili inviata al raggiungimento del 100%
  PRIMARY KEY (supplier_id, section_code)
);
CREATE INDEX idx_section_reviews_outcome ON section_reviews(outcome);

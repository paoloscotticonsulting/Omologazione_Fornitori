-- Portale Omologazione fornitori - schema D1

-- Personale Chromavis autorizzato (accesso Microsoft). Solo chi è qui può entrare.
CREATE TABLE users (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  email       TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name        TEXT,
  is_admin    INTEGER NOT NULL DEFAULT 0,
  active      INTEGER NOT NULL DEFAULT 1,
  last_login  TEXT,
  created_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Sezioni del questionario. Le sottosezioni (parent_code) non sono selezionabili
-- in anagrafica: servono ad aprire/chiudere gruppi di domande tramite conditions.
CREATE TABLE sections (
  code         TEXT PRIMARY KEY,
  parent_code  TEXT REFERENCES sections(code),
  label_it     TEXT NOT NULL,
  label_en     TEXT,
  sort         INTEGER NOT NULL DEFAULT 0,
  conditions   TEXT,               -- JSON: [{"q":"HSE-001","op":"neq","v":"SI"}]
  active       INTEGER NOT NULL DEFAULT 1
);

-- Tipologie fornitore (elenco valori fornito dal procurement).
-- tags = etichette che abilitano le domande riservate (es. MATPRIME, SERVIZI).
CREATE TABLE supplier_types (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  label   TEXT NOT NULL,
  tags    TEXT NOT NULL DEFAULT '',
  sort    INTEGER NOT NULL DEFAULT 0,
  active  INTEGER NOT NULL DEFAULT 1
);

-- Domande (versione "viva", modificabile dall'admin)
CREATE TABLE questions (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  code             TEXT NOT NULL UNIQUE,
  section_code     TEXT NOT NULL REFERENCES sections(code),
  group_label      TEXT,           -- intestazione di gruppo (es. "Solo fornitura di prodotti chimici")
  sort             INTEGER NOT NULL DEFAULT 0,
  type             TEXT NOT NULL,  -- text|textarea|email|number|date|yesno|select|contacts|fields|file|acknowledge
  text_it          TEXT NOT NULL,
  text_en          TEXT,
  help_it          TEXT,
  help_en          TEXT,
  options          TEXT,           -- JSON specifico per tipo
  default_value    TEXT,
  required         INTEGER NOT NULL DEFAULT 0,
  show_it          INTEGER NOT NULL DEFAULT 1,
  show_en          INTEGER NOT NULL DEFAULT 1,
  tags             TEXT NOT NULL DEFAULT '',
  conditions       TEXT,           -- JSON, vedi sections.conditions
  requires_expiry  INTEGER NOT NULL DEFAULT 0,
  active           INTEGER NOT NULL DEFAULT 1,
  updated_at       TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_questions_section ON questions(section_code, sort);

-- Fotografie del questionario: ogni fornitore resta sulla versione ricevuta con l'invito
CREATE TABLE snapshots (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  hash        TEXT NOT NULL UNIQUE,
  content     TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE suppliers (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  name           TEXT NOT NULL,
  lang           TEXT NOT NULL DEFAULT 'it',
  type_id        INTEGER REFERENCES supplier_types(id),
  coded          INTEGER NOT NULL DEFAULT 0,
  oracle_code    TEXT,
  sections       TEXT NOT NULL DEFAULT '',  -- CSV dei codici sezione principali
  status         TEXT NOT NULL DEFAULT 'da_invitare',
  snapshot_id    INTEGER REFERENCES snapshots(id),
  progress       INTEGER NOT NULL DEFAULT 0,
  sp_folder_id   TEXT,
  sp_folder_url  TEXT,
  notes          TEXT,
  invited_at     TEXT,
  submitted_at   TEXT,
  closed_at      TEXT,
  created_by     TEXT,
  created_at     TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_suppliers_status ON suppliers(status);

-- Fino a due e-mail di accesso per fornitore
CREATE TABLE supplier_contacts (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  supplier_id  INTEGER NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
  email        TEXT NOT NULL UNIQUE COLLATE NOCASE,
  position     INTEGER NOT NULL DEFAULT 1,
  last_login   TEXT
);

CREATE TABLE answers (
  supplier_id    INTEGER NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
  question_code  TEXT NOT NULL,
  value          TEXT,
  updated_at     TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_by     TEXT,
  PRIMARY KEY (supplier_id, question_code)
);

-- Allegati: il file vive su SharePoint, qui solo i metadati
CREATE TABLE files (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  supplier_id    INTEGER NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
  question_code  TEXT NOT NULL,
  name           TEXT NOT NULL,
  size           INTEGER,
  mime           TEXT,
  sp_item_id     TEXT,
  sp_web_url     TEXT,
  expiry_date    TEXT,
  uploaded_by    TEXT,
  uploaded_at    TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleted        INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_files_supplier ON files(supplier_id, question_code);
CREATE INDEX idx_files_expiry ON files(expiry_date);

CREATE TABLE status_history (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  supplier_id  INTEGER NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
  from_status  TEXT,
  to_status    TEXT NOT NULL,
  note         TEXT,
  actor        TEXT,
  created_at   TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE otp_codes (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  email       TEXT NOT NULL COLLATE NOCASE,
  code_hash   TEXT NOT NULL,
  salt        TEXT NOT NULL,
  expires_at  INTEGER NOT NULL,
  attempts    INTEGER NOT NULL DEFAULT 0,
  used        INTEGER NOT NULL DEFAULT 0,
  created_at  INTEGER NOT NULL
);
CREATE INDEX idx_otp_email ON otp_codes(email, created_at);

CREATE TABLE sessions (
  token_hash  TEXT PRIMARY KEY,
  kind        TEXT NOT NULL,      -- user | supplier
  subject_id  INTEGER NOT NULL,   -- users.id | supplier_contacts.id
  email       TEXT NOT NULL,
  expires_at  INTEGER NOT NULL,
  created_at  INTEGER NOT NULL
);

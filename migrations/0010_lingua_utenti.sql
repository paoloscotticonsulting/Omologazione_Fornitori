-- Lingua dell'interfaccia per il personale Chromavis (scelta con le bandiere IT/EN): usata anche per le mail interne
ALTER TABLE users ADD COLUMN lang TEXT NOT NULL DEFAULT 'it';

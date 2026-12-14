-- Vecchia gestione: avvisi di scadenza per tutti i documenti con scadenza, al fornitore e ai responsabili della sezione
-- (abbinamento tipo documento → sezione concordato con il procurement). NULL = amministratori (procurement).
UPDATE legacy_doc_types SET section_code = 'CSR'   WHERE code IN ('VG-01', 'VG-02', 'VG-03', 'VG-04', 'VG-07', 'VG-15');
UPDATE legacy_doc_types SET section_code = 'FIN'   WHERE code IN ('VG-05', 'VG-18', 'VG-06');
UPDATE legacy_doc_types SET section_code = 'HSE'   WHERE code IN ('VG-DURC', 'VG-10', 'VG-11');
UPDATE legacy_doc_types SET section_code = 'QA'    WHERE code IN ('VG-09', 'VG-14');
UPDATE legacy_doc_types SET section_code = 'REG'   WHERE code = 'VG-16';
UPDATE legacy_doc_types SET section_code = 'LEGAL' WHERE code IN ('VG-12', 'VG-13');
UPDATE legacy_doc_types SET section_code = NULL    WHERE code IN ('VG-08', 'VG-17');
-- il pannello di attivazione per tipo non c'è più: gli avvisi valgono per tutti
UPDATE legacy_doc_types SET mail_group = NULL;
DELETE FROM settings WHERE key LIKE 'legacy_mail_%';

-- fornitori importati senza nuovo questionario: omologazione completa, nessuna azione richiesta
UPDATE suppliers SET progress = 100 WHERE legacy_id IS NOT NULL AND snapshot_id IS NULL;

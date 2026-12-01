-- Aggiornamento per database già inizializzati con la 0002 precedente (idempotente)

UPDATE questions SET required = 1 WHERE code IN ('FIN-025','CSR-002','HSE-002','HSE-014','HSE-024','LEGAL-006','LEGAL-008','LEGAL-010');

DELETE FROM supplier_types WHERE label IN ('Materie prime','Servizi in appalto','Terzista') AND id NOT IN (SELECT type_id FROM suppliers WHERE type_id IS NOT NULL);
INSERT INTO supplier_types (label, tags, sort) SELECT 'CONSULTING', '', 10 WHERE NOT EXISTS (SELECT 1 FROM supplier_types WHERE label = 'CONSULTING');
INSERT INTO supplier_types (label, tags, sort) SELECT 'CONSUMABLES', '', 20 WHERE NOT EXISTS (SELECT 1 FROM supplier_types WHERE label = 'CONSUMABLES');
INSERT INTO supplier_types (label, tags, sort) SELECT 'EMPL.+TEMP STAFF WELFARE+COST', '', 30 WHERE NOT EXISTS (SELECT 1 FROM supplier_types WHERE label = 'EMPL.+TEMP STAFF WELFARE+COST');
INSERT INTO supplier_types (label, tags, sort) SELECT 'EXTERNAL IT', '', 40 WHERE NOT EXISTS (SELECT 1 FROM supplier_types WHERE label = 'EXTERNAL IT');
INSERT INTO supplier_types (label, tags, sort) SELECT 'JOURNAL OR PORTAL SUBSCRIPT', '', 50 WHERE NOT EXISTS (SELECT 1 FROM supplier_types WHERE label = 'JOURNAL OR PORTAL SUBSCRIPT');
INSERT INTO supplier_types (label, tags, sort) SELECT 'LABORATORY & PRODUCTION', '', 60 WHERE NOT EXISTS (SELECT 1 FROM supplier_types WHERE label = 'LABORATORY & PRODUCTION');
INSERT INTO supplier_types (label, tags, sort) SELECT 'MAINTENANCE AND INVESTMENTS', '', 70 WHERE NOT EXISTS (SELECT 1 FROM supplier_types WHERE label = 'MAINTENANCE AND INVESTMENTS');
INSERT INTO supplier_types (label, tags, sort) SELECT 'PACK', '', 80 WHERE NOT EXISTS (SELECT 1 FROM supplier_types WHERE label = 'PACK');
INSERT INTO supplier_types (label, tags, sort) SELECT 'RAW_MATERIALS', 'MATPRIME', 90 WHERE NOT EXISTS (SELECT 1 FROM supplier_types WHERE label = 'RAW_MATERIALS');
INSERT INTO supplier_types (label, tags, sort) SELECT 'SUBCONTRACTORS', 'SUBCONTRACTOR', 100 WHERE NOT EXISTS (SELECT 1 FROM supplier_types WHERE label = 'SUBCONTRACTORS');
INSERT INTO supplier_types (label, tags, sort) SELECT 'TRANSPORT', '', 110 WHERE NOT EXISTS (SELECT 1 FROM supplier_types WHERE label = 'TRANSPORT');
INSERT INTO supplier_types (label, tags, sort) SELECT 'UTILITIES', '', 120 WHERE NOT EXISTS (SELECT 1 FROM supplier_types WHERE label = 'UTILITIES');
INSERT INTO supplier_types (label, tags, sort) SELECT 'WORKING CLOTHES', '', 130 WHERE NOT EXISTS (SELECT 1 FROM supplier_types WHERE label = 'WORKING CLOTHES');

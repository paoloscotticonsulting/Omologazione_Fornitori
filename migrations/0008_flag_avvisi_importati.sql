-- Unico flag in Rinnovi documenti: "Abilita invio scadenze fornitori importati" (spento finché il procurement non lo attiva)
INSERT INTO settings (key, value) VALUES ('legacy_mail_enabled', '0')
  ON CONFLICT(key) DO UPDATE SET value = '0';

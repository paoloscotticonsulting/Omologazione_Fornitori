/** Condizione SQL dei documenti in vigore (alias f): esclusi archivio, rinnovi in verifica o rifiutati */
export const CURRENT_FILE = `f.deleted = 0 AND f.superseded = 0 AND (f.review_status IS NULL OR f.review_status = 'confermato')`;

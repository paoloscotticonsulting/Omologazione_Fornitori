import { escapeHtml } from './crypto';
import { sendMail } from './graph';
import type { Lang } from './i18n';

function layout(origin: string, body: string, lang: Lang) {
  const foot = lang === 'en'
    ? 'This is an automatic message from the Chromavis supplier qualification portal. Please do not reply.'
    : 'Messaggio automatico del portale Omologazione fornitori Chromavis. Si prega di non rispondere.';
  return `<!doctype html><html><body style="margin:0;background:#f2f2f2;font-family:Arial,Helvetica,sans-serif;color:#000">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f2f2f2;padding:24px 0"><tr><td align="center">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff">
<tr><td style="background:#000;padding:28px 32px"><img src="${origin}/logo-white.png" alt="Chromavis" width="180" style="display:block;border:0"></td></tr>
<tr><td style="padding:32px;font-size:15px;line-height:1.55">${body}</td></tr>
<tr><td style="padding:18px 32px;border-top:1px solid #e5e5e5;font-size:12px;color:#666">${foot}</td></tr>
</table></td></tr></table></body></html>`;
}

const button = (href: string, label: string) =>
  `<p style="margin:28px 0"><a href="${href}" style="background:#000;color:#fff;text-decoration:none;padding:13px 22px;display:inline-block;font-weight:bold">${escapeHtml(label)}</a></p>`;

export async function mailOtp(to: string, code: string, minutes: number, lang: Lang, origin: string) {
  const subject = lang === 'en' ? 'Your access code' : 'Il tuo codice di accesso';
  const body = lang === 'en'
    ? `<p>Your code to sign in to the Chromavis supplier qualification portal is:</p>`
    : `<p>Il codice per accedere al portale Omologazione fornitori Chromavis è:</p>`;
  const tail = lang === 'en'
    ? `<p>It is valid for ${minutes} minutes and can be used once. If you did not request it, ignore this email.</p>`
    : `<p>È valido ${minutes} minuti e può essere usato una sola volta. Se non l’hai richiesto, ignora questa e-mail.</p>`;
  await sendMail([to], subject, layout(origin,
    `${body}<p style="font-size:32px;letter-spacing:8px;font-weight:bold;margin:20px 0">${code}</p>${tail}`, lang));
}

export async function mailInvite(to: string[], supplierName: string, lang: Lang, origin: string) {
  const login = `${origin}/login`;
  if (lang === 'en') {
    await sendMail(to, 'Chromavis supplier qualification questionnaire', layout(origin, `
      <p>Dear ${escapeHtml(supplierName)},</p>
      <p>Chromavis S.p.A. invites you to complete the supplier qualification questionnaire on our portal.</p>
      <p>To sign in, enter this email address on the portal: you will receive a one-time code, no password is needed. You can save a draft and come back at any time.</p>
      ${button(login, 'Open the portal')}
      <p>Attached documents must be currently valid.</p>
      <p>Kind regards,<br>Chromavis Purchasing</p>`, lang));
    return;
  }
  await sendMail(to, 'Questionario di omologazione fornitori Chromavis', layout(origin, `
    <p>Gentile ${escapeHtml(supplierName)},</p>
    <p>Chromavis S.p.A. vi invita a compilare il questionario di omologazione fornitori sul nostro portale.</p>
    <p>Per accedere inserite questo indirizzo e-mail sul portale: riceverete un codice monouso, senza bisogno di password. Potete salvare in bozza e riprendere in qualsiasi momento.</p>
    ${button(login, 'Apri il portale')}
    <p>I documenti allegati devono essere in corso di validità.</p>
    <p>Cordiali saluti,<br>Ufficio Acquisti Chromavis</p>`, lang));
}

export async function mailIntegration(to: string[], supplierName: string, note: string, lang: Lang, origin: string) {
  const login = `${origin}/login`;
  const n = escapeHtml(note).replace(/\n/g, '<br>');
  if (lang === 'en') {
    await sendMail(to, 'Chromavis qualification: additional information requested', layout(origin, `
      <p>Dear ${escapeHtml(supplierName)},</p>
      <p>We have reviewed your questionnaire and need some additional information:</p>
      <blockquote style="margin:16px 0;padding:12px 16px;border-left:3px solid #000;background:#f6f6f6">${n}</blockquote>
      <p>The questionnaire is open again: update it and submit it once more.</p>
      ${button(login, 'Open the portal')}
      <p>Kind regards,<br>Chromavis Purchasing</p>`, lang));
    return;
  }
  await sendMail(to, 'Omologazione Chromavis: richiesta di integrazione', layout(origin, `
    <p>Gentile ${escapeHtml(supplierName)},</p>
    <p>abbiamo esaminato il vostro questionario e vi chiediamo di integrare alcune informazioni:</p>
    <blockquote style="margin:16px 0;padding:12px 16px;border-left:3px solid #000;background:#f6f6f6">${n}</blockquote>
    <p>Il questionario è di nuovo modificabile: aggiornatelo e inviatelo nuovamente.</p>
    ${button(login, 'Apri il portale')}
    <p>Cordiali saluti,<br>Ufficio Acquisti Chromavis</p>`, lang));
}

/** Avviso interno ai responsabili: una sezione è completa e va valutata */
export async function mailSectionReady(to: string[], supplierName: string, sectionLabel: string, link: string, origin: string, lang: Lang = 'it') {
  if (lang === 'en') {
    await sendMail(to, `Qualification ${supplierName}: section ${sectionLabel} to be evaluated`, layout(origin, `
      <p>Supplier <strong>${escapeHtml(supplierName)}</strong> has completed the <strong>${escapeHtml(sectionLabel)}</strong> section of the qualification questionnaire.</p>
      <p>As the section owner, please review the answers and attached documents and give the result: Approved, Approved with derogation or Not approved.</p>
      ${button(link, 'Evaluate the section')}
      <p>Once evaluated, the section can no longer be changed by the supplier unless it is reopened.</p>`, 'en'));
    return;
  }
  await sendMail(to, `Omologazione ${supplierName}: sezione ${sectionLabel} da valutare`, layout(origin, `
    <p>Il fornitore <strong>${escapeHtml(supplierName)}</strong> ha completato la sezione <strong>${escapeHtml(sectionLabel)}</strong> del questionario di omologazione.</p>
    <p>Come responsabile della sezione, ti chiediamo di controllare le risposte e i documenti allegati e di indicare l’esito: Approvato, Approvato con deroga o Non approvato.</p>
    ${button(link, 'Valuta la sezione')}
    <p>Una volta valutata, la sezione non sarà più modificabile dal fornitore, salvo riapertura.</p>`, 'it'));
}

// ------------------------------------------------------------------ rinnovo documenti

export interface DocLine { supplier?: string; doc: string; file: string; expiry: string; days: number }

const fmt = (d: string) => d.slice(0, 10).split('-').reverse().join('/');
const gg = (n: number, lang: Lang) => (lang === 'en' ? (n === 1 ? '1 day' : `${n} days`) : n === 1 ? '1 giorno' : `${n} giorni`);
const when = (days: number, lang: Lang) =>
  days < 0 ? (lang === 'en' ? `expired ${gg(-days, lang)} ago` : `scaduto da ${gg(-days, lang)}`)
    : days === 0 ? (lang === 'en' ? 'expires today' : 'scade oggi')
      : (lang === 'en' ? `expires in ${gg(days, lang)}` : `scade tra ${gg(days, lang)}`);

function docTable(rows: DocLine[], lang: Lang, withSupplier = false) {
  const th = (s: string) => `<th align="left" style="padding:6px 8px;border-bottom:1px solid #ddd;font-size:13px;color:#555">${s}</th>`;
  const td = (s: string, color = '#000') => `<td style="padding:6px 8px;border-bottom:1px solid #eee;font-size:13px;color:${color};vertical-align:top">${s}</td>`;
  const h = lang === 'en' ? ['Document', 'File', 'Expiry', 'Supplier'] : ['Documento', 'File', 'Scadenza', 'Fornitore'];
  return `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border-collapse:collapse;margin:16px 0">
    <tr>${withSupplier ? th(h[3]) : ''}${th(h[0])}${th(h[1])}${th(h[2])}</tr>
    ${rows.map((r) => `<tr>${withSupplier ? td(escapeHtml(r.supplier)) : ''}${td(escapeHtml(r.doc))}${td(escapeHtml(r.file))}${td(`${fmt(r.expiry)}<br>${when(r.days, lang)}`, r.days <= 0 ? '#b23a2c' : '#000')}</tr>`).join('')}
  </table>`;
}

/** Avviso al fornitore: documenti da rinnovare */
export async function mailRenewalSupplier(to: string[], supplierName: string, rows: DocLine[], lang: Lang, origin: string) {
  const link = origin ? button(`${origin}/login?next=${encodeURIComponent('/fornitore/documenti')}`, lang === 'en' ? 'Update documents' : 'Aggiorna i documenti') : '';
  if (lang === 'en') {
    await sendMail(to, 'Chromavis qualification: documents to renew', layout(origin, `
      <p>Dear ${escapeHtml(supplierName)},</p>
      <p>the following documents you provided for the Chromavis supplier qualification are about to expire or have expired:</p>
      ${docTable(rows, 'en')}
      <p>Please sign in to the portal and upload the new version of each document, with its new expiry date, from the <strong>Documents</strong> page.</p>
      ${link}
      <p>Kind regards,<br>Chromavis Purchasing</p>`, 'en'));
    return;
  }
  await sendMail(to, 'Omologazione Chromavis: documenti da rinnovare', layout(origin, `
    <p>Gentile ${escapeHtml(supplierName)},</p>
    <p>i seguenti documenti forniti per l’omologazione Chromavis sono in scadenza o scaduti:</p>
    ${docTable(rows, 'it')}
    <p>Vi chiediamo di accedere al portale e caricare la nuova versione di ogni documento, con la nuova data di scadenza, dalla pagina <strong>Documenti</strong>.</p>
    ${link}
    <p>Cordiali saluti,<br>Ufficio Acquisti Chromavis</p>`, 'it'));
}

/** Avviso interno ai responsabili di sezione: documenti dei fornitori in scadenza */
export async function mailRenewalInternal(to: string[], rows: DocLine[], origin: string, lang: Lang = 'it') {
  if (lang === 'en') {
    await sendMail(to, 'Supplier qualification: expiring documents', layout(origin, `
      <p>The following documents of the sections you own are expiring or have expired. The suppliers received the renewal reminder today.</p>
      ${docTable(rows, 'en', true)}
      <p>When a supplier uploads the new version you will receive an e-mail to confirm it.</p>
      ${origin ? button(`${origin}/admin/documenti`, 'Open document renewals') : ''}`, 'en'));
    return;
  }
  await sendMail(to, 'Omologazione fornitori: documenti in scadenza', layout(origin, `
    <p>I seguenti documenti delle sezioni di cui sei responsabile sono in scadenza o scaduti. I fornitori hanno ricevuto oggi l’avviso per il rinnovo.</p>
    ${docTable(rows, 'it', true)}
    <p>Quando un fornitore carica la nuova versione riceverai una mail per confermarla.</p>
    ${origin ? button(`${origin}/admin/documenti`, 'Apri i rinnovi documenti') : ''}`, 'it'));
}

/** Avviso interno: un fornitore ha caricato un documento rinnovato da verificare */
export async function mailRenewalUploaded(to: string[], supplierName: string, doc: string, file: string, expiry: string, origin: string, lang: Lang = 'it') {
  if (lang === 'en') {
    await sendMail(to, `Qualification ${supplierName}: renewed document to be checked`, layout(origin, `
      <p>Supplier <strong>${escapeHtml(supplierName)}</strong> has uploaded the new version of a document:</p>
      <p><strong>${escapeHtml(doc)}</strong><br>${escapeHtml(file)}, new expiry date ${fmt(expiry)}</p>
      <p>Please check it and confirm or reject it.</p>
      ${button(`${origin}/admin/documenti`, 'Check the document')}`, 'en'));
    return;
  }
  await sendMail(to, `Omologazione ${supplierName}: documento rinnovato da verificare`, layout(origin, `
    <p>Il fornitore <strong>${escapeHtml(supplierName)}</strong> ha caricato la nuova versione di un documento:</p>
    <p><strong>${escapeHtml(doc)}</strong><br>${escapeHtml(file)}, nuova scadenza ${fmt(expiry)}</p>
    <p>Ti chiediamo di controllarlo e di confermarlo o rifiutarlo.</p>
    ${button(`${origin}/admin/documenti`, 'Verifica il documento')}`, 'it'));
}

/** Avviso al fornitore: il documento rinnovato è stato rifiutato */
export async function mailRenewalRejected(to: string[], supplierName: string, doc: string, note: string, lang: Lang, origin: string) {
  const n = escapeHtml(note).replace(/\n/g, '<br>');
  const link = button(`${origin}/login?next=${encodeURIComponent('/fornitore/documenti')}`, lang === 'en' ? 'Open the portal' : 'Apri il portale');
  if (lang === 'en') {
    await sendMail(to, 'Chromavis qualification: renewed document not accepted', layout(origin, `
      <p>Dear ${escapeHtml(supplierName)},</p>
      <p>the new version you uploaded for <strong>${escapeHtml(doc)}</strong> was not accepted:</p>
      <blockquote style="margin:16px 0;padding:12px 16px;border-left:3px solid #000;background:#f6f6f6">${n}</blockquote>
      <p>Please upload a correct version from the <strong>Documents</strong> page.</p>
      ${link}
      <p>Kind regards,<br>Chromavis Purchasing</p>`, 'en'));
    return;
  }
  await sendMail(to, 'Omologazione Chromavis: documento rinnovato non accettato', layout(origin, `
    <p>Gentile ${escapeHtml(supplierName)},</p>
    <p>la nuova versione caricata per <strong>${escapeHtml(doc)}</strong> non è stata accettata:</p>
    <blockquote style="margin:16px 0;padding:12px 16px;border-left:3px solid #000;background:#f6f6f6">${n}</blockquote>
    <p>Vi chiediamo di caricarne una versione corretta dalla pagina <strong>Documenti</strong>.</p>
    ${link}
    <p>Cordiali saluti,<br>Ufficio Acquisti Chromavis</p>`, 'it'));
}

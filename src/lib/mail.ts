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

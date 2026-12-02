import { env } from 'cloudflare:workers';

const num = (v: string | undefined, d: number) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : d;
};

export function cfg() {
  return {
    mailSender: env.MAIL_SENDER || 'noreply.analytics@chromavis.com',
    portalUrl: (env.PORTAL_URL || '').replace(/\/+$/, ''),
    tenantId: env.ENTRA_TENANT_ID || '',
    clientId: env.ENTRA_CLIENT_ID || '',
    clientSecret: env.ENTRA_CLIENT_SECRET || '',
    spSiteId: env.SP_SITE_ID || '',
    spDriveId: env.SP_DRIVE_ID || '',
    spBaseFolder: env.SP_BASE_FOLDER || 'Omologazione Fornitori',
    otpTtlMin: num(env.OTP_TTL_MIN, 10),
    otpMaxAttempts: num(env.OTP_MAX_ATTEMPTS, 5),
    sessionHours: num(env.SESSION_HOURS, 8),
    maxUploadMb: num(env.MAX_UPLOAD_MB, 20),
    devMailLog: env.DEV_MAIL_LOG === '1',
  };
}

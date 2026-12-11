/// <reference types="astro/client" />

interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  MAIL_SENDER: string;
  PORTAL_URL: string;
  ENTRA_TENANT_ID: string;
  ENTRA_CLIENT_ID: string;
  ENTRA_CLIENT_SECRET: string;
  SP_SITE_ID: string;
  SP_DRIVE_ID: string;
  SP_BASE_FOLDER: string;
  OTP_TTL_MIN: string;
  OTP_MAX_ATTEMPTS: string;
  SESSION_HOURS: string;
  MAX_UPLOAD_MB: string;
  DEV_MAIL_LOG: string;
  /** Secret: abilita /api/import/archivio per il caricamento dell'archivio della gestione precedente */
  IMPORT_TOKEN?: string;
}

declare module 'cloudflare:workers' {
  export const env: Env;
}

declare namespace App {
  interface Locals {
    auth?: import('./lib/auth').AuthContext;
    lang: 'it' | 'en';
  }
}

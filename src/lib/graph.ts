import { cfg } from './config';

const GRAPH = 'https://graph.microsoft.com/v1.0';
let cached: { token: string; exp: number } | null = null;

/** Token applicativo (client credentials) per Mail.Send e Sites.Selected */
async function appToken(): Promise<string> {
  if (cached && cached.exp > Date.now() + 60_000) return cached.token;
  const c = cfg();
  if (!c.tenantId || !c.clientId || !c.clientSecret) {
    throw new Error('Configurazione Entra ID mancante (ENTRA_TENANT_ID, ENTRA_CLIENT_ID, ENTRA_CLIENT_SECRET).');
  }
  const r = await fetch(`https://login.microsoftonline.com/${c.tenantId}/oauth2/v2.0/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: c.clientId, client_secret: c.clientSecret,
      scope: 'https://graph.microsoft.com/.default', grant_type: 'client_credentials',
    }),
  });
  if (!r.ok) throw new Error(`Token Graph non ottenuto (${r.status}): ${await r.text()}`);
  const j: any = await r.json();
  cached = { token: j.access_token, exp: Date.now() + j.expires_in * 1000 };
  return cached.token;
}

async function graph(path: string, init: RequestInit = {}): Promise<Response> {
  const token = await appToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (init.body && typeof init.body === 'string' && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  return fetch(path.startsWith('http') ? path : GRAPH + path, { ...init, headers });
}

async function ensureOk(r: Response, what: string) {
  if (!r.ok) throw new Error(`${what} non riuscito (${r.status}): ${(await r.text()).slice(0, 400)}`);
  return r;
}

// ------------------------------------------------------------------ Mail

export async function sendMail(to: string[], subject: string, html: string) {
  const c = cfg();
  if (c.devMailLog) {
    console.log(`[MAIL DEV] A: ${to.join(', ')} | Oggetto: ${subject}\n${html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')}`);
    return;
  }
  const r = await graph(`/users/${encodeURIComponent(c.mailSender)}/sendMail`, {
    method: 'POST',
    body: JSON.stringify({
      message: {
        subject,
        body: { contentType: 'HTML', content: html },
        toRecipients: to.map((address) => ({ emailAddress: { address } })),
      },
      saveToSentItems: false,
    }),
  });
  await ensureOk(r, 'Invio e-mail');
}

// ------------------------------------------------------------------ SharePoint

export const spConfigured = () => !!(cfg().spSiteId || cfg().spDriveId);

function driveBase() {
  const c = cfg();
  if (c.spDriveId) return `/drives/${c.spDriveId}`;
  if (c.spSiteId) return `/sites/${c.spSiteId}/drive`;
  throw new Error('SharePoint non configurato (SP_SITE_ID o SP_DRIVE_ID).');
}

const encPath = (p: string) => p.split('/').map(encodeURIComponent).join('/');

/** Nome cartella compatibile con SharePoint */
export function safeName(s: string, max = 120) {
  return s.replace(/["*:<>?/\\|#%~&{}]/g, ' ').replace(/\s+/g, ' ').replace(/^[\s.]+|[\s.]+$/g, '').slice(0, max) || 'senza-nome';
}

async function ensureBaseFolder(): Promise<string> {
  const base = cfg().spBaseFolder;
  const r = await graph(`${driveBase()}/root:/${encPath(base)}`);
  if (r.ok) return ((await r.json()) as any).id;
  if (r.status !== 404) await ensureOk(r, 'Lettura cartella base SharePoint');
  // crea la gerarchia della cartella base un livello alla volta
  let parent = 'root';
  for (const part of base.split('/').filter(Boolean)) {
    const look = await graph(`${driveBase()}/items/${parent}:/${encodeURIComponent(part)}`);
    if (look.ok) { parent = ((await look.json()) as any).id; continue; }
    const cr = await ensureOk(await graph(`${driveBase()}/items/${parent}/children`, {
      method: 'POST', body: JSON.stringify({ name: part, folder: {}, '@microsoft.graph.conflictBehavior': 'replace' }),
    }), 'Creazione cartella base SharePoint');
    parent = ((await cr.json()) as any).id;
  }
  return parent;
}

/** Crea la cartella del fornitore e ne restituisce id e link */
export async function createSupplierFolder(name: string): Promise<{ id: string; webUrl: string }> {
  const baseId = await ensureBaseFolder();
  const r = await ensureOk(await graph(`${driveBase()}/items/${baseId}/children`, {
    method: 'POST', body: JSON.stringify({ name: safeName(name), folder: {}, '@microsoft.graph.conflictBehavior': 'rename' }),
  }), 'Creazione cartella fornitore');
  const j: any = await r.json();
  return { id: j.id, webUrl: j.webUrl };
}

const CHUNK = 320 * 1024 * 16; // 5 MiB, multiplo di 320 KiB come richiesto da Graph

/** Carica un file in <cartella fornitore>/<sottocartella>/<nome>. I file oltre 4 MB usano una upload session. */
export async function uploadFile(folderId: string, subPath: string, fileName: string, data: ArrayBuffer, mime: string) {
  const target = `${driveBase()}/items/${folderId}:/${encPath(`${subPath}/${fileName}`)}`;
  let item: any;
  if (data.byteLength <= 4 * 1024 * 1024) {
    const r = await ensureOk(await graph(`${target}:/content?@microsoft.graph.conflictBehavior=rename`, {
      method: 'PUT', headers: { 'Content-Type': mime || 'application/octet-stream' }, body: data,
    }), 'Caricamento file');
    item = await r.json();
  } else {
    const s = await ensureOk(await graph(`${target}:/createUploadSession`, {
      method: 'POST', body: JSON.stringify({ item: { '@microsoft.graph.conflictBehavior': 'rename' } }),
    }), 'Apertura sessione di caricamento');
    const { uploadUrl } = (await s.json()) as any;
    const total = data.byteLength;
    for (let start = 0; start < total; start += CHUNK) {
      const end = Math.min(start + CHUNK, total);
      const r = await fetch(uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Range': `bytes ${start}-${end - 1}/${total}` },
        body: data.slice(start, end),
      });
      if (!r.ok && r.status !== 202) await ensureOk(r, 'Caricamento blocco file');
      if (end === total) item = await r.json();
    }
  }
  return { id: item.id as string, webUrl: item.webUrl as string };
}

export async function deleteItem(itemId: string) {
  const r = await graph(`${driveBase()}/items/${itemId}`, { method: 'DELETE' });
  if (!r.ok && r.status !== 404) await ensureOk(r, 'Eliminazione file');
}

export async function downloadItem(itemId: string): Promise<Response> {
  return ensureOk(await graph(`${driveBase()}/items/${itemId}/content`), 'Download file');
}

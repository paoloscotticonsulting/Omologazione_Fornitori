import type { APIRoute } from 'astro';
import { first } from '../../../lib/db';
import { downloadItem } from '../../../lib/graph';

/** Scarica un file dell'archivio della gestione precedente (fornitore proprietario o personale Chromavis) */
export const GET: APIRoute = async ({ params, locals }) => {
  const auth = locals.auth;
  const f = await first<any>('SELECT * FROM legacy_files WHERE id = ?', Number(params.id));
  if (!f || !auth || !f.sp_item_id) return new Response('Not found', { status: 404 });
  if (auth.kind === 'supplier' && f.supplier_id !== auth.supplierId) return new Response('Not found', { status: 404 });
  try {
    const r = await downloadItem(f.sp_item_id);
    return new Response(r.body, {
      headers: {
        'Content-Type': f.mime || 'application/octet-stream',
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(f.name)}`,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (e) {
    console.error('download archivio', e);
    return new Response('File non disponibile', { status: 502 });
  }
};

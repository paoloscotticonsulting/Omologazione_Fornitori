import type { APIRoute } from 'astro';
import { first } from '../../../lib/db';
import { downloadItem } from '../../../lib/graph';

export const GET: APIRoute = async ({ params, locals }) => {
  const auth = locals.auth;
  const f = await first<any>('SELECT * FROM files WHERE id = ? AND deleted = 0', Number(params.id));
  if (!f || !auth) return new Response('Not found', { status: 404 });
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
    console.error('download', e);
    return new Response('File non disponibile', { status: 502 });
  }
};

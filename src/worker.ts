import { handle } from '@astrojs/cloudflare/handler';
import { cfg } from './lib/config';
import { runRenewalReminders } from './lib/renewals';

/**
 * Entry del Worker: le richieste web vanno ad Astro; il cron giornaliero (wrangler.jsonc › triggers)
 * controlla i documenti in scadenza e manda gli avvisi di rinnovo.
 */
export default {
  fetch: handle,
  async scheduled(_controller, _env, ctx) {
    const origin = cfg().portalUrl;
    if (!origin) {
      console.error('rinnovi: PORTAL_URL non impostato in wrangler.jsonc, avvisi non inviati');
      return;
    }
    ctx.waitUntil(runRenewalReminders(origin).catch((e) => console.error('rinnovi', e)));
  },
} satisfies ExportedHandler<Env>;

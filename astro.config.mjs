// @ts-check
import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';

export default defineConfig({
  output: 'server',
  adapter: cloudflare({ imageService: 'passthrough' }),
  // Le sessioni sono gestite dal portale su D1: le sessioni Astro (KV) non servono
  session: false,
  security: { checkOrigin: true },
  // Content-Security-Policy senza 'unsafe-inline': CSS e script sempre come file esterni in /_astro, mai inline nella pagina
  build: { inlineStylesheets: 'never' },
  vite: { build: { assetsInlineLimit: 0 } },
});

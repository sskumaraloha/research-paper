// Manifest V3 definition (Step 2.2). Every permission is justified in
// docs/PERMISSIONS_JUSTIFICATION.md - add a row there before adding one here (F6, LEG-05).
import { readFileSync } from 'node:fs';
import { defineManifest } from '@crxjs/vite-plugin';

const devKey = readFileSync(
  new URL('./config/dev-extension-key.pub.b64', import.meta.url),
  'utf8',
).trim();

/** Build flags (environment variables at build time). */
const includeKey = process.env['OCL_OMIT_KEY'] !== '1'; // omit only for a Chrome Web Store upload (ADR-021: not planned)
const kiteContentScript = process.env['OCL_KITE_CONTENT_SCRIPT'] === '1'; // off by default: ADR-008

/** Strict CSP for extension pages. Dev adds the local Vite server for HMR (never in production). */
function extensionPagesCsp(dev: boolean): string {
  const devScript = dev ? ' http://localhost:5173' : '';
  const devConnect = dev ? ' ws://localhost:5173 http://localhost:5173' : '';
  const devStyle = dev ? " 'unsafe-inline'" : ''; // Vite injects <style> tags in dev only
  return [
    "default-src 'self'",
    `script-src 'self'${devScript}`,
    "object-src 'none'",
    "worker-src 'self'",
    `style-src 'self'${devStyle}`,
    "img-src 'self' data:",
    "font-src 'self'",
    `connect-src 'self' https://api.kite.trade wss://ws.kite.trade${devConnect}`,
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join('; ');
}

export default defineManifest((env) => {
  const dev = env.mode === 'development';
  return {
    manifest_version: 3,
    name: dev ? 'Option Chain Learning Tool (dev)' : 'Option Chain Learning Tool',
    version: '0.0.1',
    description: 'Option-chain analysis with your own Kite Connect data. Never places orders.',
    minimum_chrome_version: '116',
    ...(includeKey ? { key: devKey } : {}),
    background: { service_worker: 'src/background/service-worker.ts', type: 'module' },
    side_panel: { default_path: 'src/sidepanel/index.html' },
    action: { default_title: 'Option Chain Learning Tool', default_popup: 'src/popup/index.html' },
    options_page: 'src/options/index.html',
    permissions: ['sidePanel', 'offscreen', 'storage', 'identity', 'alarms'],
    host_permissions: [
      'https://api.kite.trade/*',
      ...(kiteContentScript ? ['https://kite.zerodha.com/*'] : []),
    ],
    ...(kiteContentScript
      ? {
          content_scripts: [
            {
              matches: ['https://kite.zerodha.com/*'],
              js: ['src/content/kite.ts'],
              run_at: 'document_idle' as const,
            },
          ],
        }
      : {}),
    content_security_policy: { extension_pages: extensionPagesCsp(dev) },
  };
});

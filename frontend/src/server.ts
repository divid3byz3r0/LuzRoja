import { APP_BASE_HREF } from '@angular/common';
import { CommonEngine, isMainModule } from '@angular/ssr/node';
import express from 'express';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import bootstrap from './main.server';

const serverDistFolder = dirname(fileURLToPath(import.meta.url));
const folderName = basename(serverDistFolder);
const isLocalized = folderName === 'en' || folderName === 'es';
const browserDistFolder = isLocalized
  ? resolve(serverDistFolder, '../../browser', folderName)
  : resolve(serverDistFolder, '../browser');
const indexHtml = join(serverDistFolder, 'index.server.html');
const baseHref = isLocalized ? `/${folderName}/` : '/';

const app = express();
const allowedHosts = (process.env['ALLOWED_HOSTS'] || 'localhost,127.0.0.1').split(',').map((h) => h.trim()).filter(Boolean);
const commonEngine = new CommonEngine({ allowedHosts });

/**
 * Serve static files from /browser.
 */
app.get(
  '**',
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: 'index.html',
  }),
);

function injectAlternateLinks(html: string, protocol: string, host: string, originalUrl: string): string {
  const parsed = new URL(`${protocol}://${host}${originalUrl}`);
  const pathWithoutLocale = parsed.pathname.replace(/^\/(en|es)(?=\/|$)/, '') || '/';
  const suffix = parsed.search || '';
  const localizedPath = pathWithoutLocale === '/' ? '/' : pathWithoutLocale;
  const base = `${parsed.protocol}//${parsed.host}`;
  const enUrl = `${base}/en${localizedPath}${suffix}`;
  const esUrl = `${base}/es${localizedPath}${suffix}`;
  const currentLocale = parsed.pathname.startsWith('/es') ? 'es' : 'en';
  const canonicalUrl = currentLocale === 'es' ? esUrl : enUrl;
  const links = [
    `<link rel="canonical" href="${canonicalUrl}">`,
    `<link rel="alternate" hreflang="en" href="${enUrl}">`,
    `<link rel="alternate" hreflang="es" href="${esUrl}">`,
    `<link rel="alternate" hreflang="x-default" href="${enUrl}">`,
  ].join('\n');
  return html.replace('</head>', `${links}\n</head>`);
}

/**
 * Handle all other requests by rendering the Angular application.
 */
app.get('**', (req, res, next) => {
  const { originalUrl, headers } = req;
  const protoHeader = headers['x-forwarded-proto'];
  const protocol = (Array.isArray(protoHeader) ? protoHeader[0] : protoHeader)?.split(',')[0]?.trim() || req.protocol;
  const host = (Array.isArray(headers['x-forwarded-host']) ? headers['x-forwarded-host'][0] : headers['x-forwarded-host'])?.split(',')[0]?.trim() || headers.host || 'localhost';

  commonEngine
    .render({
      bootstrap,
      documentFilePath: indexHtml,
      url: `${protocol}://${host}${originalUrl}`,
      publicPath: browserDistFolder,
      providers: [{ provide: APP_BASE_HREF, useValue: baseHref }],
    })
    .then((html) => res.send(injectAlternateLinks(html, protocol, host, originalUrl)))
    .catch((err) => next(err));
});

/**
 * Start the server if this module is the main entry point.
 */
if (isMainModule(import.meta.url)) {
  const port = process.env['PORT'] || 4000;
  app.listen(port, () => {
    console.log(`Node Express server listening on http://localhost:${port}`);
  });
}

export default app;

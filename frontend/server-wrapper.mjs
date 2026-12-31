// Multi-locale SSR entry for production (built localized apps under dist/frontend/server/{en,es}).
// Mounts each locale Angular Express app under its locale prefix, remembers locale and
// last-browsed category via cookies, and redirects unprefixed paths.
import express from 'express';
import http from 'node:http';
import https from 'node:https';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const serverRoot = join(here, 'dist/frontend/server');
const locales = ['en', 'es'];
const categoryPaths = { female: 'women', male: 'men', trans: 'trans' };

const apps = new Map();
for (const locale of locales) {
  const entry = join(serverRoot, locale, 'server.mjs');
  if (!existsSync(entry)) {
    console.warn(`[ssr] missing locale build: ${entry}`);
    continue;
  }
  const mod = await import(entry);
  apps.set(locale, mod.default);
}

const app = express();
const internalApiUrl = (process.env.INTERNAL_API_URL || 'http://localhost:8000').replace(/\/$/, '');

// Local/preview convenience: proxy /api to the backend when running the SSR wrapper
// directly (in production Caddy routes /api/* to the backend before it reaches here).
app.use('/api', (req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'POST' && req.method !== 'PATCH' && req.method !== 'PUT' && req.method !== 'DELETE') {
    return next();
  }
  let targetUrl;
  try {
    targetUrl = new URL(req.originalUrl, internalApiUrl);
  } catch {
    return res.status(502).json({ error: 'Invalid INTERNAL_API_URL' });
  }
  const client = targetUrl.protocol === 'https:' ? https : http;
  const proxyReq = client.request(
    targetUrl,
    {
      method: req.method,
      headers: { ...req.headers, host: targetUrl.host },
    },
    (proxyRes) => {
      res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
      proxyRes.pipe(res);
    }
  );
  proxyReq.on('error', () => {
    if (!res.headersSent) res.status(502).json({ error: 'Backend unavailable' });
    else res.end();
  });
  req.pipe(proxyReq);
});

const siteUrl = (process.env.PUBLIC_SITE_URL || 'https://luzroja.vip').replace(/\/$/, '');

function xmlEscape(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function urlEntry(pathname, lastmod) {
  const en = `${siteUrl}/en${pathname}`;
  const es = `${siteUrl}/es${pathname}`;
  const alternate = (hrefLocale, href) => `<xhtml:link rel="alternate" hreflang="${hrefLocale}" href="${xmlEscape(href)}"/>`;
  const lastmodXml = lastmod ? `<lastmod>${xmlEscape(lastmod)}</lastmod>` : '';
  return locales
    .map((locale) => {
      const loc = `${siteUrl}/${locale}${pathname}`;
      return (
        `<url><loc>${xmlEscape(loc)}</loc>${lastmodXml}` +
        `${alternate('en', en)}${alternate('es', es)}${alternate('x-default', en)}</url>`
      );
    })
    .join('\n');
}

async function fetchJson(path) {
  const res = await fetch(`${internalApiUrl}${path}`, { signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function fetchPublishedAds() {
  const items = [];
  for (let page = 1; page <= 50; page++) {
    const data = await fetchJson(`/api/ads/?status=published&page=${page}&pageSize=100`);
    const batch = Array.isArray(data.items) ? data.items : [];
    items.push(...batch);
    if (batch.length === 0 || items.length >= (data.total || 0)) break;
  }
  return items;
}

let sitemapCache = { xml: null, expiresAt: 0 };

const CATEGORY_PATHS = { female: 'women', male: 'men', trans: 'trans' };

async function buildSitemap() {
  const now = Date.now();
  if (sitemapCache.xml && sitemapCache.expiresAt > now) return sitemapCache.xml;

  let ads = [];
  try {
    ads = await fetchPublishedAds();
  } catch {
    ads = [];
  }

  // Only list category/location landing pages that have at least one published ad.
  // Empty city pages are noindexed by the listings page to avoid thin content.
  const activeLandingPaths = new Set();
  for (const ad of ads) {
    const category = CATEGORY_PATHS[ad.category] || CATEGORY_PATHS.female;
    activeLandingPaths.add(`/${category}/`);
    const country = String(ad.country_code || '').toLowerCase();
    if (!country) continue;
    activeLandingPaths.add(`/${category}/${country}/`);
    const city = String(ad.city_slug || '').toLowerCase();
    if (city) activeLandingPaths.add(`/${category}/${country}/${city}/`);
  }

  const baseEntries = Array.from(activeLandingPaths)
    .sort()
    .map((pathname) => urlEntry(pathname));
  for (const legal of ['legal/terms', 'legal/privacy', 'legal/dmca', 'faq', 'how-it-works', 'why-premium']) {
    baseEntries.push(urlEntry(`/${legal}`));
  }
  const adEntries = ads.map((ad) => urlEntry(`/ads/${ad.id}`, ad.updated_at || ad.created_at));
  const xml =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n` +
    [...baseEntries, ...adEntries].join('\n') +
    `\n</urlset>\n`;
  sitemapCache = { xml, expiresAt: now + 10 * 60 * 1000 };
  return xml;
}

app.get('/robots.txt', (req, res) => {
  res
    .type('text/plain')
    .set('Cache-Control', 'public, max-age=3600')
    .send(
      [
        'User-agent: *',
        'Allow: /',
        'Disallow: /api/',
        'Disallow: /en/dashboard',
        'Disallow: /es/dashboard',
        'Disallow: /en/admin',
        'Disallow: /es/admin',
        'Disallow: /dashboard',
        'Disallow: /admin',
        `Sitemap: ${siteUrl}/sitemap.xml`,
        '',
      ].join('\n')
    );
});

app.get('/sitemap.xml', async (req, res) => {
  try {
    const xml = await buildSitemap();
    res.type('application/xml').set('Cache-Control', 'public, max-age=600').send(xml);
  } catch (err) {
    console.error('sitemap generation failed', err);
    res.status(500).type('text/plain').send('Sitemap unavailable');
  }
});

function parseCookie(header) {
  const out = {};
  for (const part of (header || '').split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return out;
}

function preferredLocale(req, cookies = parseCookie(req.headers.cookie)) {
  if (locales.includes(cookies.locale)) return cookies.locale;
  const accept = req.acceptsLanguages(locales);
  return locales.includes(accept) ? accept : 'en';
}

function preferredCategoryPath(cookies) {
  const category = cookies.preferred_category;
  return categoryPaths[category] || categoryPaths.female;
}

// Root and locale-root redirects: / -> /<locale>/<remembered-or-female category>/
app.get(['/', '/en', '/en/', '/es', '/es/'], (req, res) => {
  const pathLocale = req.path.split('/').filter(Boolean)[0];
  const locale = locales.includes(pathLocale) ? pathLocale : preferredLocale(req);
  res.vary('Accept-Language');
  res.redirect(302, `/${locale}/${preferredCategoryPath(parseCookie(req.headers.cookie))}/`);
});

for (const [locale, localeApp] of apps.entries()) {
  app.use(`/${locale}`, localeApp);
}

// Redirect unprefixed app routes (e.g. /dashboard) to the preferred locale.
app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  if (locales.some((l) => req.path === `/${l}` || req.path.startsWith(`/${l}/`))) return next();
  const locale = preferredLocale(req);
  res.vary('Accept-Language');
  res.redirect(302, `/${locale}${req.path}`);
});

const port = process.env.PORT || 4000;
app.listen(port, () => {
  console.log(`LuzRoja SSR server listening on http://localhost:${port}`);
});

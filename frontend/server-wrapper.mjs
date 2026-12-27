// Multi-locale SSR entry for production (built localized apps under dist/frontend/server/{en,es}).
// Mounts each locale Angular Express app under its locale prefix, remembers locale and
// last-browsed category via cookies, and redirects unprefixed paths.
import express from 'express';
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

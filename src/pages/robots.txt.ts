// robots.txt. The github.io preview (default, PUBLIC_NOINDEX unset or not "0") is closed to crawlers so it never
// competes with zbs.kz; the production build (PUBLIC_NOINDEX=0) is open and points to the sitemap.
// Note: crawlers read robots.txt only at a host's root. On github.io the project site's /zbs-site/robots.txt is not
// consulted; there the per-page <meta name="robots" content="noindex"> (Base.astro) does the work.
import type { APIRoute } from 'astro';
import { canonical } from '../lib/url';

export const GET: APIRoute = () => {
  const open = import.meta.env.PUBLIC_NOINDEX === '0';
  const body = open
    ? `User-agent: *\nAllow: /\n\nSitemap: ${canonical('/sitemap.xml')}\n`
    : `User-agent: *\nDisallow: /\n`;
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};

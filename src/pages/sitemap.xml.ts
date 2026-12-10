// sitemap.xml: every indexable page on the production origin (https://zbs.kz). The 404 page is not listed.
import type { APIRoute } from 'astro';
import { canonical } from '../lib/url';
import { solutions, solutionPath } from '../data/solutions';

const paths = ['/', ...solutions.map((s) => solutionPath(s.slug)), '/about/', '/partners/', '/contacts/', '/privacy/'];

export const GET: APIRoute = () => {
  const urls = paths.map((p) => `  <url><loc>${canonical(p)}</loc></url>`).join('\n');
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};

// Every internal URL goes through u(): the site is served from a sub-path on GitHub Pages (/zbs-site/) and from the
// root on zbs.kz later. u("/about/") -> "/zbs-site/about/".
const BASE = import.meta.env.BASE_URL.replace(/\/+$/, '');
export const u = (path: string): string => BASE + path;
// The production origin for canonical URLs, Open Graph and the sitemap (the github.io copy is a noindex preview).
export const SITE = 'https://zbs.kz';
export const canonical = (path: string): string => SITE + path;

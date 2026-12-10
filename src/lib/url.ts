// Every internal URL goes through u(): the site is served from a sub-path on GitHub Pages (/zbs-site/) and from the
// root on zbs.kz later. u("/about/") -> "/zbs-site/about/".
const BASE = import.meta.env.BASE_URL.replace(/\/+$/, '');
export const u = (path: string): string => BASE + path;
// The production origin for canonical URLs, Open Graph and the sitemap (the github.io copy is a noindex preview).
export const SITE = 'https://zbs.kz';
export const canonical = (path: string): string => SITE + path;
// Where this build is actually served, for absolute URLs that must resolve today (og:image for link previews):
// a build with a base path is the GitHub Pages preview; a root build is zbs.kz. PUBLIC_ORIGIN overrides.
const PAGES_ORIGIN = 'https://alexandermahovikov-collab.github.io';
export const ORIGIN: string = import.meta.env.PUBLIC_ORIGIN || (BASE ? PAGES_ORIGIN : SITE);
export const absolute = (path: string): string => ORIGIN + u(path);

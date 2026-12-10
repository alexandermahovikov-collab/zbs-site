import { defineConfig } from 'astro/config';

// BASE: '/zbs-site' on GitHub Pages (project site), '/' on zbs.kz later
export default defineConfig({
  site: 'https://zbs.kz',
  base: process.env.BASE || '/zbs-site',
  trailingSlash: 'always',
  build: { format: 'directory', inlineStylesheets: 'never' },
  compressHTML: true,
});

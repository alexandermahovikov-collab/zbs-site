#!/usr/bin/env node
'use strict';
/** Minimal static file server for dist/, used for Lighthouse runs
 * (Lighthouse needs http://, not file://). No dependencies (beyond
 * Node's built-in zlib). */
const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// SAFARI-FIX: `DIST_DIR` mirrors the switch selfcheck.js / nojs_check.js /
// file_protocol_test.js already accept, so the offline artifact can be
// exercised over real http:// too — previously dist-offline/ could only ever
// be tested via file://, which left one cell of the (engine x protocol x
// artifact) matrix permanently unobservable. Defaults to dist/, so every
// existing invocation behaves exactly as before.
const ROOT = path.resolve(__dirname, '..', process.env.DIST_DIR || 'dist');
const PORT = process.env.PORT || 8123;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml',
  '.txt': 'text/plain',
  '.webmanifest': 'application/manifest+json'
};

// B4 (review round 1/2): GitHub Pages (this site's actual deploy
// target — see BUILD_SPEC §8) serves every text response gzip/brotli
// compressed by default (it's fronted by Fastly, which compresses
// automatically); our dev server previously sent everything
// uncompressed. That mismatch matters a lot for Lighthouse's
// "simulate" throttling mode, which derives its simulated timings
// from the *actual observed transfer size* of each response — testing
// against an uncompressed server measures a slower, less accurate
// approximation of production than testing against a compressed one
// does. Compressing here isn't tuning the test to game a number, it's
// making the local measurement match what the real deployment target
// actually serves. Text types only (compressing already-compressed
// binary formats like woff2/webp/gif/png/ico wastes CPU for ~0 gain).
const COMPRESSIBLE = new Set(['.html', '.css', '.js', '.json', '.svg', '.xml', '.txt', '.webmanifest']);

const server = http.createServer((req, res) => {
  let urlPath = decodeURIComponent(req.url.split('?')[0]);
  if (urlPath.endsWith('/')) urlPath += 'index.html';
  let filePath = path.join(ROOT, urlPath);
  if (!filePath.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }

  const send = (status, data, ext) => {
    const headers = { 'Content-Type': MIME[ext] || 'application/octet-stream' };
    // A short, real-world-plausible cache lifetime for the dev server
    // — GitHub Pages sets its own Cache-Control (out of our control
    // for the meta-only static deploy), but sending *something*
    // sensible here keeps repeat-view timing in the same ballpark as
    // production instead of the Node default (no caching at all).
    headers['Cache-Control'] = 'public, max-age=600';
    const acceptEncoding = String(req.headers['accept-encoding'] || '');
    if (COMPRESSIBLE.has(ext) && data.length > 256 && /\bgzip\b/.test(acceptEncoding)) {
      headers['Content-Encoding'] = 'gzip';
      headers['Vary'] = 'Accept-Encoding';
      zlib.gzip(data, { level: 9 }, (err, compressed) => {
        if (err) { res.writeHead(status, { 'Content-Type': headers['Content-Type'] }); res.end(data); return; }
        res.writeHead(status, headers);
        res.end(compressed);
      });
    } else {
      res.writeHead(status, headers);
      res.end(data);
    }
  };

  fs.readFile(filePath, (err, data) => {
    if (err) {
      // SPA-less 404 fallback to the site's own 404.html
      fs.readFile(path.join(ROOT, '404.html'), (err2, data2) => {
        if (err2) { res.writeHead(404); res.end('Not found'); return; }
        send(404, data2, '.html');
      });
      return;
    }
    send(200, data, path.extname(filePath));
  });
});

server.listen(PORT, () => {
  console.log(`Serving dist/ at http://localhost:${PORT}/`);
});

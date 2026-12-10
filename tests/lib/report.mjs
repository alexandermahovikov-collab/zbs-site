// HTML report of a comparison run (tests/compare/run.mjs, tests/compare/pack.mjs).
import fs from 'node:fs';
import path from 'node:path';

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export function report(results, outDir, { shotPath = b => `shots/${b}_sbs.png`, limit = Infinity } = {}) {
  const all = results.flatMap(r => r.shots).sort((a, b) => Math.max(b.dom, b.full / 2) - Math.max(a.dom, a.full / 2));
  const rows = all.slice(0, limit);
  const sum = results.map(r => `<tr><td>${r.page}</td><td>${r.w}×${r.h}</td><td${r.heightSite !== r.heightRef ? ' class=bad' : ''}>${r.heightSite} / ${r.heightRef}</td>` +
    `<td>${r.shots.length}</td><td>${Math.max(...r.shots.map(s => s.dom)).toFixed(2)}</td><td>${Math.max(...r.shots.map(s => s.full)).toFixed(2)}</td>` +
    `<td>${(r.shots.reduce((a, s) => a + s.dom, 0) / r.shots.length).toFixed(2)}</td>` +
    `<td class=${r.errorsSite.length ? 'bad' : ''}>${r.errorsSite.length ? esc(r.errorsSite.slice(0, 3).join(' | ')) : '0'}</td></tr>`).join('\n');
  const cards = rows.map(s => `<figure id="${s.base}"><figcaption><b>${s.page}</b> ${s.w}×${s.h} · y=${s.y} (${esc(s.label)})${s.hot ? ' · hot spot' : ''}` +
    ` · <b>dom ${s.dom}%</b> · full ${s.full}%${s.siteY !== s.refY ? ` · <span class=bad>scrollY site ${s.siteY} / ref ${s.refY}</span>` : ''}` +
    `${s.band ? ` · rows ${s.band[0]}–${s.band[1]}` : ''}</figcaption><a href="${shotPath(s.base)}"><img loading="lazy" src="${shotPath(s.base)}"></a></figure>`).join('\n');
  const html = `<!doctype html><meta charset=utf-8><title>TZ-01 visual comparison</title>
<style>body{font:14px system-ui,sans-serif;margin:24px;background:#f4f4f4}table{border-collapse:collapse;background:#fff}td,th{border:1px solid #ccc;padding:4px 8px;text-align:right}
td:first-child{text-align:left}.bad{color:#c00}figure{margin:0 0 28px;background:#fff;padding:8px}img{max-width:100%;display:block}</style>
<h1>Site vs prototype reference — side by side</h1>
<p>Generated ${new Date().toISOString()}. Score = % of pixels whose colour differs by more than 40 in any channel.
<b>full</b>: the page as seen. <b>dom</b>: the same frame captured again with every &lt;canvas&gt; hidden — text, layout and images only
(the effects run on a frozen, pumped clock with a seeded Math.random on both sides, so they are deterministic as long as both sides
call them identically; a difference only in full points at an effect). Pairs are sorted by max(dom, full/2), worst first${limit < Infinity ? ` (worst ${limit} of ${all.length} shown)` : ''}.</p>
<table><tr><th>page</th><th>viewport</th><th>doc height site / ref</th><th>shots</th><th>worst dom %</th><th>worst full %</th><th>mean dom %</th><th>site errors</th></tr>
${sum}</table><h2>Pairs</h2>${cards}`;
  fs.writeFileSync(path.join(outDir, 'index.html'), html);
}


const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport:{width:1280,height:800} });
  const reqs=[]; const external=[];
  p.on('request', r=>{ reqs.push(r.url()); if(!r.url().startsWith('http://localhost:8123')) external.push(r.url()); });
  await p.goto('http://localhost:8123/about/',{waitUntil:'load'});
  await p.waitForTimeout(400);
  const before=reqs.length;
  const target = p.locator('a[href*="certificates"]').filter({ has: undefined }).first();
  // choose the first VISIBLE internal link
  const handle = await p.evaluateHandle(()=>{
    const as=[...document.querySelectorAll('a[href]')];
    return as.find(a=>{const r=a.getBoundingClientRect();const cs=getComputedStyle(a);
      return r.width>0&&r.height>0&&r.top>=0&&r.top<700&&cs.visibility!=='hidden'&&!/^(#|mailto|tel|http)/.test(a.getAttribute('href'));});
  });
  const el = handle.asElement();
  const info = el ? await el.evaluate(a=>({href:a.getAttribute('href'), text:a.textContent.trim().slice(0,30)})) : null;
  if (el) { await el.hover(); await p.waitForTimeout(1000); }
  const prefetched = await p.evaluate(()=>[...document.querySelectorAll('link[rel=prefetch]')].map(l=>l.getAttribute('href')));
  console.log(JSON.stringify({
    hoveredLink: info,
    prefetchLinksInjected: prefetched,
    newRequestsOnHover: reqs.slice(before).map(u=>u.replace('http://localhost:8123','')),
    externalRequests: external
  },null,1));
  await b.close();
})();

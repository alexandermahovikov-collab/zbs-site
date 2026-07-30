const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.goto('file://' + process.argv[2]);
  for (let y=0;y<12000;y+=600){ await p.evaluate(v=>window.scrollTo(0,v), y); await p.waitForTimeout(60); }
  await p.waitForTimeout(400);
  const r = await p.evaluate(() => [...document.querySelectorAll('img')].map(i=>{
    const rc=i.getBoundingClientRect();
    return {src:i.getAttribute('src'), cls:i.className+'|'+(i.parentElement?i.parentElement.className:''), nat:i.naturalWidth+'x'+i.naturalHeight, rect:Math.round(rc.width)+'x'+Math.round(rc.height), fit:getComputedStyle(i).objectFit};
  }));
  console.log(JSON.stringify(r.slice(0,14),null,1));
  await b.close();
})();

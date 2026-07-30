const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await p.goto('https://zbs.kz/about', { waitUntil: 'networkidle', timeout: 90000 });
  for (let y=0;y<9000;y+=400){ await p.evaluate(v=>window.scrollTo(0,v), y); await p.waitForTimeout(120); }
  await p.evaluate(()=>window.scrollTo(0,0)); await p.waitForTimeout(1500);
  await p.screenshot({ path:'docs/review_evidence/round6/crops/ORIG_about_timeline_full.png', fullPage:true, clip:{x:0,y:780,width:1440,height:700} });
  // report the timeline scroller's rest state + which text is clipped
  const info = await p.evaluate(() => {
    const out=[];
    document.querySelectorAll('*').forEach(el=>{
      if (el.scrollWidth > el.clientWidth+30 && el.clientWidth>400){
        const r=el.getBoundingClientRect();
        out.push({cls:(typeof el.className==='string'?el.className:'').slice(0,70), sw:el.scrollWidth, cw:el.clientWidth, sl:el.scrollLeft, top:Math.round(r.top+window.scrollY), h:Math.round(r.height)});
      }});
    return out;
  });
  console.log(JSON.stringify(info,null,1));
  await b.close();
})();

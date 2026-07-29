const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ channel:'chrome', headless:true });
  const c = await b.newContext({ viewport:{width:1440,height:1000}, deviceScaleFactor:2 });
  const p = await c.newPage();
  await p.goto('http://localhost:8123/about/', { waitUntil:'load' });
  await p.evaluate(async()=>{for(let y=0;y<8000;y+=400){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,120));}window.scrollTo(0,0);});
  await p.waitForTimeout(1200);
  const el = await p.$('.timeline-dark, [class*=timeline]');
  const info = await p.evaluate(()=>{
    const t=document.querySelector('.timeline-dark')||document.querySelector('[class*=timeline]');
    const dots=Array.from(document.querySelectorAll('.timeline-dot img')).map(i=>({src:i.getAttribute('src').split('/').pop(), w:Math.round(i.getBoundingClientRect().width)}));
    const r=t?t.getBoundingClientRect():null;
    return { dots, sw:t?t.scrollWidth:0, cw:t?t.clientWidth:0, y: r?Math.round(r.top+window.scrollY):0, h:r?Math.round(r.height):0 };
  });
  console.log(JSON.stringify(info,null,1));
  // scroll the strip fully right too
  await p.evaluate(()=>{const t=document.querySelector('.timeline-dark'); if(t) t.scrollLeft=0;});
  await p.evaluate(y=>window.scrollTo(0,y-100), info.y);
  await p.waitForTimeout(700);
  await p.screenshot({ path:'docs/review_evidence/round5/crops/OURS_about_timeline_left.png', clip:{x:0,y:0,width:1440,height:520} });
  await p.evaluate(()=>{const t=document.querySelector('.timeline-dark'); if(t) t.scrollLeft=t.scrollWidth;});
  await p.waitForTimeout(700);
  await p.screenshot({ path:'docs/review_evidence/round5/crops/OURS_about_timeline_right.png', clip:{x:0,y:0,width:1440,height:520} });
  await b.close();
})();

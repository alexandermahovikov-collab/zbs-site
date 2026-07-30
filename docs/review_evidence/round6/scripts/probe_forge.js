const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.goto('file://' + process.argv[2]);
  for (let y=0;y<12000;y+=600){ await p.evaluate(v=>window.scrollTo(0,v), y); await p.waitForTimeout(60); }
  await p.waitForTimeout(400);
  const r = await p.evaluate(() => {
    const img=document.querySelector('.timeline-dot img');
    const rc=img?img.getBoundingClientRect():null;
    const ps=[...document.querySelectorAll('.container p')].slice(0,4).map(x=>({
      txt:x.textContent.trim().slice(0,30), color:getComputedStyle(x).color,
      w:Math.round(x.getBoundingClientRect().width)}));
    return {imgRect: rc?Math.round(rc.width)+'x'+Math.round(rc.height):null,
            imgMaxW: img?getComputedStyle(img).maxWidth:null,
            imgW: img?getComputedStyle(img).width:null, ps};
  });
  console.log(JSON.stringify(r,null,1));
  await b.close();
})();

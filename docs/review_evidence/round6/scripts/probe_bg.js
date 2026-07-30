const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.goto('file://' + process.argv[2]);
  for (let y=0;y<12000;y+=600){ await p.evaluate(v=>window.scrollTo(0,v), y); await p.waitForTimeout(60); }
  await p.waitForTimeout(300);
  const r = await p.evaluate(() => [...document.querySelectorAll('.container p')].slice(0,3).map(x=>{
    const chain=[]; let n=x;
    while(n && n!==document.documentElement){ chain.push(n.tagName.toLowerCase()+'.'+(typeof n.className==='string'?n.className:'').split(' ').filter(Boolean).join('.')+' bg='+getComputedStyle(n).backgroundColor); n=n.parentElement; }
    return {txt:x.textContent.trim().slice(0,28), fs:getComputedStyle(x).fontSize, fw:getComputedStyle(x).fontWeight, chain:chain.slice(0,6)};
  }));
  console.log(JSON.stringify(r,null,1));
  await b.close();
})();

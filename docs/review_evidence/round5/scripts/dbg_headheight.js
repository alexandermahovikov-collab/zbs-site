const { chromium } = require('playwright');
(async()=>{const br=await chromium.launch({channel:'chrome',headless:true});
const ctx=await br.newContext({viewport:{width:1440,height:900}});const p=await ctx.newPage();
for(const u of ['/certificates/','/clients/','/contacts/','/vacancies/','/policy/']){
 await p.goto('http://localhost:8123'+u,{waitUntil:'load'});
 console.log(u.padEnd(18), JSON.stringify(await p.evaluate(()=>{const h=document.querySelector('.section-page-head');const b=h.getBoundingClientRect();const h1=document.querySelector('h1').getBoundingClientRect();
  return {headH:Math.round(b.height),bg:getComputedStyle(h).backgroundColor,h1bottom:Math.round(h1.bottom),gapBelowH1:Math.round(b.bottom-h1.bottom),pad:getComputedStyle(h).padding};})));}
await br.close();})();

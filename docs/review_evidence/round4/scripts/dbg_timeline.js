const { chromium } = require('playwright');
(async()=>{const br=await chromium.launch({channel:'chrome',headless:true});
for(const [w,h] of [[1440,900],[768,1024],[390,844]]){
 const ctx=await br.newContext({viewport:{width:w,height:h}});const p=await ctx.newPage();
 await p.goto('http://localhost:8123/about/',{waitUntil:'load'});
 await p.evaluate(async()=>{let y=0;for(let i=0;i<60;i++){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,60));y+=500;if(y>document.documentElement.scrollHeight)break;}window.scrollTo(0,0);await new Promise(r=>setTimeout(r,400));});
 console.log(w, JSON.stringify(await p.evaluate(()=>{
  const cand=[...document.querySelectorAll('*')].filter(e=>/timeline/i.test(e.className)&&e.children.length>2)[0];
  const marker=document.querySelector('[class*=timeline] [class*=marker],[class*=timeline] [class*=dot],[class*=timeline-item] > *:first-child');
  const vc=document.querySelector('[class*=value-card],[class*=value] [class*=card]');
  return {track:cand?{cls:cand.className.slice(0,50),ox:getComputedStyle(cand).overflowX,items:cand.children.length,sw:cand.scrollWidth,cw:cand.clientWidth,scrollable:cand.scrollWidth>cand.clientWidth}:null,
   marker:marker?{cls:marker.className.slice(0,40),rad:getComputedStyle(marker).borderRadius,w:Math.round(marker.getBoundingClientRect().width),h:Math.round(marker.getBoundingClientRect().height),imgs:marker.querySelectorAll('img,svg').length}:null,
   valueCard:vc?{fs:getComputedStyle(vc.querySelector('p,span,div')||vc).fontSize,w:Math.round(vc.getBoundingClientRect().width),icons:vc.querySelectorAll('img,svg').length}:null,
   hint:(()=>{const e=document.querySelector('.timeline-scroll-hint');return e?getComputedStyle(e).display:null;})()};})));
 await ctx.close();}
await br.close();})();

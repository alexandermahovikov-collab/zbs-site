const { chromium } = require('playwright');
(async()=>{const br=await chromium.launch({channel:'chrome',headless:true});
for(const w of [1440,768,390]){
 const ctx=await br.newContext({viewport:{width:w,height:900}});const p=await ctx.newPage();
 await p.goto('http://localhost:8123/contacts/',{waitUntil:'load'});
 await p.evaluate(async()=>{let y=0;for(let i=0;i<40;i++){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,70));y+=500;if(y>document.documentElement.scrollHeight)break;}window.scrollTo(0,0);await new Promise(r=>setTimeout(r,300));});
 console.log(w, JSON.stringify(await p.evaluate(()=>{
  const f=document.querySelector('.cta-panel form,.cta-panel .cta-form,form');
  if(!f) return null;
  const kids=[...f.querySelectorAll('input,button')].map(e=>{const b=e.getBoundingClientRect();return {t:e.type||e.tagName,x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.width)};});
  const ys=[...new Set(kids.filter(k=>k.t!=='checkbox').map(k=>k.y))];
  const social=[...document.querySelectorAll('footer a[class*=social],footer .social a,footer [class*=social] a')].map(a=>({cls:a.className.slice(0,20),bg:getComputedStyle(a).backgroundColor,label:a.getAttribute('aria-label')||a.title}));
  return {fields:kids,rowsDistinctY:ys.length,layout:ys.length===1?'HORIZONTAL ROW':'STACKED('+ys.length+' rows)',social};})));
 await ctx.close();}
await br.close();})();

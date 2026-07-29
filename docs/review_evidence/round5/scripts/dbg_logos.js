const { chromium } = require('playwright');
(async()=>{const br=await chromium.launch({channel:'chrome',headless:true});const ctx=await br.newContext({viewport:{width:1440,height:900}});const p=await ctx.newPage();
await p.goto('http://localhost:8123/clients/',{waitUntil:'load'});
await p.evaluate(async()=>{let y=0;for(let i=0;i<100;i++){if(y>document.documentElement.scrollHeight)break;window.scrollTo(0,y);await new Promise(r=>setTimeout(r,80));y+=500;}window.scrollTo(0,0);await new Promise(r=>setTimeout(r,600));});
console.log(JSON.stringify(await p.evaluate(()=>{const t=document.querySelector('.client-logo-tile');const cs=getComputedStyle(t);const imgs=[...document.querySelectorAll('.client-logo-tile img')].slice(0,6).map(i=>({alt:i.alt,nat:i.naturalWidth+'x'+i.naturalHeight,rend:Math.round(i.getBoundingClientRect().width)+'x'+Math.round(i.getBoundingClientRect().height),fit:getComputedStyle(i).objectFit,maxW:getComputedStyle(i).maxWidth,w:getComputedStyle(i).width}));return {tile:{bg:cs.backgroundColor,rad:cs.borderRadius,w:Math.round(t.getBoundingClientRect().width),h:Math.round(t.getBoundingClientRect().height),pad:cs.padding},imgs};}),null,1));
await br.close();})();

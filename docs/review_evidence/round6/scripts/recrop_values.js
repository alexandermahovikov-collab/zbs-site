const { chromium } = require('playwright');
const OUT='/Users/alexandrmakhovikov/Claude Workspace/Coding Projects/zbs_site/docs/review_evidence/round6/crops';
(async()=>{
 const b=await chromium.launch();
 const ctx=await b.newContext({viewport:{width:1440,height:900},deviceScaleFactor:3});
 const p=await ctx.newPage();
 await p.goto('http://localhost:8123/about/',{waitUntil:'networkidle'});
 await p.evaluate(async()=>{for(let y=0;y<document.body.scrollHeight;y+=400){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,25));}window.scrollTo(0,0);await new Promise(r=>setTimeout(r,400));});
 const y=await p.evaluate(()=>{const g=document.querySelector('.values-grid-dark');window.scrollTo(0,g.getBoundingClientRect().top+scrollY-180);return 1;});
 await p.waitForTimeout(600);
 const box=await p.evaluate(()=>{const g=document.querySelector('.values-grid-dark');const r=g.getBoundingClientRect();return {x:Math.max(0,r.left-10),y:r.top-10,width:r.width+20,height:r.height+20};});
 await p.screenshot({path:OUT+'/OURS_about_values.png',clip:box});
 await b.close();console.log('ok');
})();

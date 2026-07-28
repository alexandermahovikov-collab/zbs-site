const { chromium } = require('playwright'); const sharp=require('sharp'); const fs=require('fs');
(async()=>{const br=await chromium.launch({channel:'chrome',headless:true});
 const ctx=await br.newContext({viewport:{width:1440,height:900}});const p=await ctx.newPage();
 await p.goto('http://localhost:8123/',{waitUntil:'load'});await p.waitForTimeout(1500);
 const a=await p.screenshot({clip:{x:0,y:60,width:1440,height:800}});
 await p.waitForTimeout(9000);
 const b=await p.screenshot({clip:{x:0,y:60,width:1440,height:800}});
 const ra=await sharp(a).raw().toBuffer(), rb=await sharp(b).raw().toBuffer();
 let diff=0; for(let i=0;i<ra.length;i+=3){ if(Math.abs(ra[i]-rb[i])+Math.abs(ra[i+1]-rb[i+1])+Math.abs(ra[i+2]-rb[i+2])>8) diff++; }
 console.log('hero texture rotation: differing px over 9s =', (diff/(ra.length/3)*100).toFixed(2)+'%');
 // corners must stay dark
 const corners = await Promise.all([[4,4],[1430,4],[4,790],[1430,790]].map(async([x,y])=>{
   const {data}=await sharp(b).extract({left:x-3,top:y-3,width:6,height:6}).raw().toBuffer({resolveWithObject:true});
   return [data[0],data[1],data[2]];}));
 console.log('hero corners after rotation:', JSON.stringify(corners));
 // yellow CTA hover
 const btn = await p.$('.btn-yellow, button.btn-yellow');
 const before = btn? await p.evaluate(e=>getComputedStyle(e).backgroundColor, btn):null;
 if(btn){ await btn.hover(); await p.waitForTimeout(400); }
 const after = btn? await p.evaluate(e=>getComputedStyle(e).backgroundColor, btn):null;
 console.log('yellow CTA bg  normal:',before,' hover:',after, before===after?'  <-- NO HOVER CHANGE':'');
 const hdr = await p.$('.header-cta');
 const hb = hdr? await p.evaluate(e=>getComputedStyle(e).backgroundColor, hdr):null;
 if(hdr){await hdr.hover(); await p.waitForTimeout(400);}
 const ha = hdr? await p.evaluate(e=>getComputedStyle(e).backgroundColor, hdr):null;
 console.log('header CTA bg  normal:',hb,' hover:',ha, hb===ha?'  <-- NO HOVER CHANGE':'');
 // reduced motion
 await ctx.close();
 const ctx2=await br.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'});const p2=await ctx2.newPage();
 await p2.goto('http://localhost:8123/',{waitUntil:'load'});await p2.waitForTimeout(800);
 console.log('reduced-motion hero anim:', await p2.evaluate(()=>{const e=document.querySelector('.hero-wave-layer');return e?getComputedStyle(e).animationName+' / '+getComputedStyle(e).animationDuration:'none';}));
 await br.close();})();

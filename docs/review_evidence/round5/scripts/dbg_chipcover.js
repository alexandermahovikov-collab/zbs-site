#!/usr/bin/env node
'use strict';
/* R5: does the decorative pattern overlap the vendor chips on the accent service card? */
const { chromium } = require('playwright');
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 for (const [w,h,n] of [[1440,900,'desktop'],[768,1024,'tablet'],[390,844,'mobile']]) {
  const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:2});
  const p=await c.newPage();
  await p.goto('http://localhost:8123/',{waitUntil:'load'});
  await p.evaluate(async()=>{for(let y=0;y<20000;y+=400){const H=document.documentElement.scrollHeight;if(y>H)break;window.scrollTo(0,y);await new Promise(r=>setTimeout(r,80));}window.scrollTo(0,0);});
  await p.waitForTimeout(900);
  const r=await p.evaluate(()=>{
   const card=document.querySelector('.service-card.card-accent,.service-card[class*=accent]')||document.querySelector('.service-card');
   if(!card) return null;
   const cr=card.getBoundingClientRect();
   const pat=card.querySelector('img,[class*=pattern]');
   const pr=pat?pat.getBoundingClientRect():null;
   const chips=[...card.querySelectorAll('.chip')].map(e=>{const q=e.getBoundingClientRect();
     return {t:e.innerText.trim().slice(0,14), l:Math.round(q.left-cr.left), top:Math.round(q.top-cr.top), r:Math.round(q.right-cr.left), bot:Math.round(q.bottom-cr.top),
             overlapsPattern: pr? !(q.right<pr.left||q.left>pr.right||q.bottom<pr.top||q.top>pr.bottom) : false,
             z:getComputedStyle(e).zIndex, color:getComputedStyle(e).color};});
   return {cardW:Math.round(cr.width),cardH:Math.round(cr.height),
     pattern: pr?{l:Math.round(pr.left-cr.left),top:Math.round(pr.top-cr.top),w:Math.round(pr.width),h:Math.round(pr.height),z:getComputedStyle(pat).zIndex}:null,
     chips, cardTop:Math.round(cr.top+window.scrollY), cardLeft:Math.round(cr.left)};
  });
  console.log(n, JSON.stringify(r));
  if(r){ await p.evaluate(y=>window.scrollTo(0,y-60), r.cardTop);
    await p.waitForTimeout(500);
    await p.screenshot({path:`docs/review_evidence/round5/crops/OURS_accentcard_${n}.png`, clip:{x:Math.max(0,r.cardLeft-10),y:40,width:Math.min(w,r.cardW+20),height:Math.min(h-40,r.cardH+30)}});
  }
  await c.close();
 }
 await b.close();
})();

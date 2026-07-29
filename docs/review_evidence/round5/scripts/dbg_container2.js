#!/usr/bin/env node
'use strict';
/* R5: precise content-column measurement — header pill + H1 left edge + widest grid. */
const { chromium } = require('playwright');
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 const go = async (url,live)=>{
   const c=await b.newContext({viewport:{width:1440,height:900}});
   const p=await c.newPage();
   await p.goto(url,{waitUntil:live?'domcontentloaded':'load',timeout:60000});
   await p.waitForTimeout(live?4500:600);
   await p.evaluate(async()=>{for(let y=0;y<7000;y+=500){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,110));}window.scrollTo(0,0);});
   await p.waitForTimeout(1500);
   const r=await p.evaluate(()=>{
     const out={};
     const h1=document.querySelector('h1');
     if(h1){const q=h1.getBoundingClientRect(); out.h1Left=Math.round(q.left);}
     // widest element that is a real layout container (has >=3 element children, width 900..1440)
     let best=null;
     document.querySelectorAll('div,section,ul,main').forEach(e=>{
       const q=e.getBoundingClientRect();
       if(q.width>=900&&q.width<=1440&&e.children.length>=3&&q.height>80){
         if(!best||q.width>best.w) best={w:Math.round(q.width),l:Math.round(q.left),r:Math.round(q.right)};
       }});
     out.widest=best;
     return out;
   });
   await c.close(); return r;
 };
 for (const [n,ou,or_] of [['certificates','http://localhost:8123/certificates/','https://zbs.kz/certificates'],
                            ['about','http://localhost:8123/about/','https://zbs.kz/about']]) {
   const o=await go(or_,true), u=await go(ou,false);
   console.log(n);
   console.log('   ORIG  h1Left',o.h1Left,' widest',JSON.stringify(o.widest));
   console.log('   OURS  h1Left',u.h1Left,' widest',JSON.stringify(u.widest));
 }
 await b.close();
})();

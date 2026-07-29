#!/usr/bin/env node
'use strict';
/* R5: measure the content column width — live original vs ours — at 1440. */
const { chromium } = require('playwright');
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 const measure = async (url, live) => {
   const c=await b.newContext({viewport:{width:1440,height:900}});
   const p=await c.newPage();
   await p.goto(url,{waitUntil: live?'domcontentloaded':'load',timeout:60000});
   await p.waitForTimeout(live?4000:600);
   await p.evaluate(async()=>{for(let y=0;y<6000;y+=500){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,110));}window.scrollTo(0,0);});
   await p.waitForTimeout(1200);
   const r=await p.evaluate(()=>{
     // find horizontal extent of real text blocks (headings/paragraphs) across the page
     let minL=1e9,maxR=-1e9,samples=[];
     document.querySelectorAll('h1,h2,h3,p,li').forEach(e=>{
       const t=(e.innerText||'').trim(); if(t.length<25) return;
       const q=e.getBoundingClientRect();
       if(q.width<120||q.width>1440) return;
       if(q.left<0||q.right>1440) return;
       minL=Math.min(minL,q.left); maxR=Math.max(maxR,q.right);
       samples.push(Math.round(q.left)+'-'+Math.round(q.right));
     });
     return {leftEdge:Math.round(minL), rightEdge:Math.round(maxR), span:Math.round(maxR-minL), n:samples.length};
   });
   await c.close(); return r;
 };
 for (const [name,ours,orig] of [
   ['home','http://localhost:8123/','https://zbs.kz/'],
   ['about','http://localhost:8123/about/','https://zbs.kz/about'],
   ['clients','http://localhost:8123/clients/','https://zbs.kz/clients'],
 ]) {
   const o=await measure(orig,true), u=await measure(ours,false);
   console.log(name.padEnd(10),'ORIG span',String(o.span).padStart(5),`(L${o.leftEdge} R${o.rightEdge})`,
               ' | OURS span',String(u.span).padStart(5),`(L${u.leftEdge} R${u.rightEdge})`,
               ' | ratio', (u.span/o.span).toFixed(2));
 }
 await b.close();
})();

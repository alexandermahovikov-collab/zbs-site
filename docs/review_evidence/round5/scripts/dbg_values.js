#!/usr/bin/env node
'use strict';
const { chromium } = require('playwright');
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 // OURS
 let c=await b.newContext({viewport:{width:1440,height:900}}); let p=await c.newPage();
 await p.goto('http://localhost:8123/about/',{waitUntil:'load'});
 await p.evaluate(async()=>{for(let y=0;y<8000;y+=400){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,110));}window.scrollTo(0,0);});
 await p.waitForTimeout(700);
 const ours=await p.evaluate(()=>{
   const cards=Array.from(document.querySelectorAll('.value-card-dark'));
   return cards.map(e=>{const r=e.getBoundingClientRect();const cs=getComputedStyle(e);
     return {w:Math.round(r.width),h:Math.round(r.height),fs:cs.fontSize,txt:(e.innerText||'').replace(/\s+/g,' ').slice(0,40)};});
 });
 console.log('OURS value cards:', JSON.stringify(ours,null,1));
 await c.close();
 // ORIGINAL
 c=await b.newContext({viewport:{width:1440,height:900}}); p=await c.newPage();
 await p.goto('https://zbs.kz/about',{waitUntil:'domcontentloaded',timeout:60000});
 await p.waitForTimeout(4000);
 await p.evaluate(async()=>{for(let y=0;y<12000;y+=400){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,120));}window.scrollTo(0,0);});
 await p.waitForTimeout(2500);
 const orig=await p.evaluate(()=>{
   // the six value texts on the live /about
   const KEYS=['Прозрачность','Надежность','Качество','Профессионализм','Команда','Ответственность','опыт','подход'];
   const out=[];
   document.querySelectorAll('div,li,article').forEach(e=>{
     const t=(e.innerText||'').trim();
     if(t.length>8&&t.length<160&&KEYS.some(k=>t.toLowerCase().includes(k.toLowerCase()))){
       const r=e.getBoundingClientRect();
       if(r.width>120&&r.width<420&&r.height>90&&r.height<400) out.push({w:Math.round(r.width),h:Math.round(r.height),fs:getComputedStyle(e).fontSize,txt:t.replace(/\s+/g,' ').slice(0,40)});
     }});
   return out.slice(0,12);
 });
 console.log('ORIG value-ish cards:', JSON.stringify(orig,null,1));
 await b.close();
})();

#!/usr/bin/env node
'use strict';
const { chromium } = require('playwright');
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 for (const bp of [[1440,900,'desktop'],[768,1024,'tablet'],[390,844,'mobile']]) {
  const c=await b.newContext({viewport:{width:bp[0],height:bp[1]}});
  const p=await c.newPage();
  await p.goto('http://localhost:8123/about/',{waitUntil:'load'});
  await p.evaluate(async()=>{
    const step=Math.round(innerHeight*0.5); let y=0;
    for(let i=0;i<300;i++){const H=document.documentElement.scrollHeight; if(y>H) break; window.scrollTo(0,y); await new Promise(r=>setTimeout(r,220)); y+=step;}
    window.scrollTo(0,document.documentElement.scrollHeight); await new Promise(r=>setTimeout(r,900));
  });
  await p.waitForTimeout(900);
  const r=await p.evaluate(()=>{
    return Array.from(document.querySelectorAll('.reveal')).filter(e=>!e.classList.contains('is-visible')).map(e=>{
      const bb=e.getBoundingClientRect(); const cs=getComputedStyle(e);
      return { cls:e.className.slice(0,70), tag:e.tagName, txt:(e.innerText||'').replace(/\s+/g,' ').slice(0,60),
               rect:Math.round(bb.width)+'x'+Math.round(bb.height), opacity:cs.opacity, vis:cs.visibility };
    });
  });
  console.log(bp[2], JSON.stringify(r));
  await c.close();
 }
 await b.close();
})();

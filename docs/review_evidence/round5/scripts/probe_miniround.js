#!/usr/bin/env node
'use strict';
/* R5: measure the mini-round's own claims — page-head height, contacts gap,
   policy hero darkness, unrevealed .reveal elements, broken images. */
const { chromium } = require('playwright');
const fs=require('fs'), path=require('path');
const BASE='http://localhost:8123';
const PAGES={home:'',information:'information/',servers:'servers/',storage:'storage/',backup:'backup/',
 'data-protection':'data-protection/',about:'about/',certificates:'certificates/',clients:'clients/',
 contacts:'contacts/',vacancies:'vacancies/',policy:'policy/'};
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 const out={};
 for (const bp of [[1440,900,'desktop'],[768,1024,'tablet'],[390,844,'mobile']]) {
  const c=await b.newContext({viewport:{width:bp[0],height:bp[1]}});
  const p=await c.newPage();
  for (const [name,u] of Object.entries(PAGES)) {
   await p.goto(BASE+'/'+u,{waitUntil:'load'});
   await p.evaluate(async()=>{for(let y=0;y<40000;y+=500){const H=document.documentElement.scrollHeight;if(y>H)break;window.scrollTo(0,y);await new Promise(r=>setTimeout(r,60));}window.scrollTo(0,0);});
   await p.waitForTimeout(600);
   const m=await p.evaluate(()=>{
    const q=s=>document.querySelector(s);
    const head=q('.section-page-head');
    const heroDark=q('.hero');
    const r=e=>{if(!e)return null;const b=e.getBoundingClientRect();return{h:Math.round(b.height),w:Math.round(b.width)};};
    const h1=q('h1'); const h1r=h1?h1.getBoundingClientRect():null;
    const headR=head?head.getBoundingClientRect():null;
    const gapUnderH1 = (headR&&h1r)? Math.round(headR.bottom-h1r.bottom):null;
    const hidden=Array.from(document.querySelectorAll('.reveal')).filter(e=>!e.classList.contains('is-visible'))
      .map(e=>({cls:e.className.slice(0,60), tag:e.tagName, txt:(e.innerText||'').replace(/\s+/g,' ').slice(0,50)}));
    const broken=Array.from(document.images).filter(i=>i.complete&&i.naturalWidth===0)
      .map(i=>({src:(i.getAttribute('src')||'(no src)').slice(-50), cls:i.className.slice(0,40), ds:i.getAttribute('data-src')?'has-data-src':''}));
    const bg = head?getComputedStyle(head).backgroundColor:null;
    const heroBg = heroDark?getComputedStyle(heroDark).backgroundImage.slice(0,60):null;
    return { pageHead:r(head), pageHeadBg:bg, gapUnderH1, hero:r(heroDark), heroBg,
             h1count:document.querySelectorAll('h1').length, hidden, broken,
             docH:document.documentElement.scrollHeight, hscroll:document.documentElement.scrollWidth>window.innerWidth };
   });
   out[`${name}_${bp[2]}`]=m;
  }
  await c.close();
 }
 await b.close();
 fs.writeFileSync(path.resolve(__dirname,'..','logs','miniround.json'),JSON.stringify(out,null,2));
 // print summary
 console.log('=== .section-page-head heights ===');
 for (const [k,v] of Object.entries(out)) if(v.pageHead) console.log(k.padEnd(30), 'h='+v.pageHead.h, 'gapUnderH1='+v.gapUnderH1, 'bg='+v.pageHeadBg);
 console.log('\n=== unrevealed .reveal ===');
 for (const [k,v] of Object.entries(out)) if(v.hidden.length) console.log(k.padEnd(30), JSON.stringify(v.hidden));
 console.log('\n=== broken images ===');
 for (const [k,v] of Object.entries(out)) if(v.broken.length) console.log(k.padEnd(30), JSON.stringify(v.broken));
 console.log('\n=== hscroll / h1 count anomalies ===');
 for (const [k,v] of Object.entries(out)) if(v.hscroll||v.h1count!==1) console.log(k.padEnd(30),'hscroll='+v.hscroll,'h1='+v.h1count);
})();

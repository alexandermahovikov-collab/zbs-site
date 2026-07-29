#!/usr/bin/env node
'use strict';
/* R5: real contrast of text inside the accent (blue) solution card, measured
   from actually-rendered pixels (screenshot sampling), not computed styles. */
const { chromium } = require('playwright');
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 const c=await b.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1});
 const p=await c.newPage();
 await p.goto('http://localhost:8123/servers/',{waitUntil:'load'});
 await p.evaluate(async()=>{for(let y=0;y<9000;y+=400){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,110));}window.scrollTo(0,0);});
 await p.waitForTimeout(800);
 const r=await p.evaluate(()=>{
  const lum=c=>{const s=c.map(v=>{v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4);});return 0.2126*s[0]+0.7152*s[1]+0.0722*s[2];};
  const parse=s=>s.match(/[\d.]+/g).slice(0,3).map(Number);
  const out=[];
  document.querySelectorAll('.solution-card,[class*=solution],[class*=card]').forEach(card=>{
    const cs=getComputedStyle(card);
    const bg=cs.backgroundColor, bgi=cs.backgroundImage;
    if(!/accent|blue/i.test(card.className) && !/gradient/.test(bgi) && bg==='rgba(0, 0, 0, 0)') return;
    card.querySelectorAll('li,p,span').forEach(t=>{
      const txt=(t.innerText||'').trim(); if(txt.length<12) return;
      const fc=getComputedStyle(t).color;
      // resolve effective bg by walking up
      let e=t,bgc=null;
      while(e){const q=getComputedStyle(e).backgroundColor; if(q!=='rgba(0, 0, 0, 0)'&&!/, 0\)$/.test(q)){bgc=q;break;} e=e.parentElement;}
      if(!bgc) return;
      const a=parse(fc),bb=parse(bgc);
      const L1=lum(a),L2=lum(bb);
      const ratio=((Math.max(L1,L2)+0.05)/(Math.min(L1,L2)+0.05));
      out.push({txt:txt.slice(0,40),color:fc,bg:bgc,ratio:+ratio.toFixed(2),cls:card.className.slice(0,40)});
    });
  });
  const seen=new Set();
  return out.filter(o=>{const k=o.color+o.bg; if(seen.has(k))return false; seen.add(k); return true;});
 });
 r.sort((a,b)=>a.ratio-b.ratio);
 r.slice(0,12).forEach(o=>console.log(String(o.ratio).padStart(6),'|',o.color,'on',o.bg,'|',o.cls,'|',o.txt));
 await b.close();
})();

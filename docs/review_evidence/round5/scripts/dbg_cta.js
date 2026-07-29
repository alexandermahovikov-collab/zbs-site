#!/usr/bin/env node
'use strict';
const { chromium } = require('playwright');
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 const c=await b.newContext({viewport:{width:1440,height:900}});
 const p=await c.newPage();
 await p.goto('http://localhost:8123/',{waitUntil:'load'});
 await p.evaluate(async()=>{for(let y=0;y<20000;y+=400){const H=document.documentElement.scrollHeight;if(y>H)break;window.scrollTo(0,y);await new Promise(r=>setTimeout(r,90));}window.scrollTo(0,0);});
 await p.waitForTimeout(700);
 const r=await p.evaluate(()=>{
  const panel=document.querySelector('.cta-panel');
  if(!panel) return {panel:null};
  const pr=panel.getBoundingClientRect();
  const sec=panel.closest('section');
  const secCS=sec?getComputedStyle(sec):null;
  const eyebrow=panel.querySelector('.section-label');
  const h2=panel.querySelector('h2');
  const accent=panel.querySelector('h2 .heading-accent');
  const img=panel.querySelector('.cta-panel-pattern');
  const ir=img?img.getBoundingClientRect():null;
  return {
   panelBg:getComputedStyle(panel).backgroundImage.slice(0,70),
   sectionBg:secCS?secCS.backgroundColor:null,
   sectionBgImg:secCS?secCS.backgroundImage.slice(0,50):null,
   eyebrowInsidePanel: !!eyebrow,
   h2Width: h2?Math.round(h2.getBoundingClientRect().width):null,
   panelWidth: Math.round(pr.width),
   h2Lines: h2?Math.round(h2.getBoundingClientRect().height/parseFloat(getComputedStyle(h2).lineHeight)):null,
   accentText: accent?accent.textContent:null,
   accentColor: accent?getComputedStyle(accent).color:null,
   brochure: ir?{w:Math.round(ir.width),h:Math.round(ir.height),top:Math.round(ir.top-pr.top),right:Math.round(pr.right-ir.right)}:null
  };
 });
 console.log(JSON.stringify(r,null,1));
 await b.close();
})();

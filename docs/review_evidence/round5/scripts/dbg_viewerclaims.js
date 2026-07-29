#!/usr/bin/env node
'use strict';
const { chromium } = require('playwright');
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 // 1. footer-bottom edges at tablet
 for (const [w,h,n] of [[768,1024,'tablet'],[1440,900,'desktop'],[390,844,'mobile']]) {
  const c=await b.newContext({viewport:{width:w,height:h}}); const p=await c.newPage();
  await p.goto('http://localhost:8123/servers/',{waitUntil:'load'});
  await p.evaluate(async()=>{window.scrollTo(0,document.documentElement.scrollHeight);await new Promise(r=>setTimeout(r,400));});
  const r=await p.evaluate(()=>{
   const fb=document.querySelector('.footer-bottom'); if(!fb) return null;
   const q=fb.getBoundingClientRect();
   const kids=[...fb.children].map(e=>{const k=e.getBoundingClientRect();return {t:(e.innerText||'').slice(0,28),l:Math.round(k.left),r:Math.round(k.right)};});
   return {vw:window.innerWidth, fbL:Math.round(q.left), fbR:Math.round(q.right), pad:getComputedStyle(fb.parentElement).paddingLeft, kids};
  });
  console.log('footer-bottom',n,JSON.stringify(r));
  await c.close();
 }
 // 2. about value cards columns at mobile
 for (const [w,h,n] of [[390,844,'mobile'],[768,1024,'tablet']]) {
  const c=await b.newContext({viewport:{width:w,height:h}}); const p=await c.newPage();
  await p.goto('http://localhost:8123/about/',{waitUntil:'load'});
  await p.evaluate(async()=>{for(let y=0;y<7000;y+=400){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,90));}});
  const r=await p.evaluate(()=>{
   const g=document.querySelector('.values-grid-dark');
   const cards=[...document.querySelectorAll('.value-card-dark')].map(e=>Math.round(e.getBoundingClientRect().left));
   const cols=new Set(cards).size;
   return {cols, tmpl:getComputedStyle(g).gridTemplateColumns, cardW:Math.round(document.querySelector('.value-card-dark').getBoundingClientRect().width)};
  });
  console.log('about values',n,JSON.stringify(r));
  await c.close();
 }
 // 3. clients section label vs heading duplication
 {const c=await b.newContext({viewport:{width:1440,height:900}}); const p=await c.newPage();
  await p.goto('http://localhost:8123/clients/',{waitUntil:'load'});
  await p.evaluate(async()=>{for(let y=0;y<6000;y+=400){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,90));}});
  const r=await p.evaluate(()=>[...document.querySelectorAll('.section-label,h2')].map(e=>e.tagName+':'+(e.innerText||'').trim().slice(0,42)));
  console.log('clients labels/headings:',JSON.stringify(r,null,0));
  const letters=await p.evaluate(()=>[...document.querySelectorAll('.letters-grid .thumb-bare-title,.letters-grid .thumb-card-title')].map(e=>e.innerText.trim().slice(0,30)));
  console.log('letters order:',JSON.stringify(letters,null,0));
  await c.close();}
 await b.close();
})();

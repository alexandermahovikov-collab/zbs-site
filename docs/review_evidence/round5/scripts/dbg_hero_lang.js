const { chromium } = require('playwright');
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 // scroll cue vs hero button on mobile
 for (const [w,h,n] of [[390,844,'mobile'],[1440,900,'desktop']]) {
  const c=await b.newContext({viewport:{width:w,height:h}}); const p=await c.newPage();
  await p.goto('http://localhost:8123/',{waitUntil:'load'}); await p.waitForTimeout(700);
  const r=await p.evaluate(()=>{
   const cue=document.querySelector('.hero-scroll-cue');
   const btn=[...document.querySelectorAll('.hero .btn,.hero a.btn,.hero-actions a')][0];
   if(!cue||!btn) return {cue:!!cue,btn:!!btn};
   const a=cue.getBoundingClientRect(), q=btn.getBoundingClientRect();
   const overlap = !(a.right<q.left||a.left>q.right||a.bottom<q.top||a.top>q.bottom);
   const dy = Math.round(q.bottom - a.top);
   return {cue:{l:Math.round(a.left),t:Math.round(a.top),w:Math.round(a.width),h:Math.round(a.height)},
           btn:{l:Math.round(q.left),t:Math.round(q.top),w:Math.round(q.width),h:Math.round(q.height)},
           overlap, overlapPx: overlap?dy:0};
  });
  console.log('scrollcue-vs-btn',n,JSON.stringify(r));
  // lang switcher
  const l=await p.evaluate(()=>[...document.querySelectorAll('.lang-switch a,.lang-switch span,[class*=lang] a')].map(e=>({
    t:e.innerText.trim(), cls:e.className.slice(0,30), color:getComputedStyle(e).color, bg:getComputedStyle(e).backgroundColor,
    fw:getComputedStyle(e).fontWeight, aria:e.getAttribute('aria-current')})));
  console.log('lang',n,JSON.stringify(l));
  await c.close();
 }
 await b.close();})();

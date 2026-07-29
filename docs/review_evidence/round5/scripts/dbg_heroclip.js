const { chromium } = require('playwright');
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 for (const pg of ['policy','vacancies','about']) {
  const c=await b.newContext({viewport:{width:1440,height:900},deviceScaleFactor:2}); const p=await c.newPage();
  await p.goto('http://localhost:8123/'+pg+'/',{waitUntil:'load'}); await p.waitForTimeout(700);
  const r=await p.evaluate(()=>{
   const hero=document.querySelector('.hero'); if(!hero) return null;
   const hr=hero.getBoundingClientRect();
   // last text node inside hero
   const els=[...hero.querySelectorAll('p,li,span,h1')].filter(e=>(e.innerText||'').trim().length>10);
   const last=els[els.length-1]; const lr=last?last.getBoundingClientRect():null;
   // the white section that follows
   const next=hero.nextElementSibling; const nr=next?next.getBoundingClientRect():null;
   return {heroBottom:Math.round(hr.bottom+scrollY), lastText:(last?last.innerText.trim().slice(-40):''),
           lastBottom:lr?Math.round(lr.bottom+scrollY):null, nextTop:nr?Math.round(nr.top+scrollY):null,
           gap: (lr&&nr)?Math.round(nr.top-lr.bottom):null};
  });
  console.log(pg, JSON.stringify(r));
  if(r&&r.lastBottom){ await p.evaluate(y=>window.scrollTo(0,y-260), r.lastBottom);
    await p.waitForTimeout(400);
    await p.screenshot({path:`docs/review_evidence/round5/crops/OURS_heroclip_${pg}.png`, clip:{x:100,y:180,width:900,height:180}});}
  await c.close();
 }
 await b.close();})();

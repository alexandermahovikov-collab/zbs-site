const { chromium } = require('playwright');
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 const c=await b.newContext({viewport:{width:768,height:1024}}); const p=await c.newPage();
 await p.goto('http://localhost:8123/',{waitUntil:'load'});
 await p.evaluate(async()=>{for(let y=0;y<12000;y+=400){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,80));}});
 const r=await p.evaluate(()=>{
  const t=[...document.querySelectorAll('.service-card h3,.service-card-title,.service-card a')].find(e=>/Информационная/.test(e.innerText));
  if(!t) return null; const cs=getComputedStyle(t);
  return {tag:t.tagName,cls:t.className.slice(0,50),wordBreak:cs.wordBreak,overflowWrap:cs.overflowWrap,hyphens:cs.hyphens,
          width:Math.round(t.getBoundingClientRect().width), fs:cs.fontSize};
 });
 console.log(JSON.stringify(r,null,1));
 await b.close();})();

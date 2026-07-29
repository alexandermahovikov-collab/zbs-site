const { chromium } = require('playwright');
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 const c=await b.newContext({viewport:{width:1440,height:900}});
 const p=await c.newPage();
 await p.goto('https://zbs.kz/copy',{waitUntil:'domcontentloaded',timeout:60000});
 await p.waitForTimeout(4000);
 await p.evaluate(async()=>{for(let y=0;y<9000;y+=400){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,120));}});
 await p.waitForTimeout(2000);
 const imgs=await p.evaluate(()=>[...document.querySelectorAll('img')]
   .filter(i=>/veeam|commvault/i.test(i.currentSrc||i.src||i.alt||''))
   .map(i=>({src:(i.currentSrc||i.src).split('/').pop().slice(0,45),w:Math.round(i.getBoundingClientRect().width)})));
 console.log('live /copy veeam/commvault images:',JSON.stringify(imgs,null,1));
 await b.close();
})();

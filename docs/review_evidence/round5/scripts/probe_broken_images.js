const { chromium } = require('playwright');
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 for (const [bp,w,h] of [['desktop',1440,900],['tablet',768,1024],['mobile',390,844]]) {
  const c=await b.newContext({viewport:{width:w,height:h}});
  const p=await c.newPage();
  for (const u of ['http://localhost:8123/','http://localhost:8123/clients/','http://localhost:8123/certificates/']) {
   await p.goto(u,{waitUntil:'load'});
   await p.evaluate(async()=>{let y=0;for(let i=0;i<80;i++){if(y>document.documentElement.scrollHeight)break;window.scrollTo(0,y);await new Promise(r=>setTimeout(r,80));y+=600;}window.scrollTo(0,0);await new Promise(r=>setTimeout(r,400));});
   const res=await p.evaluate(()=>Array.from(document.images).filter(i=>i.complete&&i.naturalWidth===0).map(i=>({src:i.getAttribute('src'),cur:i.currentSrc,cls:i.className,alt:i.alt,parent:i.parentElement.tagName+'.'+i.parentElement.className,html:i.outerHTML.slice(0,200),rect:JSON.stringify(i.getBoundingClientRect().toJSON())})));
   if(res.length) console.log(bp,u,JSON.stringify(res,null,1));
  }
  await c.close();
 }
 await b.close();
})();

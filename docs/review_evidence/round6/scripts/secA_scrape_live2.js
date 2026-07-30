// Section A review — fetch the RU category pages (servers/storage) whose live URLs
// are /products/category/... (the short /server and /save paths 404).
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const OUT = path.join(__dirname,'..','logs','secA_live'); fs.mkdirSync(OUT,{recursive:true});
const PAGES = [
  ['servers_ru','https://zbs.kz/products/category/servernoe-oborudovanie'],
  ['storage_ru','https://zbs.kz/products/category/sistemy-xraneniya-dannyx'],
];
(async()=>{
  const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1440,height:1000}});
  for(const [n,u] of PAGES){
    try{
      const r=await p.goto(u,{waitUntil:'networkidle',timeout:60000});
      await p.evaluate(async()=>{const s=innerHeight*0.8;for(let y=0;y<document.body.scrollHeight+2000;y+=s){scrollTo(0,y);await new Promise(r=>setTimeout(r,60));}scrollTo(0,0);});
      await p.waitForTimeout(500);
      const d=await p.evaluate(()=>({t:document.title,it:document.body.innerText.replace(/ /g,' '),h:document.documentElement.outerHTML}));
      fs.writeFileSync(path.join(OUT,n+'.txt'),d.it); fs.writeFileSync(path.join(OUT,n+'.html'),d.h);
      console.log('OK',n,r.status(),d.it.length,d.t);
    }catch(e){console.log('FAIL',n,String(e).slice(0,120));}
  }
  await b.close();
})();

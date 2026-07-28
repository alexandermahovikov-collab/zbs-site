const { chromium } = require('playwright');
(async()=>{const br=await chromium.launch({channel:'chrome',headless:true});
for(const w of [1440,1280,1180,1100,1024,980,900,860,820,768,700,600,480,390,360,320]){
 const ctx=await br.newContext({viewport:{width:w,height:900}});const p=await ctx.newPage();
 await p.goto('http://localhost:8123/',{waitUntil:'load'});
 const r=await p.evaluate(()=>{const cs=e=>e?getComputedStyle(e):null;
  const nav=document.querySelector('.header-nav')||document.querySelector('header nav');
  const b=document.querySelector('.header-burger,[class*=burger]');
  const pill=document.querySelector('.header-pill');
  const ph=document.querySelector('.header-phone .phone-text');
  return {nav:nav?cs(nav).display:'?',burger:b?cs(b).display:'?',phoneText:ph?cs(ph).display:'?',
   pillW:pill?Math.round(pill.getBoundingClientRect().width):0, pillScroll:pill?pill.scrollWidth:0,
   docSW:document.documentElement.scrollWidth, iw:window.innerWidth};});
 console.log(String(w).padStart(5), 'nav='+r.nav.padEnd(6),'burger='+r.burger.padEnd(6),'phoneText='+r.phoneText.padEnd(6),
  'pill='+r.pillW+'/'+r.pillScroll, r.docSW>r.iw?('HSCROLL '+r.docSW+'>'+r.iw):'');
 await ctx.close();}
await br.close();})();

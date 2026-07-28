const { chromium } = require('playwright');
(async()=>{const br=await chromium.launch({channel:'chrome',headless:true});
for (const [w,h] of [[1440,900],[390,844]]) {
 const ctx=await br.newContext({viewport:{width:w,height:h}});const p=await ctx.newPage();
 await p.goto('http://localhost:8123/',{waitUntil:'load'});await p.waitForTimeout(600);
 const r=await p.evaluate(()=>{
  const out={};
  const cue=document.querySelector('.hero-scroll-cue');
  if(cue){const cs=getComputedStyle(cue);const b=cue.getBoundingClientRect();
   out.cue={rect:{x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.width),h:Math.round(b.height)},color:cs.color,bg:cs.backgroundColor,border:cs.border,opacity:cs.opacity,zIndex:cs.zIndex,html:cue.outerHTML.slice(0,200)};
   // what is painted on top at the cue's centre?
   const el=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);
   out.topAtCue = el? el.tagName+'.'+el.className : null;}
  const hero=document.querySelector('.hero');
  if(hero){const cs=getComputedStyle(hero);out.hero={mask:cs.maskImage||cs.webkitMaskImage,radius:cs.borderRadius,clip:cs.clipPath,h:Math.round(hero.getBoundingClientRect().height)};}
  const after=[...document.querySelectorAll('.hero, .hero *')].map(e=>{const cs=getComputedStyle(e,'::after');const cb=getComputedStyle(e,'::before');
    return (cs.content!=='none'||cb.content!=='none')?{cls:e.className.slice(0,40),after:{content:cs.content,w:cs.width,h:cs.height,bg:cs.backgroundColor.slice(0,24),radius:cs.borderRadius,pos:cs.position,left:cs.left,bottom:cs.bottom},before:{content:cb.content,w:cb.width,h:cb.height,bg:cb.backgroundColor.slice(0,24),radius:cb.borderRadius}}:null;}).filter(Boolean);
  out.pseudo=after.slice(0,6);
  const next=document.querySelector('.hero + *');
  if(next){const cs=getComputedStyle(next);out.next={cls:next.className.slice(0,50),radius:cs.borderRadius,mask:(cs.maskImage||cs.webkitMaskImage||'').slice(0,120),mt:cs.marginTop};}
  return out;});
 console.log('=== '+w+'px ==='); console.log(JSON.stringify(r,null,1));
 await ctx.close();}
await br.close();})();

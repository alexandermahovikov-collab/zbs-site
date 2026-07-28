const { chromium } = require('playwright');
(async()=>{const br=await chromium.launch({channel:'chrome',headless:true});
for(const [w,h] of [[1440,900],[900,1024],[768,1024],[600,900],[390,844]]){
 const ctx=await br.newContext({viewport:{width:w,height:h}});const p=await ctx.newPage();
 await p.goto('http://localhost:8123/information/',{waitUntil:'load'});
 await p.evaluate(async()=>{let y=0;for(let i=0;i<60;i++){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,70));y+=500;if(y>document.documentElement.scrollHeight)break;}window.scrollTo(0,0);await new Promise(r=>setTimeout(r,300));});
 const r=await p.evaluate(()=>{const cards=[...document.querySelectorAll('.portfolio-card')];
  const rows={}; cards.forEach(c=>{const b=c.getBoundingClientRect();const k=Math.round(b.y);(rows[k]=rows[k]||[]).push(Math.round(b.width));});
  const logos=cards.map(c=>{const i=c.querySelector('img');const b=i?i.getBoundingClientRect():null;return i?{f:(i.currentSrc||i.src).split('/').pop(),r:Math.round(b.width)+'x'+Math.round(b.height),n:i.naturalWidth+'x'+i.naturalHeight}:'TEXT-FALLBACK';});
  // overlap check: does any logo box intersect the caption text box?
  const overlap=cards.filter(c=>{const i=c.querySelector('img');const t=c.querySelector('h3,.portfolio-card-name,strong');if(!i||!t)return false;const a=i.getBoundingClientRect(),b=t.getBoundingClientRect();return a.bottom>b.top+1;}).length;
  return {rows:Object.entries(rows).map(([y,ws])=>ws.length+'x['+ws.join(',')+']'),logos:logos.slice(0,6),overlap,n:cards.length};});
 console.log(String(w).padStart(5),'rows:',r.rows.join(' | '),'overlap:',r.overlap);
 if(w===1440) console.log('      logos:',JSON.stringify(r.logos));
 await ctx.close();}
await br.close();})();

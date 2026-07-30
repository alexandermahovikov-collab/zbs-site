const { chromium } = require('playwright');
const BASE='http://localhost:8123';
(async () => {
  const b = await chromium.launch(); const out={};
  // focus trap with the REAL selectors
  {
    const p = await b.newPage({ viewport:{width:1280,height:900} });
    await p.goto(BASE+'/information/',{waitUntil:'load'});
    for (let y=0;y<6000;y+=400){ await p.evaluate(v=>scrollTo(0,v),y); await p.waitForTimeout(70);} 
    const opened = await p.evaluate(()=>{const t=document.querySelector('[data-dialog-open],[data-modal-open],.portfolio-card button,[data-modal]');if(!t)return null;t.click();return t.outerHTML.slice(0,90);});
    await p.waitForTimeout(500);
    out.trigger=opened;
    out.dialogOpen = await p.evaluate(()=>!!document.querySelector('.dialog-overlay.is-open'));
    const seq=[];
    for(let i=0;i<16;i++){
      await p.keyboard.press('Tab');
      seq.push(await p.evaluate(()=>{const a=document.activeElement;const d=document.querySelector('.dialog-overlay.is-open');
        return {tag:a?a.tagName+(a.className?'.'+String(a.className).split(' ')[0]:''):null, inside: !!(d&&a&&d.contains(a))};}));
    }
    out.focusTrap={total:seq.length, escaped:seq.filter(s=>!s.inside).length, uniqueTags:[...new Set(seq.map(s=>s.tag))]};
    await p.keyboard.press('Escape'); await p.waitForTimeout(350);
    out.closesOnEscape = await p.evaluate(()=>!document.querySelector('.dialog-overlay.is-open'));
    out.focusRestored = await p.evaluate(()=>document.activeElement.tagName+'.'+String(document.activeElement.className||'').split(' ')[0]);
    await p.close();
  }
  // empty-form validation: what does it actually mark?
  {
    const p = await b.newPage({ viewport:{width:1280,height:900} });
    await p.goto(BASE+'/contacts/',{waitUntil:'load'});
    for (let y=0;y<4000;y+=400){ await p.evaluate(v=>scrollTo(0,v),y); await p.waitForTimeout(70);} 
    out.beforeSubmit = await p.evaluate(()=>{const f=document.querySelector('form');return {html:f.className, errorNodes:f.querySelectorAll('[class*=error],[class*=invalid]').length};});
    await p.evaluate(()=>{const b=document.querySelector('form [type=submit]');b.click();});
    await p.waitForTimeout(500);
    out.afterEmptySubmit = await p.evaluate(()=>{
      const f=document.querySelector('form');
      const marked=[...f.querySelectorAll('*')].filter(e=>/error|invalid/i.test(String(e.className))).map(e=>e.tagName+'.'+String(e.className));
      const succ=document.querySelector('.form-success');
      return {markedCount:marked.length, marked:marked.slice(0,8),
              successShown: !!succ && getComputedStyle(succ).display!=='none' && succ.getBoundingClientRect().height>0,
              firstFieldValidity: (()=>{const i=f.querySelector('input');return {name:i.name, ariaInvalid:i.getAttribute('aria-invalid'), cls:i.className};})()};
    });
    out.urlAfterEmpty = p.url();
    await p.close();
  }
  console.log(JSON.stringify(out,null,1));
  await b.close();
})();

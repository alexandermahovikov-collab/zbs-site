const sharp=require('sharp');const fs=require('fs');const path=require('path');
const R4=process.cwd();
(async()=>{
 for(const [name,lang] of [['home','ru'],['about','ru'],['clients','ru'],['certificates','ru'],['contacts','ru'],['vacancies','ru'],['policy','ru'],['information','ru'],['servers','ru'],['storage','ru'],['backup','ru']]){
  for (const bp of ['mobile','tablet']) {
   const o=path.join(R4,'shots_orig',`${name}_${lang}_${bp}.webp`), u=path.join(R4,'shots_ours',`${name}_${lang}_${bp}.webp`);
   if(!fs.existsSync(o)||!fs.existsSync(u))continue;
   const W = bp==='mobile'?390:768;
   const ma=await sharp(o).metadata(), mb=await sharp(u).metadata();
   const H=Math.max(ma.height,mb.height);
   const big=H>16383;
   const f=path.join(R4,'pairs',`MP_${name}_${lang}_${bp}.`+(big?'png':'webp'));
   await sharp({create:{width:W*2+20,height:H,channels:3,background:{r:40,g:40,b:46}}})
    .composite([{input:await sharp(o).png().toBuffer(),left:0,top:0},{input:await sharp(u).png().toBuffer(),left:W+20,top:0}])
    [big?'png':'webp'](big?{compressionLevel:9}:{quality:80}).toFile(f);
   console.log(f);
  }
 }
})();

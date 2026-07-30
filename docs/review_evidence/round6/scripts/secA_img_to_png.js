// Section A review — convert the shipped dist/ webp letter+certificate scans to PNG
// so they can be opened and visually verified against their captions.
const sharp = require('sharp'); const fs=require('fs'); const path=require('path');
const ROOT = path.join(__dirname,'..','..','..','..');
const OUT = path.join(__dirname,'..','logs','secA_img'); fs.mkdirSync(OUT,{recursive:true});
const groups = [
  ['letters', path.join(ROOT,'dist/assets/letters/full')],
  ['certificates', path.join(ROOT,'dist/assets/certificates/full')],
];
(async()=>{
  for(const [g,dir] of groups){
    for(const f of fs.readdirSync(dir).sort()){
      if(!f.endsWith('.webp')) continue;
      const dst = path.join(OUT, g+'__'+f.replace(/\.webp$/,'.png'));
      await sharp(path.join(dir,f)).resize({width:1100,withoutEnlargement:true}).png({compressionLevel:9}).toFile(dst);
      console.log(dst, fs.statSync(dst).size);
    }
  }
})();

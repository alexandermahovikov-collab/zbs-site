const sharp=require('sharp');const fs=require('fs');const path=require('path');
(async()=>{for(const d of ['shots_ours','shots_orig']){for(const f of fs.readdirSync(d).filter(x=>x.endsWith('.png'))){
 const src=path.join(d,f);await sharp(src).webp({quality:78,effort:5}).toFile(src.replace(/\.png$/,'.webp'));fs.unlinkSync(src);}}
 console.log('converted');})();

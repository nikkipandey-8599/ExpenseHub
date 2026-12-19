import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdir,rm,copyFile} from 'node:fs/promises';
import {renderReviews} from '../shared/reviews.js';
import {PUBLIC_GUIDES,renderGuide,guideDirectory} from '../shared/public-pages.js';
const root=new URL('../',import.meta.url);
const files={'/':'index.html','/privacy':'privacy.html','/terms':'terms.html','/login':'login.html','/reset-password':'login.html','/auth-client.js':'auth-client.js','/style.css':'style.css','/fonts/dm-sans-400.woff':'fonts/dm-sans-400.woff','/fonts/dm-sans-700.woff':'fonts/dm-sans-700.woff','/smart.js':'smart.js','/fonts/manrope-700.woff':'fonts/manrope-700.woff','/app.js':'app.js','/device.js':'device.js','/backup-crypto.js':'backup-crypto.js','/welcome':'welcome.html','/reviews':'reviews.html','/review-client.js':'review-client.js','/public-tools.js':'public-tools.js','/robots.txt':'robots.txt','/icon.png':'icon.png','/icon-512.png':'icon-512.png','/icon-maskable-192.png':'icon-maskable-192.png','/icon-maskable-512.png':'icon-maskable-512.png','/manifest.json':'manifest.json','/sw.js':'sw.js'};
const types={'html':'text/html; charset=utf-8','css':'text/css; charset=utf-8','js':'text/javascript; charset=utf-8','png':'image/png','woff':'font/woff','json':'application/manifest+json','txt':'text/plain; charset=utf-8'};
const assets={}; for(const [path,file] of Object.entries(files)){const ext=file.split('.').at(-1);const bytes=await readFile(new URL('web/'+file,root));const binary=['png','woff'].includes(ext);assets[path]={type:types[ext],binary,body:binary?bytes.toString('base64'):bytes.toString('utf8')}}
assets['/welcome'].body=assets['/welcome'].body.replace('<!--GUIDE_DIRECTORY-->',guideDirectory());
const reviews=JSON.parse(await readFile(new URL('shared/reviews.json',root),'utf8'));
assets['/reviews'].body=assets['/reviews'].body.replace('<!--PUBLISHED_REVIEWS-->',()=>renderReviews(reviews));
for(const page of PUBLIC_GUIDES)assets[page.path]={type:types.html,binary:false,body:renderGuide(page)};
const shared=await readFile(new URL('shared/records.js',root),'utf8');
assets['/record-validation.js']={type:'text/javascript; charset=utf-8',binary:false,body:"(()=>{"+shared.replace(/export /g,'')+";globalThis.ExpenseHubValidate=validatePayload;})();"};
// Guest shell is static and has a dedicated scope. It uses the same UI without exposing
// authenticated account routes or caching private account HTML.
for(const path of ['/style.css','/fonts/dm-sans-400.woff','/fonts/dm-sans-700.woff','/fonts/manrope-700.woff','/smart.js','/app.js','/device.js','/backup-crypto.js','/record-validation.js','/icon.png','/icon-512.png','/icon-maskable-192.png','/icon-maskable-512.png'])assets['/guest'+path]=assets[path];
assets['/guest/']={...assets['/'],body:assets['/'].body
 .replace('<html lang="en">','<html lang="en" data-mode="guest">')
 .replace('Personal finance tracker for your private account.','Local guest expense tracker for this browser.')
 .replace('href="style.css"','href="/guest/style.css"').replace('href="icon.png"','href="/guest/icon.png"')
 .replace('href="manifest.json"','href="/guest/manifest.json"')
 .replace('src="/icon.png"','src="/guest/icon.png"')
 .replaceAll('src="/record-validation.js"','src="/guest/record-validation.js"')
 .replaceAll('src="/device.js"','src="/guest/device.js"').replaceAll('src="/backup-crypto.js"','src="/guest/backup-crypto.js"').replaceAll('src="/smart.js"','src="/guest/smart.js"').replaceAll('src="/app.js"','src="/guest/app.js"')};
assets['/guest/manifest.json']={type:types.json,binary:false,body:await readFile(new URL('web/guest-manifest.json',root),'utf8')};
const guestSW=await readFile(new URL('web/guest-sw.js',root),'utf8');
const guestVersion=createHash('sha256').update(JSON.stringify(Object.entries(assets).filter(([k])=>k.startsWith('/guest/')))+guestSW).digest('hex').slice(0,20);
assets['/guest/sw.js']={type:types.js,binary:false,body:guestSW.replace('__VERSION__',guestVersion)};
const worker=await readFile(new URL('worker/index.js',root),'utf8');
await rm(new URL('dist/',root),{force:true,recursive:true});await mkdir(new URL('dist/server/',root),{recursive:true});
await mkdir(new URL('dist/shared/',root),{recursive:true});await writeFile(new URL('dist/shared/records.js',root),shared);
await writeFile(new URL('dist/server/index.js',root), 'const ASSETS='+JSON.stringify(assets)+';\n'+worker);

// Pinned reader binaries are public static assets, not part of the Worker script.
const readerFiles={
 'tesseract.min.js':'tesseract.js/dist/tesseract.min.js',
 'worker.min.js':'tesseract.js/dist/worker.min.js',
 'tesseract-core-lstm.wasm.js':'tesseract.js-core/tesseract-core-lstm.wasm.js',
 'tesseract-core-lstm.wasm':'tesseract.js-core/tesseract-core-lstm.wasm',
 'eng.traineddata.gz':'@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
 'pdf.min.mjs':'pdfjs-dist/build/pdf.min.mjs',
 'pdf.worker.min.mjs':'pdfjs-dist/build/pdf.worker.min.mjs',
 'tesseract-license.txt':'tesseract.js/LICENSE.md',
 'tesseract-core-license.txt':'tesseract.js-core/LICENSE',
 'pdf-license.txt':'pdfjs-dist/LICENSE'
};
await mkdir(new URL('dist/vendor/reader/',root),{recursive:true});
for(const [name,source] of Object.entries(readerFiles))await copyFile(new URL('node_modules/'+source,root),new URL('dist/vendor/reader/'+name,root));
console.log('Built secure Worker artifact and local document readers');

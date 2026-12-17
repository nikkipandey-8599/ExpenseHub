import {readFile,writeFile,mkdir,rm,copyFile} from 'node:fs/promises';
import {PUBLIC_GUIDES,renderGuide,guideDirectory} from '../shared/public-pages.js';
const root=new URL('../',import.meta.url);
const files={'/':'index.html','/privacy':'privacy.html','/terms':'terms.html','/login':'login.html','/reset-password':'login.html','/auth-client.js':'auth-client.js','/style.css':'style.css','/app.js':'app.js','/device.js':'device.js','/welcome':'welcome.html','/public-tools.js':'public-tools.js','/robots.txt':'robots.txt','/icon.png':'icon.png','/icon-512.png':'icon-512.png','/manifest.json':'manifest.json','/sw.js':'sw.js'};
const types={'html':'text/html; charset=utf-8','css':'text/css; charset=utf-8','js':'text/javascript; charset=utf-8','png':'image/png','json':'application/manifest+json','txt':'text/plain; charset=utf-8'};
const assets={}; for(const [path,file] of Object.entries(files)){const ext=file.split('.').at(-1);const bytes=await readFile(new URL('web/'+file,root));assets[path]={type:types[ext],binary:ext==='png',body:ext==='png'?bytes.toString('base64'):bytes.toString('utf8')}}
assets['/welcome'].body=assets['/welcome'].body.replace('<!--GUIDE_DIRECTORY-->',guideDirectory());
for(const page of PUBLIC_GUIDES)assets[page.path]={type:types.html,binary:false,body:renderGuide(page)};
const shared=await readFile(new URL('shared/records.js',root),'utf8');
assets['/record-validation.js']={type:'text/javascript; charset=utf-8',binary:false,body:"(()=>{"+shared.replace(/export /g,'')+";globalThis.ExpenseHubValidate=validatePayload;})();"};
const worker=await readFile(new URL('worker/index.js',root),'utf8');
await rm(new URL('dist/',root),{force:true,recursive:true});await mkdir(new URL('dist/server/',root),{recursive:true});
await mkdir(new URL('dist/shared/',root),{recursive:true});await writeFile(new URL('dist/shared/records.js',root),shared);
await writeFile(new URL('dist/server/index.js',root), 'const ASSETS='+JSON.stringify(assets)+';\n'+worker);

console.log('Built secure Worker artifact');

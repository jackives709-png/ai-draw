
const {spawn}=require('node:child_process'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const root=path.resolve(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'driver-book-share-'))
const preload="import fs from 'node:fs';globalThis.fetch=async(url,opt)=>{if(String(url)!=='https://api.yunduanzaoxiang.com/v1/images/generations')throw Error('Unexpected upstream');return Response.json({data:[{b64_json:fs.readFileSync(process.env.TEST_IMAGE).toString('base64')}]})}"
let child,base,ws,browser
const pause=ms=>new Promise(r=>setTimeout(r,ms))
const until=async(fn,msg)=>{for(let i=0;i<200;i++){const v=await fn();if(v)return v;await pause(65)}throw Error(msg)}
async function start(){
 child=spawn(process.execPath,['--import','data:text/javascript,'+encodeURIComponent(preload),'server.mjs'],{cwd:path.join(root,'backend'),env:{...process.env,PORT:'0',CLASS_HOST:'127.0.0.1',CLASS_DATA:dir,CLASS_LOCAL_PREVIEW:'1',CLASS_PUBLIC_BASE_URL:'',IMAGE_API_KEY:'synthetic-test-key',IMAGE_KEY_FILE:'',TEST_IMAGE:path.join(root,'frontend','threerview.png')},windowsHide:true})
 child.stderr.pipe(process.stderr);base=await new Promise((resolve,reject)=>{child.stdout.once('data',d=>resolve(d.toString().trim()));child.once('exit',code=>reject(Error('Server exited '+code)))})
}
async function stop(){if(child&&child.exitCode===null){const done=new Promise(r=>child.once('exit',r));child.kill();await done}}
async function fetchApi(portal,action,data={},key=''){
 return fetch(base+portal+'/'+action,{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(data)})
}
async function call(...args){const r=await fetchApi(...args);const j=await r.json();assert.equal(r.status,200,JSON.stringify(j));return j}
function tone(frequency){
 const n=1600,b=Buffer.alloc(44+n*2);b.write('RIFF',0);b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(8000,24);b.writeUInt32LE(16000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(n*2,40);for(let i=0;i<n;i++)b.writeInt16LE(Math.round(400*Math.sin(i*2*Math.PI*frequency/8000)),44+i*2);return b
}
;(async()=>{
 await start()
 const teacher={login:'teacher',password:'test-only-123'},kid={login:'test-kid-1',password:'test-only-456',name:'小小作者甲'},other={login:'test-kid-2',password:'test-only-789',name:'小小作者乙'}
 let tk=(await call('teacher','setup',teacher)).key
 const T=(a,d={})=>call('teacher',a,d,tk)
 await T('create',kid);await T('create',other);require('./legacy-book-fixture.cjs')(dir,kid.login)
 let sk=(await call('student','login',kid)).key,rk=(await call('reader','login',kid)).key,ok=(await call('reader','login',other)).key
 const S=(a,d={})=>call('student',a,d,sk),R=(a,d={})=>call('reader',a,d,rk)
 const get=p=>fetch(new URL(p,base))
 const saveAudio=async(page,bytes,key=rk)=>{const r=await fetch(base+'reader/audio/'+page,{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'audio/wav'},body:bytes});assert.equal(r.status,200,await r.text())}
 const bad=async(...args)=>assert.notEqual((await fetchApi(...args)).status,200)
 assert.equal((await R('publication-info')).ready,false)
 await T('activate-step',{lesson:7,stepId:1});await T('classroom-control',{practiceOpen:true})
 await S('book-meta',{lesson:7,stepId:1,innerPages:2,title:'小星球探险'})
 for(const page of [0,1,2,11]){
  await S('book-page-generate',{lesson:7,stepId:1,page,text:'故事'+page,prompt:'森林'+page,refs:[],useHero:false,layout:page===11?'pure':'bottom',approved:true})
 }
 await S('book-submit',{lesson:7,stepId:1})
 const audio1=tone(400),audio2=tone(500)
 await saveAudio(1,audio1);await saveAudio(2,audio2)
 let meta=await R('publication-info')
 assert.equal(meta.ready,true);assert.equal(meta.recorded,2);assert.equal(meta.pages,4);assert.equal(meta.publicBase,'');assert.equal(meta.share,null)
 await bad('reader','publication-share',{version:meta.version,confirmed:false},rk)
 await bad('reader','publication-download',{version:meta.version,confirmed:false},rk)
 await bad('student','publication-share',{version:meta.version,confirmed:true},sk)
 const exported=await fetchApi('reader','publication-download',{version:meta.version,confirmed:true},rk)
 assert.equal(exported.status,200);assert.match(exported.headers.get('content-disposition'),/attachment/)
 const offline=await exported.text();assert.ok(offline.includes('data:image/'));assert.ok(offline.includes('data:audio/wav;base64,'+audio1.toString('base64')));assert.ok(!offline.includes(kid.login));assert.ok(!offline.includes(kid.password))
 const exportFile=path.join(dir,'offline-book.html');fs.writeFileSync(exportFile,offline)
 const shared=await R('publication-share',{version:meta.version,confirmed:true})
 const share=shared.share.path;assert.match(share,/^\/share\/[a-f0-9]{48}$/)
 const publicPage=await get(share);assert.equal(publicPage.status,200);assert.match(publicPage.headers.get('x-robots-tag'),/noindex/)
 const publicHtml=await publicPage.text();assert.ok(publicHtml.includes('小星球探险'));assert.ok(publicHtml.includes('小小作者甲'));assert.ok(!publicHtml.includes(kid.login))
 const audioPath=share+'/asset/1/audio';const oldAudio=await get(audioPath);assert.deepEqual(Buffer.from(await oldAudio.arrayBuffer()),audio1)
 const range=await fetch(new URL(audioPath,base),{headers:{Range:'bytes=0-19'}});assert.equal(range.status,206);assert.equal(range.headers.get('content-range'),'bytes 0-19/'+audio1.length);assert.deepEqual(Buffer.from(await range.arrayBuffer()),audio1.subarray(0,20))
 assert.equal((await get(share+'/asset/26/audio')).status,404)
 assert.equal((await get('/share/'+'0'.repeat(48))).status,404)
 assert.equal((await call('reader','publication-info',{},ok)).share,null);await call('reader','publication-revoke',{path:share},ok);assert.equal((await get(share)).status,200)

 // Later edits and re-recordings do not alter the already published snapshot.
 await S('book-meta',{lesson:7,stepId:1,title:'新版不应改旧分享'})
 await saveAudio(1,tone(650))
 assert.equal((await get(share)).status,200)
 assert.ok((await(await get(share)).text()).includes('小星球探险'))
 assert.deepEqual(Buffer.from(await(await get(audioPath)).arrayBuffer()),audio1)
 await bad('reader','publication-share',{version:meta.version,confirmed:true},rk)
 await bad('reader','publication-download',{version:meta.version,confirmed:true},rk)
 meta=await R('publication-info');assert.equal(meta.title,'新版不应改旧分享')
 // Persistence across process restarts, with the same owner/token.
 await stop();await start();tk=(await call('teacher','login',teacher)).key;rk=(await call('reader','login',kid)).key
 assert.equal((await R('publication-info')).share.path,share)
 assert.ok((await(await get(share)).text()).includes('小星球探险'))
 // Exercise both entry points in the actual reader and the unauthenticated public page.
 const edge=process.env.EDGE_PATH||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
 browser=spawn(edge,['--headless=new','--disable-gpu','--no-first-run','--disable-extensions','--disable-sync','--disable-background-networking','--remote-debugging-port=19241','--remote-debugging-address=127.0.0.1','--remote-allow-origins=*','--user-data-dir='+path.join(dir,'edge'),'about:blank'],{stdio:'ignore',windowsHide:true})
 const tabs=await until(async()=>{try{return await(await fetch('http://127.0.0.1:19241/json/list')).json()}catch{return false}},'browser did not start')
 ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl)
 await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true})})
 let seq=0;const pending=new Map()
 ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){const {resolve,reject}=pending.get(m.id);pending.delete(m.id);m.error?reject(Error(m.error.message)):resolve(m.result)}})
 const cdp=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}))})
 const run=async expression=>{const r=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value}
 const click=selector=>run("(()=>{const b=document.querySelector("+JSON.stringify(selector)+");if(!b||b.disabled)throw Error('missing/disabled '+"+JSON.stringify(selector)+");b.click();return true})()")
 await cdp('Emulation.setDeviceMetricsOverride',{width:1280,height:800,deviceScaleFactor:1,mobile:false})
 await cdp('Page.navigate',{url:base+'reader/'})
 await until(()=>run("!document.querySelector('#reading-pane').hidden"),'reader missing')
 await click('#download-audio-book')
 await until(()=>run("!document.querySelector('#publication-consent').disabled"),'download dialog missing')
 assert.equal(await run("document.querySelector('#publication-confirm').disabled"),true)
 assert.match(await run("document.querySelector('#publication-summary').innerText"),/2 页录音/)
 await click('#publication-consent');assert.equal(await run("document.querySelector('#publication-confirm').disabled"),false)
 const downloadDir=path.join(dir,'downloads');fs.mkdirSync(downloadDir);await cdp('Page.setDownloadBehavior',{behavior:'allow',downloadPath:downloadDir});await click('#publication-confirm');await until(()=>run("document.querySelector('#publication-message').textContent.includes('下载已开始')"),'download UI failed');const downloaded=await until(()=>fs.readdirSync(downloadDir).find(n=>n.endsWith('.html')),'downloaded HTML missing');assert.ok(fs.readFileSync(path.join(downloadDir,downloaded),'utf8').includes('data:audio/wav;base64,'+tone(650).toString('base64')))
 await click('#publication-close');await until(()=>run("!document.querySelector('#publication-dialog').open&&!document.querySelector('#share-book').disabled"),'download modal not closed')
 await click('#share-book');await until(()=>run("!document.querySelector('#publication-copy-wrap').hidden"),'existing share link missing')
 assert.match(await run("document.querySelector('#publication-online-help').textContent"),/本机预览/)
 await click('#publication-consent');await click('#publication-confirm')
 await until(()=>run("document.querySelector('#publication-message')?.textContent.includes('本机测试链接已生成')"),'create link UI failed')
 const newUrl=await run("document.querySelector('#publication-url').value"),newPath=new URL(newUrl).pathname
 assert.notEqual(newPath,share);assert.equal((await get(share)).status,404)
 assert.equal((await get(audioPath)).status,404)
 await cdp('Page.navigate',{url:newUrl})
 await until(()=>run("document.querySelector('#book-title')?.textContent==='新版不应改旧分享'"),'public reader did not render')
 await until(()=>run("document.querySelector('#art img')?.naturalWidth>0"),'public cover did not load')
 assert.equal(await run("document.querySelector('#narration').paused"),true)
 await click('#next-page')
 await until(()=>run("!document.querySelector('#play-page').disabled"),'public audio control missing')
 await click('#play-page')
 await until(()=>run("document.querySelector('#narration').currentTime>0"),'public audio did not play')
 await cdp('Page.navigate',{url:base+'reader/'})
 await until(()=>run("!document.querySelector('#reading-pane').hidden"),'reader unavailable after share')
 await click('#share-book');await until(()=>run("!document.querySelector('#publication-copy-wrap').hidden"),'active share link missing')
 await run("window.confirm=()=>true")
 await click('#publication-revoke')
 await until(()=>run("document.querySelector('#publication-message').textContent.includes('已撤销')"),'revoke UI did not finish')
 assert.equal((await get(newPath)).status,404);assert.equal((await R('publication-info')).share,null)
 console.log('PASS: completion, explicit consent, role/owner isolation, offline data export, unlogged public reader/media range, immutable snapshot, restart recovery, stale snapshot rejection, replacement and revoke, real browser controls and audio playback.')

})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{ws?.close();browser?.kill();await stop()})

const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {spawn,execFileSync}=require('node:child_process')
const http=require('node:http')
const {pathToFileURL}=require('node:url')
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'driver-fixed-reader-'))
const root=path.resolve(__dirname,'..'),front=path.join(root,'frontend')
const wait=ms=>new Promise(r=>setTimeout(r,ms))
async function until(fn,msg,ms=18000){const end=Date.now()+ms;while(Date.now()<end){const result=await fn();if(result)return result;await wait(70)}throw Error(msg)}
function wav(ms=220){
 const n=Math.floor(8000*ms/1000),b=Buffer.alloc(44+n*2)
 b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(8000,24);b.writeUInt32LE(16000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(n*2,40);return b
}
const png=fs.readFileSync(path.join(front,'threerview.png')),png2=fs.readFileSync(path.join(front,'rabbitcard.png'))
const images={'/art/synthetic-first':png,'/art/synthetic-second':png2}
const audio=wav()
const imgData=p=>'data:image/png;base64,'+images[p].toString('base64')
const dangerous='</script><img src="https://example.invalid/test">'
const sample={bookSchema:16,title:'探险故事',name:'虚构小作者',bookFormat:'square',pages:[
 {page:0,kind:'cover',text:'探险故事',pic:'/art/synthetic-first',integrated:true,recorded:true},
 {page:90,kind:'endpaper',text:'',pic:'',template:{color:'#cde2d0'},templatePics:[],recorded:false},
 {page:98,kind:'title',text:'',pic:'/art/synthetic-first',template:{penName:'星星',age:'8',dream:'探险家',inspiration:'喜欢森林'+dangerous},templatePics:['/art/synthetic-first','/art/synthetic-second'],recorded:true},
 ...Array.from({length:11},(_,i)=>({page:200+i*2,kind:'inner',text:'故事'+(i+1),pic:'/art/synthetic-first',integrated:true,recorded:true})),
 {page:997,kind:'dedication',text:'',pic:'',template:{message:'送给每个小伙伴。'},recorded:false},
 {page:11,kind:'back',text:'',pic:'',template:{synopsis:'一起走进森林吧。'},recorded:true}
].map((p,i)=>({...p,number:i+1}))}
const parse=html=>JSON.parse(html.match(/<script type="application\/json" id="storybook-data">([^]*?)<\/script>/)[1])
let server,browser,ws
;(async()=>{
 const {renderSharedBook}=await import('../backend/shared-book.mjs')
 const offline={...sample,pages:sample.pages.map(p=>({...p,pic:p.pic?imgData(p.pic):'',templatePics:p.templatePics?.map(imgData),audio:p.recorded?'data:audio/wav;base64,'+audio.toString('base64'):''}))}
 const html=renderSharedBook(offline),data=parse(html)
 assert.equal(data.bookSchema,16);assert.equal(data.pages.length,16)
 assert.equal(data.pages[2].template.inspiration,'喜欢森林'+dangerous);assert.ok(!html.includes(dangerous));assert.equal(data.pages[2].templatePics.length,2)
 assert.equal(data.pages[1].pic,'');assert.equal(data.pages[1].template.color,'#cde2d0')
 const asset='/share/'+'a'.repeat(48)+'/asset/2/'
 const shared=parse(renderSharedBook({...sample,pages:[{kind:'title',template:{penName:'样例'},templatePics:[asset+'image2','https://example.invalid/attack'],pic:asset+'image'}]},{shared:true}))
 assert.deepEqual(shared.pages[0].templatePics,[asset+'image2',asset+'image'])
 assert.ok(parse(renderSharedBook({...sample,pages:[{kind:'title',template:{penName:'样例'},templatePics:[asset+'image2']}] })).pages[0].templatePics.length===0)
 const file=path.join(temp,'fixed16.html');fs.writeFileSync(file,html)
 // Only synthetic mock data; no live classroom or real student records.
 const files={'/reader/':'reader.html','/reader.css':'reader.css','/reader.js':'reader.js','/brand.css':'brand.css','/cover2.png':'cover2.png','/page-turn.mp3':'page-turn.mp3'}
 server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://127.0.0.1'),p=url.pathname
  if(p==='/reader/info'||p==='/reader/state'){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify(p.endsWith('/info')?{localPreview:false}:sample))}
  if(p.startsWith('/reader/art/')){
   const bytes=images[p.slice('/reader'.length)];if(bytes){res.setHeader('Content-Type','image/png');return res.end(bytes)}
  }
  if(p.startsWith('/reader/audio/')){res.setHeader('Content-Type','audio/wav');return res.end(audio)}
  if(files[p]){const type=p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':p.endsWith('.png')?'image/png':p.endsWith('.mp3')?'audio/mpeg':'text/html';res.setHeader('Content-Type',type);return res.end(fs.readFileSync(path.join(front,files[p])))}
  res.statusCode=404;res.end()
 })
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port
 const edge=process.env.EDGE_PATH||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
 assert.ok(fs.existsSync(edge),'Edge required for actual browser validation')
 const profile=path.join(temp,'edge')
 browser=spawn(edge,['--headless=new','--disable-gpu','--no-first-run','--disable-background-networking','--disable-extensions','--remote-debugging-port=0','--remote-allow-origins=*','--user-data-dir='+profile,'about:blank'],{stdio:'ignore',windowsHide:true})
 const port=await until(()=>{try{return Number(fs.readFileSync(path.join(profile,'DevToolsActivePort'),'utf8').split(/\r?\n/)[0])}catch{return false}},'Edge did not start')
 const tabs=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();const tab=tabs.find(t=>t.type==='page')
 ws=new WebSocket(tab.webSocketDebuggerUrl);await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true})})
 let id=0;const pending=new Map(),network=[]
 ws.addEventListener('message',event=>{const m=JSON.parse(event.data);if(m.method==='Network.requestWillBeSent')network.push(m.params.request.url);if(m.id&&pending.has(m.id)){const {resolve,reject}=pending.get(m.id);pending.delete(m.id);m.error?reject(Error(m.error.message)):resolve(m.result)}})
 const cdp=(method,params={})=>new Promise((resolve,reject)=>{const n=++id;pending.set(n,{resolve,reject});ws.send(JSON.stringify({id:n,method,params}))})
 const run=async expression=>{const r=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value}
 const click=selector=>run("document.querySelector("+JSON.stringify(selector)+").click();true")
 const jump=position=>run("(()=>{const s=document.querySelector('#page-jump');s.value="+JSON.stringify(String(position))+";s.dispatchEvent(new Event('change'));return true})()")
 await cdp('Network.enable')
 await cdp('Emulation.setDeviceMetricsOverride',{width:1280,height:840,deviceScaleFactor:1,mobile:false})
 await cdp('Page.navigate',{url:base+'/reader/'})
 await until(()=>run("!document.querySelector('#reading-pane').hidden"),'reader missing')
 assert.equal(await run("document.querySelectorAll('.spread .leaf').length"),1)
 await click('#next');await until(()=>run("document.querySelectorAll('.spread .leaf .template-pictures img').length===2"),'two author illustrations did not load')
 assert.equal(await run("document.querySelectorAll('.spread .leaf').length"),2)
 assert.equal(await run("getComputedStyle(document.querySelector('.template-endpaper')).backgroundColor"),'rgb(205, 226, 208)')
 assert.match(await run("document.querySelector('.template-title').textContent"),/星星.*年龄：8岁.*探险家/)
 assert.equal(await run("document.querySelector('.template-title').textContent.includes('</script>')"),true)
 await click('.spread .leaf[data-position="2"]');assert.match(await run("document.querySelector('#page-name').textContent"),/第 3 页/)
 await click('#next');assert.match(await run("document.querySelector('#page-name').textContent"),/第 4 页/)
 await click('#recording-mode');await click('#next');assert.match(await run("document.querySelector('#page-name').textContent"),/第 5 页/)
 await click('#reading-mode');await jump(14);assert.equal(await run("document.querySelectorAll('.spread .leaf').length"),2)
 assert.match(await run("document.querySelector('.template-dedication').textContent"),/送给每个小伙伴/)
 await click('#next');assert.equal(await run("document.querySelectorAll('.spread .leaf').length"),1)
 assert.match(await run("document.querySelector('.template-back').textContent"),/一起走进森林吧/)
 await run("window.print=()=>{window.testPrintReady=true};true");await click('#export-book')
 await until(()=>run("window.testPrintReady===true"),'PDF preparation did not finish')
 assert.equal(await run("document.querySelectorAll('#print-book .print-sheet').length"),16)
 assert.equal(await run("document.querySelectorAll('#print-book .print-template').length"),4)
 assert.equal(await run("document.querySelectorAll('#print-book .template-title img').length"),2)
 const pdf=await cdp('Page.printToPDF',{preferCSSPageSize:true,printBackground:true})
 const pdfFile=path.join(temp,'fixed16.pdf');fs.writeFileSync(pdfFile,Buffer.from(pdf.data,'base64'))
 const info=execFileSync('pdfinfo',[pdfFile],{encoding:'utf8'})
 assert.match(info,/Pages:\s+16\b/)
 await run("window.dispatchEvent(new Event('afterprint'));true")
 await cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true})
 await jump(2);assert.equal(await run("document.querySelectorAll('.spread .leaf').length"),1);assert.equal(await run("document.documentElement.scrollWidth<=390"),true)
 console.log('PASS: actual student reader desktop spreads/individual recording focus, special template pages, two illustrations, physical 16-page PDF, mobile single pages')
 // Now exercise standalone offline file (no network requests after navigation).
 await cdp('Emulation.setDeviceMetricsOverride',{width:1280,height:840,deviceScaleFactor:1,mobile:false})
 await cdp('Page.navigate',{url:pathToFileURL(file).href})
 await until(()=>run("document.querySelector('#book-title')?.textContent==='探险故事'"),'offline file did not render')
 network.length=0
 assert.equal(await run("document.querySelectorAll('#spread-shell .surface').length"),1)
 assert.equal(await run("document.querySelector('#narration').paused"),true)
 await click('#next-page')
 assert.equal(await run("document.querySelectorAll('#spread-shell .surface').length"),2)
 assert.equal(await run("document.querySelectorAll('.template-pictures img').length"),2)
 assert.match(await run("document.querySelector('.template-body.title').textContent"),/星星/)
 await click('#spread-shell [data-position="2"]');assert.match(await run("document.querySelector('#page-number').textContent"),/第 3 页/)
 await click('#next-page');assert.match(await run("document.querySelector('#page-number').textContent"),/第 4 页/)
 await click('#previous-page');assert.match(await run("document.querySelector('#page-number').textContent"),/第 3 页/)
 await cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true})
 await jump(2);assert.equal(await run("document.querySelectorAll('#spread-shell .surface').length"),1)
 assert.equal(await run("document.documentElement.scrollWidth<=390"),true)
 await cdp('Emulation.setDeviceMetricsOverride',{width:1280,height:840,deviceScaleFactor:1,mobile:false})
 await run("window.visited=[];new MutationObserver(()=>{let p=Number(document.querySelector('#page-number').textContent.split('/')[0].trim().split(' ').at(-1));if(Number.isInteger(p)&&window.visited.at(-1)!==p)window.visited.push(p)}).observe(document.querySelector('#page-number'),{childList:true,subtree:true,characterData:true});true")
 await click('#play-all')
 await until(()=>run("document.querySelector('#reading-status').textContent.includes('故事读完')"),'continuous playback did not complete',18000)
 assert.deepEqual(await run('window.visited'),Array.from({length:16},(_,i)=>i+1))
 assert.ok(!network.some(u=>/^https?:/i.test(u)),network.join(', '))
 console.log('PASS: fixed-edition offline desktop pair/single mobile, safe text and media, full sequential audio across spreads and silent pages, zero HTTP requests')
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{ws?.close();browser?.kill();server?.close()})

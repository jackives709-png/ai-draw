const assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm')
const {spawn}=require('node:child_process')
const {pathToFileURL}=require('node:url')
const wait=ms=>new Promise(r=>setTimeout(r,ms))
async function until(fn,msg,ms=12000){const end=Date.now()+ms;while(Date.now()<end){const result=await fn();if(result)return result;await wait(80)}throw Error(msg)}
function wav(ms=700){
 const n=Math.floor(8000*ms/1000),b=Buffer.alloc(44+n*2)
 b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(8000,24);b.writeUInt32LE(16000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(n*2,40)
 return 'data:audio/wav;base64,'+b.toString('base64')
}
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+nmZsAAAAASUVORK5CYII='
const parseData=html=>JSON.parse(html.match(/<script type="application\/json" id="storybook-data">([^]*?)<\/script>/)[1])
;(async()=>{
 const {renderSharedBook}=await import('../backend/shared-book.mjs')
 const dangerous='</script><img src="https://example.invalid/attack">&\u2028\u2029'
 const token='a'.repeat(48),asset='/share/'+token+'/asset/0/'
 const sample={title:dangerous,name:'测试作者',bookFormat:'a4portrait',pages:[
  {id:0,kind:'cover',text:'封面文字',integrated:true,pic:png,audio:wav()},
  {id:1,kind:'inner',text:'第二页文字',layout:'top',pic:png,audio:''},
  {id:2,kind:'back',text:'最后一页',pic:png,audio:wav()}
 ]}
 const html=renderSharedBook(sample),data=parseData(html)
 assert.equal(data.title,dangerous);assert.equal(data.ratio,210/297);assert.equal(data.pages[1].number,1)
 assert.equal(data.pages[0].pic,png);assert.equal(data.pages[0].audio,sample.pages[0].audio);assert.equal(data.pages[0].integrated,true)
 assert.ok(!html.includes(dangerous));assert.ok(!html.includes('https://example.invalid/attack')||html.includes('\\u003cimg'))
 assert.ok(!html.includes('src="https://example.invalid/attack"'));assert.equal(data.name,'测试作者')
 assert.match(html,/connect-src 'none'/);assert.match(html,/media-src data:/);assert.match(html,/noindex,nofollow/)
 const script=html.match(/<\/script><script>([^]*?)<\/script>/)[1];new vm.Script(script)
 const linked={title:'链接',pages:[{kind:'cover',pic:asset+'image',audio:asset+'audio'},{pic:'https://example.invalid/a.png',audio:'javascript:alert(1)'},{pic:asset+'audio',audio:asset+'image'},{pic:'/share/'+token+'/asset/../image',audio:'data:text/html;base64,AAAA'}]}
 const l=parseData(renderSharedBook(linked,{shared:true})).pages
 assert.equal(l[0].pic,asset+'image');assert.equal(l[0].audio,asset+'audio')
 assert.ok(l.slice(1).every(p=>p.pic===''&&p.audio===''))
 assert.ok(parseData(renderSharedBook(linked)).pages.every(p=>!p.pic&&!p.audio))
 assert.match(renderSharedBook(linked,{shared:true}),/media-src 'self' data:/)
 assert.equal(parseData(renderSharedBook({bookFormat:'__proto__',pages:[]})).ratio,1)
 console.log('PASS: safe HTML escape, script syntax, strict media allowlist, offline/linked separation and snapshot format')
 const edge=process.env.EDGE_PATH||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
 if(!fs.existsSync(edge)){console.log('SKIP: Edge not available for standalone UI playback test');return}
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'shared-book-renderer-')),file=path.join(temp,'storybook.html')
 fs.writeFileSync(file,html,'utf8')
 const profile=path.join(temp,'edge'),browser=spawn(edge,['--headless=new','--disable-gpu','--no-first-run','--disable-background-networking','--disable-extensions','--remote-debugging-port=0','--remote-allow-origins=*','--user-data-dir='+profile,pathToFileURL(file).href],{stdio:'ignore',windowsHide:true})
 let ws
 try{
  const port=await until(()=>{try{return Number(fs.readFileSync(path.join(profile,'DevToolsActivePort'),'utf8').split(/\r?\n/)[0])}catch{return false}},'Edge did not start')
  const tabs=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json()
  const tab=tabs.find(t=>t.type==='page');assert.ok(tab)
  ws=new WebSocket(tab.webSocketDebuggerUrl);await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true})})
  let id=0;const pending=new Map(),network=[]
  ws.addEventListener('message',event=>{const m=JSON.parse(event.data);if(m.method==='Network.requestWillBeSent')network.push(m.params.request.url);if(m.id&&pending.has(m.id)){const {resolve,reject}=pending.get(m.id);pending.delete(m.id);m.error?reject(Error(m.error.message)):resolve(m.result)}})
  const cdp=(method,params={})=>new Promise((resolve,reject)=>{const n=++id;pending.set(n,{resolve,reject});ws.send(JSON.stringify({id:n,method,params}))})
  const run=async expression=>{const r=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value}
  const click=selector=>run("document.querySelector("+JSON.stringify(selector)+").click(); true")
  await cdp('Network.enable')
  await cdp('Page.navigate',{url:pathToFileURL(file).href})
  await until(()=>run("document.querySelector('#book-title')?.textContent.startsWith('</script>')"),'offline book did not render')
  assert.equal(await run("document.querySelector('#narration').paused"),true)
  assert.equal(await run("getComputedStyle(document.querySelector('#words')).display"),'none')
  assert.equal(await run("document.querySelectorAll('img').length"),1)
  assert.equal(await run("document.querySelector('#previous-page').disabled"),true)
  await click('#play-page')
  await until(()=>run("!document.querySelector('#narration').paused"),'page playback did not start')
  await click('#next-page')
  assert.equal(await run("document.querySelector('#narration').paused"),true)
  assert.match(await run("document.querySelector('#page-number').textContent"),/第 1 页/)
  assert.equal(await run("document.querySelector('#play-page').disabled"),true)
  assert.equal(await run("getComputedStyle(document.querySelector('#words')).order"),'-1')
  await run("document.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight'}));true")
  assert.match(await run("document.querySelector('#page-number').textContent"),/封底/)
  assert.equal(await run("document.querySelector('#next-page').disabled"),true)
  await click('#play-all')
  await until(()=>run("document.querySelector('#page-number').textContent.startsWith('第 1 页')"),'automatic next page did not advance')
  await until(()=>run("document.querySelector('#page-number').textContent.startsWith('封底')"),'missing audio did not auto-advance',7000)
  await until(()=>run("document.querySelector('#reading-status').textContent.includes('故事读完')"),'whole book did not finish')
  await cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true})
  assert.equal(await run("document.documentElement.scrollWidth<=390"),true)
  const rect=await run("(()=>{let r=document.querySelector('#page').getBoundingClientRect();return {width:r.width,height:r.height}})()")
  assert.ok(rect.width>0&&rect.height>0&&Math.abs(rect.width/rect.height-210/297)<.02,JSON.stringify(rect))
  assert.ok(!network.some(u=>/^https?:/i.test(u)),network.join(', '))
  console.log('PASS: real offline Edge rendering, no autoplay, manual/keyboard turns, actual silent audio sequence with missing page, finish, mobile portrait and zero HTTP requests')
 }finally{ws?.close();browser.kill()}
})().catch(e=>{console.error(e);process.exitCode=1})

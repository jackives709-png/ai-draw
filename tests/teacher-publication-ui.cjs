
const {spawn}=require('node:child_process'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const root=path.resolve(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'driver-presentation-ui-'))
const preload="import fs from 'node:fs';globalThis.fetch=async(url,opt)=>{if(String(url)!=='https://api.yunduanzaoxiang.com/v1/images/generations')throw Error('Unexpected outbound URL');return Response.json({data:[{b64_json:fs.readFileSync(process.env.TEST_IMAGE).toString('base64')}]})}"
const child=spawn(process.execPath,['--import','data:text/javascript,'+encodeURIComponent(preload),'server.mjs'],{cwd:path.join(root,'backend'),env:{...process.env,PORT:'0',CLASS_HOST:'127.0.0.1',CLASS_DATA:dir,CLASS_LOCAL_PREVIEW:'1',IMAGE_API_KEY:'synthetic-test-key',IMAGE_KEY_FILE:'',TEST_IMAGE:path.join(root,'frontend','threerview.png')},windowsHide:true})
child.stderr.pipe(process.stderr)
;(async()=>{
 const base=await new Promise((resolve,reject)=>{child.stdout.once('data',d=>resolve(d.toString().trim()));child.once('exit',code=>reject(Error('Server exited '+code)))})
 const call=async(portal,action,data={},key='')=>{const r=await fetch(base+portal+'/'+action,{method:'POST',headers:{Authorization:'Bearer '+key},body:JSON.stringify(data)});const j=await r.json();assert.ok(!j.error,j.error);return j}
 const tk=(await call('teacher','setup',{login:'teacher',password:'test-only-123'})).key
 await call('teacher','create',{login:'student',password:'test-only-456',name:'小作者甲'},tk);require('./legacy-book-fixture.cjs')(dir,'student')
 await call('teacher','create',{login:'student2',password:'test-only-789',name:'小作者乙'},tk)
 const sk=(await call('student','login',{login:'student',password:'test-only-456'})).key
 const T=(a,d={})=>call('teacher',a,d,tk),S=(a,d={})=>call('student',a,d,sk)
 const open=async n=>{await T('activate-step',{lesson:n,stepId:1});await T('classroom-control',{practiceOpen:true})}
 await open(3)
 for(const slotId of [1,2]){
  const p={lesson:3,stepId:1,slot:slotId,prompt:'衣服'+slotId,refs:[],useHero:false,approved:true}
  const g=await S('step-generate',p)
  await S('step-submit',{...p,selected:g.stepWork['3:1:slot:'+slotId].selected})
 }
 const edge=process.env.EDGE_PATH||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
 const browser=spawn(edge,['--headless=new','--disable-gpu','--no-first-run','--disable-extensions','--disable-sync','--disable-background-networking','--remote-debugging-port=19237','--remote-debugging-address=127.0.0.1','--remote-allow-origins=*','--user-data-dir='+path.join(dir,'edge'),'about:blank'],{stdio:'ignore',windowsHide:true})
 let ws
 try{
  const pause=ms=>new Promise(r=>setTimeout(r,ms))
  const until=async(fn,msg)=>{for(let i=0;i<200;i++){const v=await fn();if(v)return v;await pause(60)}throw Error(msg)}
  const tabs=await until(async()=>{try{return await(await fetch('http://127.0.0.1:19237/json/list')).json()}catch{return false}},'debug browser did not start')
  ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl)
  await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true})})
  let seq=0;const pending=new Map()
  ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){const {resolve,reject}=pending.get(m.id);pending.delete(m.id);m.error?reject(Error(m.error.message)):resolve(m.result)}})
  const cdp=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}))})
  const run=async(expression)=>{const r=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value}
  const click=selector=>"(()=>{let e=document.querySelector("+JSON.stringify(selector)+");if(!e||e.disabled)throw Error('disabled or missing '+JSON.stringify(selector));e.click();return true})()"
  await cdp('Emulation.setDeviceMetricsOverride',{width:1280,height:800,deviceScaleFactor:1,mobile:false})
  await cdp('Page.navigate',{url:base+'teacher/'});await until(()=>run("!!document.querySelector('[data-act=review-current]')"),'teacher dashboard missing')
  assert.equal(await run("!!document.querySelector('[data-act=publication-open]')"),false)
  await run(click('[data-act="student-lesson:1"]'));await until(()=>run("document.querySelector('#modal').dataset.kind==='detail'"),'student detail missing')
  await run("document.querySelector('#teacher-feedback-text').value='保留点评'")
  await run(click('#modal .formal [data-act=teacher-art]'))
  await until(()=>run("!!document.querySelector('.teacher-art-viewer[open] img')?.complete&&document.querySelector('.teacher-art-viewer[open] img').naturalWidth>0"),'original image missing')
  assert.match(await run("document.querySelector('.teacher-art-viewer').innerText"),/已交作业/)
  await run(click('[data-act=teacher-art-plus]'));assert.equal(await run("document.querySelector('#teacher-art-scale').textContent"),'150%')
  await run(click('[data-act=teacher-art-next]'));assert.equal(await run("document.querySelector('#teacher-art-scale').textContent"),'适应窗口')
  await run(click('[data-act=teacher-art-close]'));await until(()=>run("!document.querySelector('.teacher-art-viewer').open"),'viewer did not close')
  assert.equal(await run("document.querySelector('#teacher-feedback-text').value"),'保留点评')
  await run(click('#modal [data-act=close]'));await until(()=>run("!document.querySelector('#modal').open"),'detail did not close');await pause(200);await run(click('[data-act=review-current]'));await until(()=>run("document.querySelector('#modal').open&&document.querySelector('#modal').dataset.kind==='review'"),'review missing')
  assert.equal(await run("document.querySelectorAll('#modal [data-act=teacher-art]').length"),2)
  await run(click('#modal [data-act=teacher-art]'));await run(click('[data-act=teacher-art-next]'));await run(click('[data-act=teacher-art-close]'));await run(click('#modal [data-act=close]'))
  await open(7)
  await S('book-meta',{lesson:7,stepId:1,innerPages:2,title:'小小探险'})
  for(const page of [0,1,2,11]){
   await S('book-page-generate',{lesson:7,stepId:1,page,text:'故事'+page,prompt:'森林'+page,refs:[],useHero:false,layout:page===11?'pure':'bottom',approved:true})
  }
  await S('book-submit',{lesson:7,stepId:1})
  await S('book-meta',{lesson:7,stepId:1,title:'不应展示的草稿标题'})
  await cdp('Page.navigate',{url:base+'teacher/'})
  await until(()=>run("!!document.querySelector('[data-act=review-current]')"),'book dashboard missing')
  await run(click('[data-act=review-current]'));await until(()=>run("document.querySelector('#modal').dataset.kind==='review'"),'book review missing')
  await run(click('[data-act="teacher-submitted-book:1"]'));await run(click('#modal .teacher-book-art-trigger'))
  assert.match(await run("document.querySelector('.teacher-art-toolbar').innerText"),/1 \/ 4/)
  await run(click('[data-act=teacher-art-next]'));await run(click('[data-act=teacher-art-close]'));await run(click('#modal [data-act=close]'))
  await open(8)
  await cdp('Page.navigate',{url:base+'teacher/'})
  await until(()=>run("!!document.querySelector('[data-act=publication-open]')"),'publication button missing')
  await run(click('[data-act=publication-open]'))
  await until(()=>run("document.querySelector('#modal').dataset.kind==='publication-list'"),'publication roster missing')
  assert.equal(await run("document.querySelectorAll('[data-act^=\"publication-start:\"]').length"),1)
  assert.match(await run("document.querySelector('#modal').innerText"),/待提交/)
  assert.match(await run("document.querySelector('#modal').innerText"),/小小探险/)
  assert.doesNotMatch(await run("document.querySelector('#modal').innerText"),/不应展示的草稿标题/)
  await run(click('[data-act="publication-start:1"]'))
  await until(()=>run("document.querySelector('#modal').dataset.kind==='publication-stage'&&document.querySelector('.publication-page img').naturalWidth>0"),'presentation page missing')
  assert.match(await run("document.querySelector('.publication-stage-header').innerText"),/小小探险/)
  assert.equal(await run("document.querySelector('[data-act=publication-prev]').disabled"),true)
  await pause(400); console.log('Fullscreen capability',await run("({enabled:document.fullscreenEnabled,active:!!document.fullscreenElement,notice:document.querySelector('#toast')?.textContent,activation:navigator.userActivation.isActive})")); if(!(await run("!!document.fullscreenElement"))){const point=await run("(()=>{const r=document.querySelector('[data-act=publication-full]').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()"); await cdp('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...point});await cdp('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...point});await pause(500)}; console.log('Native fullscreen active:',await run("!!document.fullscreenElement")); if(!(await run("!!document.fullscreenElement"))) assert.match(await run("document.querySelector('[data-act=publication-full]').textContent"),/F11/)
  const geometry=await run("(()=>{const d=document.querySelector('.publication-page').getBoundingClientRect(),p=document.querySelector('.publication-page .page-visual').getBoundingClientRect();return {width:p.width,height:p.height,available:d.height,fit:p.height<=d.height+2}})()")
  assert.ok(geometry.width>350&&geometry.fit,JSON.stringify(geometry))
  for(let i=0;i<3;i++)await run(click('[data-act=publication-next]'))
  assert.equal(await run("document.querySelector('[data-act=publication-next]').disabled"),true)
  assert.match(await run("document.querySelector('.publication-nav').innerText"),/封底/)
  await run(click('[data-act=publication-back]'));await until(()=>run("document.querySelector('#modal').dataset.kind==='publication-list'"),'cannot return to roster')
  assert.equal(await run("!!document.querySelector('[data-act=\"publication-start:1\"]')"),true)
  await until(()=>run("!document.fullscreenElement"),'browser full screen did not exit')
  console.log('PASS: teacher original artist images; same-student navigation and zoom; preserved feedback; review slots; submitted snapshot only; unfinished roster; presentation fit, navigation and return')
 }finally{ws?.close();browser.kill()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>child.kill())

const {spawn}=require('node:child_process'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const root=path.resolve(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'driver-new-course-ui-'))
const preload="import fs from 'node:fs';globalThis.fetch=async(url,opt)=>{if(String(url)!=='https://api.yunduanzaoxiang.com/v1/images/generations')throw Error('Unexpected outbound URL');const req=JSON.parse(opt.body);await new Promise(r=>setTimeout(r,req.prompt.includes('慢任务')?6500:req.prompt.includes('快任务')?3000:60));return Response.json({data:[{b64_json:fs.readFileSync(process.env.TEST_IMAGE).toString('base64')}]})}"
const child=spawn(process.execPath,['--import','data:text/javascript,'+encodeURIComponent(preload),'server.mjs'],{cwd:path.join(root,'backend'),env:{...process.env,PORT:'0',CLASS_HOST:'127.0.0.1',CLASS_DATA:dir,CLASS_LOCAL_PREVIEW:'1',IMAGE_API_KEY:'synthetic-test-key',IMAGE_KEY_FILE:'',BOOK_BODY_FONT_REFERENCE:path.join(root,'frontend','break3.png'),TEST_IMAGE:path.join(root,'frontend','threerview.png')},windowsHide:true})
child.stderr.pipe(process.stderr)
;(async()=>{
 const base=await new Promise((resolve,reject)=>{child.stdout.once('data',d=>resolve(d.toString().trim()));child.once('exit',code=>reject(Error('Server exited '+code)))})
 const call=async(portal,action,data={},key='')=>{const r=await fetch(base+portal+'/'+action,{method:'POST',headers:{Authorization:'Bearer '+key},body:JSON.stringify(data)});const j=await r.json();assert.ok(!j.error,j.error);return j}
 const tk=(await call('teacher','setup',{login:'teacher',password:'test-only-123'})).key;await call('teacher','create',{login:'student',password:'test-only-456',name:'测试'},tk)
 const sk=(await call('student','login',{login:'student',password:'test-only-456'})).key
 const T=(a,d={})=>call('teacher',a,d,tk),S=(a,d={})=>call('student',a,d,sk)
 const open=async n=>{await T('activate-step',{lesson:n,stepId:1});await T('classroom-control',{practiceOpen:true})}
 await open(2)
 const edge=process.env.EDGE_PATH||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
 const browser=spawn(edge,['--headless=new','--disable-gpu','--no-first-run','--disable-extensions','--disable-sync','--disable-background-networking','--remote-debugging-port=19229','--remote-debugging-address=127.0.0.1','--remote-allow-origins=*','--user-data-dir='+path.join(dir,'edge'),'about:blank'],{stdio:'ignore',windowsHide:true})
 let ws
 try{
  const pause=ms=>new Promise(r=>setTimeout(r,ms))
  const until=async(fn,msg)=>{for(let i=0;i<200;i++){const v=await fn();if(v)return v;await pause(60)}throw Error(msg)}
  const tabs=await until(async()=>{try{return await(await fetch('http://127.0.0.1:19229/json/list')).json()}catch{return false}},'debug browser did not start')
  ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl)
  await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true})})
  let seq=0;const pending=new Map()
  ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){const {resolve,reject}=pending.get(m.id);pending.delete(m.id);m.error?reject(Error(m.error.message)):resolve(m.result)}})
  const cdp=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}))})
  const run=async(expression)=>{const r=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value}
  const input=(id,value)=>"(()=>{let e=document.querySelector("+JSON.stringify('#'+id)+");if(!e||e.disabled)throw Error('disabled '+e?.id);e.focus();e.value="+JSON.stringify(value)+";e.dispatchEvent(new Event('input',{bubbles:true}));return true})()"
  const click=selector=>"(()=>{let e=document.querySelector("+JSON.stringify(selector)+");if(!e||e.disabled)throw Error('disabled or missing "+JSON.stringify(selector)+"');e.click();return true})()"
  const slot=n=>click('[data-act="work-slot:'+n+'"]'),draw=click('[data-act="step-draw"]')
  const count=n=>until(async()=>{const p=await S('ping');return p.pending===n?p:false},'pending did not reach '+n)
  await cdp('Page.navigate',{url:base+'student/'});await until(()=>run("!!document.querySelector('#work-prompt')"),'student editor did not render')
  assert.equal(await run("document.querySelectorAll('[data-act^=\"work-slot:\"]').length"),4)
  await run(input('work-prompt','慢任务 第一张'));await run(draw);await count(1)
  await run(slot(2));assert.equal(await run("document.querySelector('#work-prompt').disabled"),false)
  await run(input('work-prompt','快任务 第二张'));await run(draw);await count(2)
  await run(slot(3));await run(input('work-prompt','第三张持续编辑'));await count(1)
  assert.equal(await run("document.querySelector('#work-prompt').value"),'第三张持续编辑')
  assert.equal(await run("document.activeElement.id"),'work-prompt')
  await run(input('work-prompt','第三张持续编辑，不被覆盖'));await count(0);await pause(1200)
  const state=await S('state');assert.equal(state.stepWork['2:1:slot:3'].prompt,'第三张持续编辑，不被覆盖');assert.equal(state.stepWork['2:1:slot:1'].history[0].prompt,'慢任务 第一张');assert.equal(state.stepWork['2:1:slot:2'].history[0].prompt,'快任务 第二张')
  await open(3);await until(()=>run("document.querySelectorAll('[data-act^=\"work-slot:\"]').length===2"),'teacher lesson switch failed')
  await open(6);await until(()=>run("!!document.querySelector('#book-prompt')"),'outline editor did not render')
  assert.ok(await run("document.querySelector('#book-text')!==null"))
  await open(8);await until(()=>run("!!document.querySelector('a.book-link')"),'publication view did not render')
  await cdp('Page.navigate',{url:base+'teacher/'});await until(()=>run("!!document.querySelector('[data-act=\"course-plan\"]')"),'teacher dashboard missing')
  await run(click('[data-act="course-overview"]'));assert.equal(await run("document.querySelectorAll('dialog .plan-row').length"),8)
  await run(click('[data-act="course-plan:1"]'));await until(()=>run("!!document.querySelector('[data-act=\"step-editor:1\"]')"),'teacher plan missing')
  await run(click('[data-act="step-editor:1"]'));await until(()=>run("!!document.querySelector('[name=\"teach-notes-0\"]')"),'teacher note edit missing')
  assert.equal(await run("document.querySelectorAll('[name^=\"teach-notes-\"]').length"),25)
  console.log('PASS: real browser student slots, in-flight editing, teacher-only switching, outline, reader, course overview and editable 25-slide lesson.')
 }finally{ws?.close();browser.kill()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>child.kill())

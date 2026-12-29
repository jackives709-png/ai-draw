// Simulates the upstream service and deliberately completes pages out of order.
const {spawn}=require('node:child_process'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const root=path.resolve(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'driver-concurrent-')),trace=path.join(dir,'requests.jsonl')
const preload="import fs from 'node:fs';globalThis.fetch=async(url,opt)=>{if(String(url)!=='https://api.yunduanzaoxiang.com/v1/images/generations')throw Error('Unexpected outbound URL in test');const req=JSON.parse(opt.body);fs.appendFileSync(process.env.TEST_TRACE,JSON.stringify({prompt:req.prompt,styleMatch:req.images?.[0]==='data:image/jpeg;base64,'+fs.readFileSync(process.env.BOOK_STYLE_REFERENCE).toString('base64'),fontMatch:req.images?.[0]==='data:image/png;base64,'+fs.readFileSync(process.env.BOOK_BODY_FONT_REFERENCE).toString('base64')})+'\\n');await new Promise(r=>setTimeout(r,req.prompt.includes('第一页慢')?6500:req.prompt.includes('第二页快')?2300:40));return Response.json({data:[{b64_json:fs.readFileSync(process.env.TEST_IMAGE).toString('base64')}]})}"
const child=spawn(process.execPath,['--import','data:text/javascript,'+encodeURIComponent(preload),'server.mjs'],{cwd:path.join(root,'backend'),env:{...process.env,PORT:'0',CLASS_HOST:'127.0.0.1',CLASS_DATA:dir,CLASS_LOCAL_PREVIEW:'1',IMAGE_API_KEY:'synthetic-test-key',IMAGE_KEY_FILE:'',BOOK_STYLE_REFERENCE:path.join(root,'frontend','demo-scene-1.jpg'),BOOK_BODY_FONT_REFERENCE:path.join(root,'frontend','break3.png'),TEST_TRACE:trace,TEST_IMAGE:path.join(root,'frontend','threerview.png')}})
child.stderr.pipe(process.stderr)
;(async()=>{
 const base=await new Promise((resolve,reject)=>{child.stdout.once('data',d=>resolve(d.toString().trim()));child.once('exit',code=>reject(Error('Server exited '+code)))})
 const raw=async(portal,action,data={},key='')=>{const r=await fetch(base+portal+'/'+action,{method:'POST',headers:{Authorization:'Bearer '+key},body:JSON.stringify(data)});return r.json()}
 const call=async(...args)=>{const j=await raw(...args);assert.ok(!j.error,j.error);return j}
 const teacher={login:'teacher',password:'test-only-123'},student={login:'student',password:'test-only-456',name:'测试'}
 const tk=(await call('teacher','setup',teacher)).key;await call('teacher','create',student,tk);require('./legacy-book-fixture.cjs')(dir,student.login)
 const k=(await call('student','login',student)).key
 await call('teacher','quota',{id:1,total:2},tk)
 await call('teacher','lesson',{lesson:7},tk);await call('teacher','classroom-control',{practiceOpen:true},tk)
 await call('student','book-meta',{lesson:7,stepId:1,innerPages:3,title:'并发绘本'},k)
 const edge=process.env.EDGE_PATH||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
 const profile=path.join(dir,'edge'),browser=spawn(edge,['--headless=new','--disable-gpu','--no-first-run','--disable-extensions','--disable-sync','--disable-background-networking','--remote-debugging-port=19227','--remote-debugging-address=127.0.0.1','--remote-allow-origins=*','--user-data-dir='+profile,'about:blank'],{stdio:'ignore',windowsHide:true})
 let ws
 try{
  const pause=ms=>new Promise(r=>setTimeout(r,ms))
  const until=async(fn,msg)=>{for(let i=0;i<180;i++){const v=await fn();if(v)return v;await pause(50)}throw Error(msg)}
  const tabs=await until(async()=>{try{return await(await fetch('http://127.0.0.1:19227/json/list')).json()}catch{return false}},'debug browser did not start')
  ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl)
  await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true})})
  let seq=0;const pending=new Map()
  ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){const {resolve,reject}=pending.get(m.id);pending.delete(m.id);m.error?reject(Error(m.error.message)):resolve(m.result)}})
  const cdp=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}))})
  const run=async(expression)=>{const r=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value}
  await cdp('Page.navigate',{url:base+'student/'})
  await until(()=>run("!!document.querySelector('#book-prompt')"),'student editor did not render')
  const input=(id,value)=>"(()=>{let e=document.querySelector("+JSON.stringify('#'+id)+");if(!e||e.disabled)throw Error('disabled '+e?.id);e.focus();e.value="+JSON.stringify(value)+";e.dispatchEvent(new Event('input',{bubbles:true}));return true})()"
  const click=selector=>"(()=>{let e=document.querySelector("+JSON.stringify(selector)+");if(!e||e.disabled)throw Error('disabled or missing '+JSON.stringify("+JSON.stringify(selector)+"));e.click();return true})()"
  const page=i=>click('[data-act="book-page:'+i+'"]'),draw=click('[data-act="book-draw"]')
  const count=async n=>until(async()=>{const p=await call('student','ping',{},k);return p.pending===n?p:false},'pending did not reach '+n)
  await run(input('book-text','第一页原文'));await run(input('book-prompt','第一页慢'));await run(draw)
  await count(1)
  await run(page(2));assert.equal(await run("document.querySelector('#book-prompt').disabled"),false)
  await run(input('book-text','第二页原文'));await run(input('book-prompt','第二页快'));await run(draw)
  await count(2)
  await run(page(3));await run(input('book-text','第三页持续编辑'))
  await count(1)
  assert.equal(await run("document.querySelector('#book-text').value"),'第三页持续编辑')
  assert.equal(await run("document.activeElement.id"),'book-text','other page completion must not steal focus')
  await run(input('book-text','第三页持续编辑，不被覆盖'))
  await count(0);await pause(850)
  const state=await call('student','state',{},k)
  assert.equal(state.pages[1].results[0].generatedText,'第一页原文')
  assert.equal(state.pages[2].results[0].generatedText,'第二页原文')
  assert.equal(state.pages[3].text,'第三页持续编辑，不被覆盖')
  assert.equal(state.used,2);assert.ok(fs.readFileSync(trace,'utf8').trim().split('\n').map(JSON.parse).every(r=>!r.styleMatch&&r.fontMatch))
  assert.equal(await run("document.querySelector('#book-text').value"),'第三页持续编辑，不被覆盖')
  assert.equal(await run("document.querySelectorAll('.book-job-badge:not([hidden])').length"),0)
  assert.ok(await run("document.querySelector('.book-field .between').textContent.includes('0/5') && document.querySelector('.book-field .between').textContent.includes('字体已锁定')"))
  await run(page(0));assert.ok(await run("document.querySelector('.book-field .between').textContent.includes('0/6') && !document.querySelector('.book-field .between').textContent.includes('字体已锁定')"))
  console.log('PASS: actual student browser page 1 -> 2 -> 3, parallel requests, focus and unsaved text remain intact, correct results and status badges')
 }finally{ws?.close();browser.kill()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>child.kill())

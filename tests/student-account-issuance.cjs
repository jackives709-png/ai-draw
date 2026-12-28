// Account issuance regression. Isolated DB, no image service or actual student data.
const {spawn}=require('node:child_process'), assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {DatabaseSync}=require('node:sqlite')
const root=path.resolve(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'driver-account-'))
const child=spawn(process.execPath,['server.mjs'],{cwd:path.join(root,'backend'),env:{...process.env,PORT:'0',CLASS_HOST:'127.0.0.1',CLASS_DATA:dir,CLASS_LOCAL_PREVIEW:'1',IMAGE_API_KEY:'',IMAGE_KEY_FILE:''},windowsHide:true})
child.stderr.pipe(process.stderr)
;(async()=>{
 const base=await new Promise((resolve,reject)=>{child.stdout.once('data',d=>resolve(d.toString().trim()));child.once('exit',code=>reject(Error('Server exited '+code)))})
 const raw=async(portal,action,data={},key='')=>{const r=await fetch(base+portal+'/'+action,{method:'POST',headers:{Authorization:'Bearer '+key},body:JSON.stringify(data)});return r.json()}
 const call=async(...a)=>{const r=await raw(...a);assert.ok(!r.error,r.error);return r}
 const tk=(await call('teacher','setup',{login:'teacher',password:'test-only-123'})).key
 const T=(a,d={})=>call('teacher',a,d,tk)
 assert.ok((await raw('teacher','issue-student',{name:'不应创建'})).error)
 let state=await T('issue-student',{name:'甲'})
 const account=state.issuedAccount
 assert.match(account.login,/^[1-9][0-9]{5}$/);assert.match(account.password,/^[A-Za-z2-9]{12}$/);assert.equal(account.name,'甲')
 const sk=(await call('student','login',{login:account.login,password:account.password})).key;assert.ok(sk)
 const studentBefore=await call('student','state',{},sk)
 assert.ok((await raw('student','rename-student',{id:studentBefore.id,login:'forbidden'},sk)).error)

 assert.ok((await raw('student','issue-student',{name:'不应创建'},sk)).error)
 assert.ok(!(await T('state')).issuedAccount)
 let next=(await T('issue-student',{name:'乙',login:'chosen_user'})).issuedAccount
 assert.equal(next.login,'chosen_user');assert.notEqual(next.password,account.password)
 assert.ok((await raw('teacher','issue-student',{name:'重复',login:'chosen_user'},tk)).error)
 const manual=(await T('issue-student',{name:'丙',login:'manual_user',password:'test-password-987'})).issuedAccount
 assert.equal(manual.password,'test-password-987')
 const db=new DatabaseSync(path.join(dir,'accounts.db'),{readOnly:true})
 const row=db.prepare('SELECT salt,digest,state FROM users WHERE login=?').get(account.login)
 assert.ok(row.salt&&row.digest.length===64);assert.ok(!JSON.stringify(row).includes(account.password));db.close()
 assert.ok((await raw('teacher','issue-student',{name:''},tk)).error)
 const preview=(await call('teacher','local-preview',{classId:1})).key
 assert.ok((await call('teacher','issue-student',{name:'丁'},preview)).issuedAccount.password)
 const edge=process.env.EDGE_PATH||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
 const browser=spawn(edge,['--headless=new','--disable-gpu','--no-first-run','--disable-extensions','--disable-sync','--disable-background-networking','--remote-debugging-port=19231','--remote-debugging-address=127.0.0.1','--remote-allow-origins=*','--user-data-dir='+path.join(dir,'edge'),'about:blank'],{stdio:'ignore',windowsHide:true})
 let ws
 try{
  const pause=ms=>new Promise(r=>setTimeout(r,ms))
  const until=async(fn,msg)=>{for(let i=0;i<150;i++){const v=await fn();if(v)return v;await pause(60)}throw Error(msg)}
  const tabs=await until(async()=>{try{return await(await fetch('http://127.0.0.1:19231/json/list')).json()}catch{return false}},'browser did not start')
  ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl)
  await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true})})
  let seq=0;const pending=new Map()
  ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){const {resolve,reject}=pending.get(m.id);pending.delete(m.id);m.error?reject(Error(m.error.message)):resolve(m.result)}})
  const cdp=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}))})
  const run=async(expression)=>{const r=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value}
  await cdp('Page.navigate',{url:base+'teacher/'})
  await until(()=>run("!!document.querySelector('[data-act=\"class-settings\"]')"),'teacher not loaded')
  await run("document.querySelector('[data-act=\"class-settings\"]').click()")
  await run("document.querySelector('[data-act=\"new\"]').click()")
  await until(()=>run("!!document.querySelector('#quick-student')"),'creation form missing')
  await run("document.querySelector('#quick-student [name=name]').value='测试学生';document.querySelector('#quick-student').requestSubmit()")
  await until(()=>run("!!document.querySelector('#message')"),'credential receipt missing')
  assert.ok(await run("/账号：[1-9][0-9]{5}/.test(document.querySelector('#message').value)&&document.querySelector('#message').value.includes('密码：')"))
  assert.ok(await run("!!document.querySelector('[data-act=\"clipboard\"]')"))
  await run("document.querySelector('dialog [data-act=\"close\"]').click()")
  await until(()=>run("!document.querySelector('#message')"),'receipt was not cleared after closing')
  await run("document.querySelector('[data-act=\"student-lesson:"+studentBefore.id+"\"]').click()")
  await until(()=>run("!!document.querySelector('[data-act^=\"rename-student:\"]')"),'student account edit missing')
  await run("document.querySelector('[data-act^=\"rename-student:\"]').click()")
  await until(()=>run("!!document.querySelector('#rename-student-form')"),'rename form missing')
  await run("document.querySelector('#rename-student-form [name=login]').value='lele';document.querySelector('#rename-student-form').requestSubmit()")
  await until(()=>run("document.querySelector('dialog').textContent.includes('登录账号：lele')"),'new username not displayed')
  assert.equal((await T('state')).students.find(x=>x.id===studentBefore.id).login,'lele')
  const preserved=await call('student','state',{},sk);assert.equal(preserved.id,studentBefore.id);assert.equal(preserved.used,studentBefore.used);assert.equal(preserved.title,studentBefore.title)
  assert.ok((await raw('student','login',{login:account.login,password:account.password})).error)
  assert.ok((await raw('teacher','rename-student',{id:studentBefore.id,login:'chosen_user'},tk)).error)
  assert.ok((await raw('teacher','rename-student',{id:-1,login:'forbidden'},tk)).error)
  account.login='lele'

  await cdp('Page.navigate',{url:base+'student/?login=1&fresh=1'})
  await until(()=>run("!!document.querySelector('#auth [name=login]')"),'fresh formal student did not show login')
  assert.equal(await run("new URLSearchParams(location.search).get('fresh')"),null)
  await run("document.querySelector('#auth [name=login]').value="+JSON.stringify(account.login)+";document.querySelector('#auth [name=password]').value="+JSON.stringify(account.password)+";document.querySelector('#auth').requestSubmit()")
  await until(()=>run("!!document.querySelector('[data-act=\"profile\"]')"),'issued credential did not enter formal student')
  assert.ok(await run("!sessionStorage.getItem('studentFormalSession')"))
  await run("document.querySelector('[data-act=\"profile\"]').click()")
  assert.ok(await run("!!document.querySelector('[data-act=\"logout\"]')"))
  assert.ok((await raw('student','change-login',{login:'wrong',currentPassword:'bad-pass'},sk)).error)
  assert.ok((await raw('student','change-login',{login:'chosen_user',currentPassword:account.password},sk)).error)
  await run("document.querySelector('[data-act=\"change-credentials\"]').click()")
  await until(()=>run("!!document.querySelector('#student-credentials-form')"),'self-rename form missing')
  await run("document.querySelector('#student-credentials-form [name=login]').value='lele2';document.querySelector('#student-credentials-form [name=currentPassword]').value="+JSON.stringify(account.password)+";document.querySelector('#student-credentials-form').requestSubmit()")
  await until(()=>run("document.querySelector('dialog').textContent.includes('当前登录账号：lele2')"),'self-rename receipt missing')
  const selfRenamed=await call('student','state',{},sk);assert.equal(selfRenamed.login,'lele2');assert.equal(selfRenamed.id,studentBefore.id);assert.equal(selfRenamed.used,studentBefore.used)
  assert.equal((await T('state')).students.find(x=>x.id===studentBefore.id).login,'lele2')
  assert.ok((await raw('student','login',{login:'lele',password:account.password})).error)
  assert.ok((await call('student','login',{login:'lele2',password:account.password})).key)

  await run("document.querySelector('[data-act=\"logout\"]').click()")
  await until(()=>run("!!document.querySelector('#auth [name=login]')"),'logout did not return to formal login page')
  await cdp('Page.navigate',{url:base+'reader/?login=1&fresh=1'})
  await until(()=>run("!!document.querySelector('#login-name')&&!document.querySelector('#login-pane').hidden"),'formal reader did not retain login mode')

 }finally{ws?.close();browser.kill()}
 for(let n=0;n<3;n++)await T('issue-student',{name:'追加'+n})
 assert.ok((await raw('teacher','issue-student',{name:'超额'},tk)).error)
 console.log('PASS: short automatic and custom accounts, teacher rename, old login invalid, retained data/session, login, teacher authorization, hash-only storage, one-time receipt, local preview, actual teacher browser flow and 8-student limit')
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>child.kill())

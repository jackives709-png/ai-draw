// Actual browser close/reopen, both roles and student password dialog.
const {spawn}=require('node:child_process'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const root=path.resolve(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'driver-session-ui-'))
const child=spawn(process.execPath,['server.mjs'],{cwd:path.join(root,'backend'),env:{...process.env,PORT:'0',CLASS_HOST:'127.0.0.1',CLASS_DATA:dir,CLASS_LOCAL_PREVIEW:'0',IMAGE_API_KEY:'',IMAGE_KEY_FILE:''},windowsHide:true})
child.stderr.pipe(process.stderr)
let browser,ws,seq=0,waiters=new Map()
const pause=ms=>new Promise(r=>setTimeout(r,ms))
const until=async(fn,msg)=>{for(let i=0;i<250;i++){try{const v=await fn();if(v)return v}catch{}await pause(50)}throw Error(msg)}
const edge=process.env.EDGE_PATH||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
const cdp=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;waiters.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}))})
const run=async expression=>{const r=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value}
async function openBrowser(){
 browser=spawn(edge,['--headless=new','--disable-gpu','--no-first-run','--disable-extensions','--disable-sync','--disable-background-networking','--remote-debugging-port=19234','--remote-debugging-address=127.0.0.1','--remote-allow-origins=*','--user-data-dir='+path.join(dir,'edge'),'about:blank'],{stdio:'ignore',windowsHide:true})
 const list=await until(async()=>await(await fetch('http://127.0.0.1:19234/json/list')).json(),'browser did not start')
 ws=new WebSocket(list.find(t=>t.type==='page').webSocketDebuggerUrl)
 await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true})})
 ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id&&waiters.has(m.id)){const {resolve,reject}=waiters.get(m.id);waiters.delete(m.id);m.error?reject(Error(m.error.message)):resolve(m.result)}})
}
async function closeBrowser(){
 if(!browser||browser.exitCode!==null)return
 const closed=new Promise(resolve=>browser.once('exit',resolve))
 // Graceful shutdown flushes real persistent cookies to the browser profile.
 await Promise.race([cdp('Browser.close').catch(()=>{}),pause(1000)])
 await Promise.race([closed,pause(3000)]);if(browser.exitCode===null){browser.kill();await closed};ws?.close();waiters.clear();await pause(500)
}
;(async()=>{
 const base=await new Promise((resolve,reject)=>{child.stdout.once('data',d=>resolve(d.toString().trim()));child.once('exit',code=>reject(Error('server exited '+code)))})
 const teacher={login:'teacher',password:'test-only-123'}
 const api=async(p,a,d={},k='')=>{const r=await fetch(base+p+'/'+a,{method:'POST',headers:{Authorization:'Bearer '+k},body:JSON.stringify(d)});const j=await r.json();assert.ok(!j.error,j.error);return j}
 const tk=(await api('teacher','setup',teacher)).key
 const acct=(await api('teacher','issue-student',{name:'测试学生'},tk)).issuedAccount
 const nav=async p=>{await cdp('Page.navigate',{url:base+p});await pause(300)}
 const login=async(login,password)=>{await until(()=>run("!!document.querySelector('#auth [name=login]')"),'login form missing');await run("document.querySelector('#auth [name=login]').value="+JSON.stringify(login)+";document.querySelector('#auth [name=password]').value="+JSON.stringify(password)+";document.querySelector('#auth').requestSubmit()")}
 const teacherReady=()=>until(()=>run("!!document.querySelector('[data-act=\"class-settings\"]')"),'teacher did not restore')
 const pupilReady=()=>until(()=>run("!!document.querySelector('[data-act=\"profile\"]')"),'student did not restore')
 await openBrowser();await nav('teacher/');await login(teacher.login,teacher.password);await teacherReady()
 await nav('student/');await login(acct.login,acct.password);await pupilReady()
 assert.ok(await run("!sessionStorage.getItem('studentSession')&&!document.cookie.includes('aidriver_student_session')"))
 await closeBrowser();await openBrowser()
 await nav('teacher/');await teacherReady()
 await nav('student/');await pupilReady()
 await run("document.querySelector('[data-act=\"profile\"]').click()")
 await run("document.querySelector('[data-act=\"change-credentials\"]').click()")
 await until(()=>run("!!document.querySelector('#student-credentials-form')"),'password dialog missing')
 await run("document.querySelector('[name=currentPassword]').value="+JSON.stringify(acct.password)+";document.querySelector('#student-credentials-form [name=password]').value='new-test-pass-1';document.querySelector('#student-credentials-form [name=confirm]').value='new-test-pass-1';document.querySelector('#student-credentials-form').requestSubmit()")
 await until(()=>run("!!document.querySelector('#auth [name=login]')"),'password change did not sign out')
 await login(acct.login,'new-test-pass-1');await pupilReady()
 await nav('teacher/');await teacherReady()
 await nav('student/');await pupilReady();await run("document.querySelector('[data-act=\"profile\"]').click()");await run("document.querySelector('[data-act=\"logout\"]').click()")
 await until(()=>run("!!document.querySelector('#auth [name=login]')"),'student logout did not clear persistent cookie')
 await nav('teacher/');await teacherReady()
 console.log('PASS: actual Edge closed and restarted, teacher and student restored, self-change UI re-login and independent logout')
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await closeBrowser();child.kill()})

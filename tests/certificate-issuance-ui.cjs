
const {spawn}=require('node:child_process'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const root=path.resolve(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'driver-certificates-ui-'))
const pause=ms=>new Promise(r=>setTimeout(r,ms))
const until=async(fn,msg)=>{for(let i=0;i<220;i++){const v=await fn();if(v)return v;await pause(70)}throw Error(msg)}
let child,base,browser,connections=[]
async function start(){
 child=spawn(process.execPath,['server.mjs'],{cwd:path.join(root,'backend'),env:{...process.env,PORT:'0',CLASS_HOST:'127.0.0.1',CLASS_DATA:dir,CLASS_LOCAL_PREVIEW:'1',IMAGE_API_KEY:'',IMAGE_KEY_FILE:''},windowsHide:true})
 child.stderr.pipe(process.stderr)
 base=await new Promise((resolve,reject)=>{child.stdout.once('data',d=>resolve(d.toString().trim()));child.once('exit',code=>reject(Error('Server exited '+code)))})
}
async function stop(){if(child&&child.exitCode===null){const done=new Promise(r=>child.once('exit',r));child.kill();await done}}
async function raw(portal,action,data={},key=''){
 const r=await fetch(base+portal+'/'+action,{method:'POST',headers:{Authorization:'Bearer '+key},body:JSON.stringify(data)})
 return {status:r.status,data:await r.json()}
}
async function call(...args){const r=await raw(...args);assert.equal(r.status,200,JSON.stringify(r.data));return r.data}
async function connect(endpoint){
 const ws=new WebSocket(endpoint);connections.push(ws)
 await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true})})
 let seq=0;const pending=new Map()
 ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){const {resolve,reject}=pending.get(m.id);pending.delete(m.id);m.error?reject(Error(m.error.message)):resolve(m.result)}})
 const cdp=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}))})
 const run=async expression=>{const r=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value}
 const click=selector=>run("(()=>{const b=document.querySelector("+JSON.stringify(selector)+");if(!b||b.disabled)throw Error('missing or disabled '+JSON.stringify(selector));b.click();return true})()")
 await cdp('Emulation.setDeviceMetricsOverride',{width:1280,height:800,deviceScaleFactor:1,mobile:false})
 return {cdp,run,click}
}
;(async()=>{
 await start()
 let tk=(await call('teacher','setup',{login:'teacher',password:'test-only-123'})).key
 const T=(a,d={})=>call('teacher',a,d,tk)
 await T('create',{login:'student1',password:'test-only-456',name:'星星'})
 await T('create',{login:'student2',password:'test-only-789',name:'乐乐'})
 const sk=(await call('student','login',{login:'student1',password:'test-only-456'})).key
 const other=(await call('student','login',{login:'student2',password:'test-only-789'})).key
 const S=(a,d={})=>call('student',a,d,sk)
 assert.equal((await S('certificate')).certificate,null)
 assert.notEqual((await raw('student','issue-certificate',{id:1,name:'伪造奖状'},sk)).status,200)
 assert.notEqual((await raw('teacher','issue-certificate',{id:1,classId:1,name:'错误课程'},tk)).status,200)
 const newClass=await T('create-class',{name:'另一班'})
 const foreignClass=newClass.classId
 await T('activate-step',{classId:foreignClass,lesson:8,stepId:1})
 assert.notEqual((await raw('teacher','issue-certificate',{id:1,classId:foreignClass,name:'跨班错误'},tk)).status,200)
 await T('activate-step',{classId:1,lesson:8,stepId:1});await T('classroom-control',{classId:1,practiceOpen:true})
 const edge=process.env.EDGE_PATH||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
 browser=spawn(edge,['--headless=new','--disable-gpu','--no-first-run','--disable-extensions','--disable-sync','--disable-background-networking','--remote-debugging-port=19239','--remote-debugging-address=127.0.0.1','--remote-allow-origins=*','--user-data-dir='+path.join(dir,'edge'),'about:blank'],{stdio:'ignore',windowsHide:true})
 const tabs=await until(async()=>{try{return await(await fetch('http://127.0.0.1:19239/json/list')).json()}catch{return false}},'debug browser did not start')
 const teacher=await connect(tabs.find(t=>t.type==='page').webSocketDebuggerUrl)
 const tab=await(await fetch('http://127.0.0.1:19239/json/new?about:blank',{method:'PUT'})).json()
 const student=await connect(tab.webSocketDebuggerUrl)
 await teacher.cdp('Page.navigate',{url:base+'teacher/'})
 await until(()=>teacher.run("!!document.querySelector('[data-act=publication-open]')"),'teacher dashboard missing')
 await student.cdp('Page.navigate',{url:base+'student/?student=1'})
 await until(()=>student.run("!!document.querySelector('[data-act=profile]')"),'student dashboard missing')
 await student.click('[data-act=profile]')
 assert.match(await student.run("document.querySelector('#student-certificate-profile').innerText"),/待发放/)
 assert.equal(await student.run("!!document.querySelector('[data-act=student-certificate]')"),false)
 await teacher.cdp('Page.bringToFront');await teacher.click('[data-act=publication-open]')
 await until(()=>teacher.run("document.querySelector('#modal').dataset.kind==='publication-list'"),'publication roster missing')
 assert.equal(await teacher.run("document.querySelectorAll('[data-act^=\"publication-award:\"]').length"),2)
 await teacher.click('[data-act="publication-award:1"]')
 await until(()=>teacher.run("document.querySelector('#teacher-certificate-canvas')?.width===1451"),'award image did not load').catch(async e=>{console.error(await teacher.run("({kind:document.querySelector('#modal').dataset.kind,heading:document.querySelector('#modal h2')?.textContent,canvas:document.querySelector('#teacher-certificate-canvas')?.width,error:document.querySelector('#certificate-award-error')?.textContent,toast:document.querySelector('#toast')?.textContent})"));throw e})
 assert.equal(await teacher.run("document.querySelector('#certificate-name').value"),'星星')
 assert.ok(await teacher.run("document.querySelectorAll('.certificate-confetti').length>0"))
 // Opening a preview must never grant a certificate.
 assert.equal((await S('certificate')).certificate,null)
 // Verify a teacher can correct the displayed name before issuance.
 await teacher.run("(()=>{const n=document.querySelector('#certificate-name');n.value='星光小作者';n.dispatchEvent(new Event('input',{bubbles:true}));return true})()")
 await until(()=>teacher.run("!document.querySelector('[data-act=award-confirm]').disabled"),'award preview not ready');await teacher.click('[data-act=award-confirm]')
 await until(async()=>{const r=await S('certificate');return r.certificate?.name==='星光小作者'?r.certificate:false},'award was not recorded')
 const issued=(await S('certificate')).certificate
 assert.equal((await call('student','certificate',{},other)).certificate,null)
 await until(()=>teacher.run("document.querySelector('.certificate-state')?.textContent.includes('已发放')"),'teacher confirmation missing')
 await student.cdp('Page.bringToFront');await until(()=>student.run("document.querySelector('#student-certificate-profile')?.innerText.includes('星光小作者')"),'student did not receive award while remaining on profile')
 await student.click('[data-act=student-certificate]')
 await until(()=>student.run("document.querySelector('#student-certificate-canvas')?.width===1451"),'student award missing')
 assert.match(await student.run("document.querySelector('#modal').innerText"),/星光小作者/)
 assert.equal(await student.run("!!document.querySelector('[data-act=download-certificate]')"),true)
 // A name is overlaid, but all pixels outside the original name space remain unchanged.
 const pixelCheck=await student.run("(async()=>{let original=new Image;original.src='/award.png';await original.decode();let c=document.createElement('canvas');c.width=original.naturalWidth;c.height=original.naturalHeight;let ct=c.getContext('2d');ct.drawImage(original,0,0);const a=ct.getImageData(0,0,c.width,c.height).data,b=document.querySelector('#student-certificate-canvas').getContext('2d').getImageData(0,0,c.width,c.height).data;let inName=0,outName=0;for(let i=0;i<a.length;i+=4){if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3]){let p=i/4,x=p%c.width,y=Math.floor(p/c.width);if(x>=420&&x<=626&&y>=320&&y<=410)inName++;else outName++}}return {inName,outName}})()")
 assert.ok(pixelCheck.inName>100&&pixelCheck.outName===0,JSON.stringify(pixelCheck))
 await teacher.cdp('Page.bringToFront');await teacher.click('[data-act=award-back]');assert.match(await teacher.run("document.querySelector('[data-act=\"publication-award:1\"]').textContent"),/查看奖状/)
 assert.match(await teacher.run("document.querySelector('[data-act=\"publication-award:2\"]').textContent"),/发放奖状/)
 const same=await T('issue-certificate',{id:1,name:issued.name,expectedIssuedAt:null})
 assert.equal(same.students.find(st=>st.id===1).certificate.issuedAt,issued.issuedAt)
 assert.notEqual((await raw('teacher','issue-certificate',{id:1,name:'错误覆盖',expectedIssuedAt:null},tk)).status,200)
 await T('issue-certificate',{id:1,name:'星星',expectedIssuedAt:issued.issuedAt})
 assert.equal((await S('certificate')).certificate.name,'星星')
 await T('activate-step',{lesson:1,stepId:1})
 assert.equal((await S('certificate')).certificate.name,'星星')
 // Closing lesson 8 never revokes the award; the durable row can be read after server restart.
 for(const ws of connections)ws.close();connections=[];browser.kill();browser=null
 await stop();await start()
 tk=(await call('teacher','login',{login:'teacher',password:'test-only-123'})).key
 const recovered=(await call('student','login',{login:'student1',password:'test-only-456'})).key
 assert.equal((await call('student','certificate',{},recovered)).certificate.name,'星星')
 assert.equal((await T('state')).students.find(st=>st.id===1).certificate.name,'星星')
 console.log('PASS: teacher preview and confetti; explicit confirmed issuance; same-class protection; own student live receipt; exact original image except name; reissue, idempotency, post-class and restart persistence.')
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{for(const ws of connections)ws.close();browser?.kill();await stop()})

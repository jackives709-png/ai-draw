// Persistent, role-scoped sessions; account mutations tested in isolated DB.
const {spawn}=require('node:child_process'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {DatabaseSync}=require('node:sqlite')
const root=path.resolve(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'driver-session-'))
let child,base
async function start(port='0'){
 child=spawn(process.execPath,['server.mjs'],{cwd:path.join(root,'backend'),env:{...process.env,PORT:String(port),CLASS_HOST:'127.0.0.1',CLASS_DATA:dir,CLASS_LOCAL_PREVIEW:'0',IMAGE_API_KEY:'',IMAGE_KEY_FILE:''},windowsHide:true})
 child.stderr.pipe(process.stderr)
 base=await new Promise((resolve,reject)=>{child.stdout.once('data',d=>resolve(d.toString().trim()));child.once('exit',code=>reject(Error('server exited '+code)))})
}
async function stop(){if(!child||child.exitCode!==null)return;await new Promise(resolve=>{child.once('exit',resolve);child.kill()})}
async function request(portal,action,data={},cookie='',key='',origin=''){
 const headers={};if(cookie)headers.Cookie=cookie;if(key)headers.Authorization='Bearer '+key;if(origin)headers.Origin=origin
 const r=await fetch(base+portal+'/'+action,{method:'POST',headers,body:JSON.stringify(data)});return {status:r.status,body:await r.json(),cookie:r.headers.get('set-cookie')||''}
}
const good=r=>{assert.equal(r.status,200,r.body.error);return r}
const cookie=r=>r.cookie.split(';')[0]
;(async()=>{
 await start()
 const teacher={login:'teacher',password:'test-only-123'}
 const tr=good(await request('teacher','setup',teacher));let tc=cookie(tr)
 assert.ok(tr.cookie.includes('Max-Age=604800')&&tr.cookie.includes('HttpOnly')&&tr.cookie.includes('SameSite=Strict'))
 const acct=good(await request('teacher','issue-student',{name:'测试学生'},tc)).body.issuedAccount
 const login={login:acct.login,password:acct.password}
 const sr=good(await request('student','login',login));let sc=cookie(sr)
 assert.ok(sr.cookie.includes('Max-Age=2592000')&&sr.cookie.includes('HttpOnly')&&sr.cookie.includes('SameSite=Strict'))
 const rr=good(await request('reader','login',login));let rc=cookie(rr)
 const other=good(await request('student','login',login));const oldOther=cookie(other)
 const state=good(await request('student','state',{},sc)).body
 assert.equal(state.name,'测试学生');assert.equal((await request('teacher','state',{},sc)).status,401)
 assert.equal((await request('student','state',{},tc)).status,401)
 assert.equal((await request('student','change-password',{currentPassword:login.password,password:'test-pass-2'},sc,'','https://untrusted.example')).status,403)
 const db=new DatabaseSync(path.join(dir,'accounts.db'),{readOnly:true});const rows=db.prepare('SELECT * FROM auth_sessions').all();assert.equal(rows.length,4);assert.ok(rows.every(r=>/^[a-f0-9]{64}$/.test(r.token_hash)));assert.ok(!JSON.stringify(rows).includes(sr.body.key));db.close()
 const port=new URL(base).port;await stop();await start(port)
 assert.equal(good(await request('student','state',{},sc)).body.id,state.id)
 good(await request('teacher','state',{},tc));good(await request('reader','state',{},rc))
 assert.ok((await request('student','change-password',{currentPassword:'wrong-password',password:'test-pass-2'},sc)).body.error)
 good(await request('student','change-password',{currentPassword:login.password,password:'test-pass-2'},sc))
 for(const [p,c] of [['student',sc],['student',oldOther],['reader',rc]])assert.equal((await request(p,'state',{},c)).status,401)
 assert.equal((await request('student','state',{},'',sr.body.key)).status,401)
 good(await request('teacher','state',{},tc))
 assert.ok((await request('student','login',login)).body.error)
 const newer=good(await request('student','login',{login:login.login,password:'test-pass-2'}));sc=cookie(newer)
 assert.equal(good(await request('student','state',{},sc)).body.used,state.used)
 const combined={login:'short-test',currentPassword:'test-pass-2',password:'test-pass-3',confirm:'test-pass-3'}
 assert.ok((await request('student','change-credentials',{...combined,confirm:'mismatch'},sc)).body.error)
 assert.equal(good(await request('student','state',{},sc)).body.login,login.login)
 assert.ok((await request('student','change-credentials',{...combined,login:teacher.login},sc)).body.error)
 assert.equal(good(await request('student','state',{},sc)).body.login,login.login)
 assert.ok(good(await request('student','change-credentials',combined,sc)).body.passwordChanged)
 assert.equal((await request('student','state',{},sc)).status,401)
 assert.ok((await request('student','login',{login:login.login,password:'test-pass-3'})).body.error)
 assert.ok((await request('student','login',{login:combined.login,password:'test-pass-2'})).body.error)
 login.login=combined.login
 sc=cookie(good(await request('student','login',{login:login.login,password:'test-pass-3'})))
 const changed=good(await request('student','state',{},sc)).body
 assert.equal(changed.id,state.id);assert.equal(changed.used,state.used);assert.equal(changed.login,combined.login)
 const reset=good(await request('teacher','reset',{id:state.id,auto:true},tc));assert.ok(reset.body.issuedAccount.password)
 assert.equal((await request('student','state',{},sc)).status,401)
 const latest=good(await request('student','login',{login:login.login,password:reset.body.issuedAccount.password}));sc=cookie(latest)
 await request('student','logout',{},sc);assert.equal((await request('student','state',{},sc)).status,401)
 const expire=good(await request('student','login',{login:login.login,password:reset.body.issuedAccount.password}));const expireCookie=cookie(expire)
 const db2=new DatabaseSync(path.join(dir,'accounts.db'));db2.prepare('UPDATE auth_sessions SET expires=? WHERE user_id=?').run(Date.now()-1,state.id);db2.close()
 assert.equal((await request('student','state',{},expireCookie)).status,401)
 good(await request('teacher','state',{},tc))
 console.log('PASS: role-scoped HttpOnly cookies, exact expiry durations, hashed tokens, restart recovery, origin protection, self-change, auto reset, revocation, quota preservation and expiry')
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>stop())

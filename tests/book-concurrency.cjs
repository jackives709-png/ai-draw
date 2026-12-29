// Simulates the upstream service and deliberately completes pages out of order.
const {spawn}=require('node:child_process'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const root=path.resolve(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'driver-concurrent-')),trace=path.join(dir,'requests.jsonl')
const preload="import fs from 'node:fs';globalThis.fetch=async(url,opt)=>{if(String(url)!=='https://api.yunduanzaoxiang.com/v1/images/generations')throw Error('Unexpected outbound URL in test');const req=JSON.parse(opt.body);fs.appendFileSync(process.env.TEST_TRACE,JSON.stringify({prompt:req.prompt,styleMatch:req.images?.[0]==='data:image/jpeg;base64,'+fs.readFileSync(process.env.BOOK_STYLE_REFERENCE).toString('base64'),fontMatch:req.images?.[0]==='data:image/png;base64,'+fs.readFileSync(process.env.BOOK_BODY_FONT_REFERENCE).toString('base64')})+'\\n');await new Promise(r=>setTimeout(r,req.prompt.includes('第一页慢')?900:req.prompt.includes('第二页快')?220:40));return Response.json({data:[{b64_json:fs.readFileSync(process.env.TEST_IMAGE).toString('base64')}]})}"
const child=spawn(process.execPath,['--import','data:text/javascript,'+encodeURIComponent(preload),'server.mjs'],{cwd:path.join(root,'backend'),env:{...process.env,PORT:'0',CLASS_HOST:'127.0.0.1',CLASS_DATA:dir,CLASS_LOCAL_PREVIEW:'0',IMAGE_API_KEY:'synthetic-test-key',IMAGE_KEY_FILE:'',BOOK_STYLE_REFERENCE:path.join(root,'frontend','demo-scene-1.jpg'),BOOK_BODY_FONT_REFERENCE:path.join(root,'frontend','break3.png'),TEST_TRACE:trace,TEST_IMAGE:path.join(root,'frontend','threerview.png')}})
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
 const payload=(page,text,prompt)=>({lesson:7,stepId:1,page,text,prompt,refs:[],useHero:false,layout:'bottom',selected:'',approved:true})
 const a=payload(1,'第一页原文','第一页慢'),b=payload(2,'第二页编辑后的原文','第二页快'),c=payload(3,'第三页草稿','第三页')
 const waitPending=async n=>{for(let i=0;i<50;i++){let p=await call('student','ping',{},k);if(p.pending===n)return p;await new Promise(r=>setTimeout(r,20))}throw Error('pending not '+n)}
 const first=call('student','book-page-generate',a,k)
 assert.deepEqual((await waitPending(1)).pendingPages,[1])
 assert.ok((await raw('student','book-page-generate',a,k)).error,'same page duplicate must be rejected')
 assert.equal((await call('student','book-page-work',b,k)).pages[2].text,b.text)
 const second=call('student','book-page-generate',b,k)
 assert.deepEqual((await waitPending(2)).pendingPages,[1,2])
 assert.ok((await raw('student','book-page-generate',c,k)).error,'reserved concurrent quota must block a third request')
 assert.equal((await call('student','book-page-work',c,k)).pages[3].text,c.text,'third page can still save during two requests')
 assert.ok((await raw('student','book-submit',{lesson:7,stepId:1},k)).error)
 const race=await Promise.race([first.then(()=>1),second.then(()=>2)]);assert.equal(race,2)
 const quick=await second;assert.equal(quick.pending,1);assert.equal(quick.pages[2].results[0].generatedText,b.text)
 const slow=await first;assert.equal(slow.pending,0);assert.deepEqual(slow.pendingPages,[])
 assert.equal(slow.used,2);assert.equal(slow.pages[1].results[0].generatedText,a.text);assert.equal(slow.pages[2].results[0].generatedText,b.text);assert.equal(slow.pages[3].text,c.text)
 assert.notEqual(slow.pages[1].pic,slow.pages[2].pic)
 const requests=fs.readFileSync(trace,'utf8').trim().split('\n').map(JSON.parse);assert.equal(requests.length,2);assert.ok(requests.every(r=>!r.styleMatch&&r.fontMatch),'each concurrent request uses only the same fixed font reference')
 console.log('PASS: parallel pages, out-of-order completion, per-page locks, cross-page edits, quota reservation, submit protection, correct images and no overwritten drafts')
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>child.kill())

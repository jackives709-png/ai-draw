// Simulated live upstream: never sends a request to the real model provider.
const {spawn}=require('node:child_process'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const root=path.resolve(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'driver-image-contract-')),trace=path.join(dir,'requests.jsonl')
const preload=`import fs from 'node:fs';globalThis.fetch=async(url,opt)=>{if(String(url)!=='https://api.yunduanzaoxiang.com/v1/images/generations')throw Error('Unexpected outbound URL in test');const req=JSON.parse(opt.body);fs.appendFileSync(${JSON.stringify(trace)},JSON.stringify({size:req.size,prompt:req.prompt,refs:req.images?.length||0,styleMatch:req.images?.some(x=>x==='data:image/jpeg;base64,'+fs.readFileSync(process.env.BOOK_STYLE_REFERENCE).toString('base64')),fontMatch:req.images?.some(x=>x==='data:image/png;base64,'+fs.readFileSync(process.env.BOOK_BODY_FONT_REFERENCE).toString('base64')),heroMatch:req.images?.[0]==='data:image/png;base64,'+fs.readFileSync(process.env.TEST_HERO).toString('base64')})+'\\n');return Response.json({data:[{b64_json:fs.readFileSync(${JSON.stringify(path.join(root,'frontend','threerview.png'))}).toString('base64')}]})}`
const child=spawn(process.execPath,['--import','data:text/javascript,'+encodeURIComponent(preload),'server.mjs'],{cwd:path.join(root,'backend'),env:{...process.env,PORT:'0',CLASS_HOST:'127.0.0.1',CLASS_DATA:dir,CLASS_LOCAL_PREVIEW:'0',IMAGE_API_KEY:'synthetic-test-key',IMAGE_KEY_FILE:'',BOOK_STYLE_REFERENCE:path.join(root,'frontend','demo-scene-1.jpg'),BOOK_BODY_FONT_REFERENCE:path.join(root,'frontend','break3.png'),TEST_HERO:path.join(root,'frontend','threerview.png')}})
child.stderr.pipe(process.stderr)
;(async()=>{
 const base=await new Promise((resolve,reject)=>{child.stdout.once('data',d=>resolve(d.toString().trim()));child.once('exit',code=>reject(Error('Server exited '+code)))})
 const call=async(portal,action,data={},key='')=>{const r=await fetch(base+portal+'/'+action,{method:'POST',headers:{Authorization:'Bearer '+key},body:JSON.stringify(data)});const j=await r.json();assert.ok(!j.error,j.error);return j}
 const teacher={login:'teacher',password:'test-only-123'},student={login:'student',password:'test-only-456',name:'测试'}
 const tk=(await call('teacher','setup',teacher)).key
 await call('teacher','create',student,tk);require('./legacy-book-fixture.cjs')(dir,student.login)
 const k=(await call('student','login',student)).key
 await call('teacher','quota',{id:1,total:10},tk)
 async function open(lesson){await call('teacher','lesson',{lesson},tk);await call('teacher','classroom-control',{practiceOpen:true},tk)}
 await call('teacher','step-save',{lesson:1,stepId:1,title:'主角创作',kind:'character',task:'创建主角',example:'',examples:[],refs:[]},tk)
 await open(1)
 const heroPayload={lesson:1,stepId:1,slot:1,prompt:'戴蓝帽的小仓鼠，圆耳短尾',refs:[],selected:'',approved:true}
 const h=await call('student','step-generate',heroPayload,k)
 await call('student','step-submit',{...heroPayload,selected:h.stepWork['1:1:slot:1'].selected},k)
 await open(6)
 await call('student','book-meta',{lesson:6,stepId:1,innerPages:1,title:'星星小兔'},k)
 await call('student','book-page-work',{lesson:6,stepId:1,page:1,text:'小仓鼠在森林里跳来跳去。'},k)
 await call('student','book-submit',{lesson:6,stepId:1},k)
 await open(7)
 const before=await call('student','state',{},k);assert.equal(before.pages[1].text,'小仓鼠在森林里跳来跳去。');assert.equal(before.pages[1].prompt,before.pages[1].text,'story plan also feeds the editable visual description')
 const payload={lesson:7,stepId:1,page:1,text:before.pages[1].text,prompt:'小仓鼠在森林中跳跃',refs:[],useHero:true,layout:'bottom',selected:'',approved:true}
 const result=await call('student','book-page-generate',payload,k)
 assert.equal(result.pages[1].integrated,true)
 assert.equal(result.pages[1].results[0].generatedText,payload.text)
 assert.equal(result.used,2)
 assert.equal(result.bodyFontLocked,true);assert.equal(result.bodyReferenceLimit,5);assert.equal(result.referenceLimit,6)
 const cover=await call('student','book-page-generate',{...payload,page:0,text:'春天的故事',prompt:'封面上的草原与小兔',layout:'cover'},k)
 assert.equal(cover.pages[0].integrated,true)
 const back=await call('student','book-page-generate',{...payload,page:11,text:'谢谢阅读',prompt:'封底的草原',layout:'pure'},k)
 assert.equal(back.pages[11].integrated,true)
 const readerKey=(await call('reader','login',student)).key
 const reading=await call('reader','state',{},readerKey)
 assert.equal(reading.pages[1].integrated,true);assert.equal(reading.pages[1].layout,undefined);assert.equal(reading.pages[1].text,payload.text)
 const formal=await call('student','book-submit',{lesson:7,stepId:1},k)
 assert.equal(formal.stepWork['7:1'].submitted.book.pages[1].integrated,true)
 assert.equal(formal.stepWork['7:1'].submitted.book.pages[1].layout,undefined)
 const blank=await call('student','book-page-generate',{...payload,text:'',prompt:'静静的树林',layout:'pure',selected:result.pages[1].selected},k)
 assert.equal(blank.pages[1].results[0].generatedText,'')
 const requests=fs.readFileSync(trace,'utf8').trim().split('\n').map(JSON.parse)
 assert.equal(requests.length,5);assert.equal(requests[0].size,'1536x1024')
 for(const word of ['正面','90度侧面','背面'])assert.ok(requests[0].prompt.includes(word))
 assert.equal(requests[1].size,'1024x1024');assert.ok(requests[1].prompt.includes(payload.text));assert.ok(requests[1].prompt.includes('直接在生成图片的像素中'));assert.equal(requests[0].refs,0);assert.equal(requests[1].refs,2);assert.ok(!requests[0].styleMatch&&!requests[1].styleMatch&&requests[1].heroMatch&&requests[1].fontMatch);assert.ok(!requests[0].fontMatch&&!requests[0].heroMatch);assert.ok(requests[1].prompt.includes("戴蓝帽的小仓鼠，圆耳短尾")&&requests[1].prompt.includes("严格保持指定物种")&&requests[1].prompt.includes("参考图 1：学生已选定的主角三视图"));assert.ok(requests[1].prompt.includes("内页唯一字体字形参考"));assert.ok(requests.slice(2).every(r=>r.refs===1&&!r.styleMatch&&r.heroMatch&&!r.fontMatch&&!r.prompt.includes("内页唯一字体字形参考")));assert.ok(requests[2].prompt.includes("封面排版规范")&&requests[3].prompt.includes("封底排版规范")&&requests[4].prompt.includes("本页不需要任何文字"));assert.ok(requests[1].prompt.includes('尊重学生指定的画风')&&requests[1].prompt.includes('不强制固定水彩'));assert.equal(result.styleLocked,false);assert.equal(result.referenceLimit,6)
 await open(6);const editedOutline=await call('student','book-page-work',{lesson:6,stepId:1,page:1,text:'新一段规划故事'},k);assert.equal(editedOutline.pages[1].prompt,'静静的树林','manual description remains after revised story plan');await open(7);const art=await fetch(base+'student/'+result.pages[1].pic.slice(1),{headers:{Authorization:'Bearer '+k}});assert.ok(art.ok)
 assert.ok(Buffer.from(await art.arrayBuffer()).equals(fs.readFileSync(path.join(root,'frontend','threerview.png'))),'generated asset must be stored unchanged')
 console.log('PASS: actual request path (mocked upstream), three-view prompt, exact story text, inherited story, one request per page, unchanged image bytes, reader and formal submission, free art style and fixed font and independent hero reference')
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>child.kill())

// Uses an isolated classroom DB and intercepts all image calls. No real accounts or AI credits.
const {spawn}=require('node:child_process'),{DatabaseSync}=require('node:sqlite'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const root=path.resolve(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'driver-fixed-book-')),trace=path.join(dir,'requests.jsonl')
const preload="import fs from 'node:fs';globalThis.fetch=async(url,opt)=>{if(String(url)!=='https://api.yunduanzaoxiang.com/v1/images/generations')throw Error('Unexpected outbound URL');let req=JSON.parse(opt.body);fs.appendFileSync(process.env.TEST_TRACE,JSON.stringify({prompt:req.prompt,images:req.images?.length||0})+'\\n');await new Promise(r=>setTimeout(r,req.prompt.includes('第一个慢任务')?650:60));return Response.json({data:[{b64_json:fs.readFileSync(process.env.TEST_IMAGE).toString('base64')}]})}"
let child,base
async function start(){
 child=spawn(process.execPath,['--import','data:text/javascript,'+encodeURIComponent(preload),'server.mjs'],{cwd:path.join(root,'backend'),env:{...process.env,PORT:'0',CLASS_HOST:'127.0.0.1',CLASS_DATA:dir,CLASS_LOCAL_PREVIEW:'0',CLASS_PUBLIC_BASE_URL:'',IMAGE_API_KEY:'synthetic-test-key',IMAGE_KEY_FILE:'',TEST_TRACE:trace,TEST_IMAGE:path.join(root,'frontend','demo-scene-1.jpg')},windowsHide:true})
 child.stderr.pipe(process.stderr)
 base=await new Promise((resolve,reject)=>{child.stdout.once('data',d=>resolve(d.toString().trim()));child.once('exit',code=>reject(Error('Server exited '+code)))})
}
async function stop(){if(child&&child.exitCode===null){const done=new Promise(r=>child.once('exit',r));child.kill();await done}}
const raw=(portal,action,data={},key='')=>fetch(base+portal+'/'+action,{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(data)})
const call=async(...args)=>{const r=await raw(...args),j=await r.json();assert.equal(r.status,200,JSON.stringify(j));return j}
const bad=async(...args)=>{const r=await raw(...args);assert.equal(r.status,400,await r.text())}
function legacyState(login,filled=false){
 const db=new DatabaseSync(path.join(dir,'accounts.db'))
 const row=db.prepare('SELECT id,state FROM users WHERE login=?').get(login),s=JSON.parse(row.state)
 for(const k of ['bookSchema','specialPageIds','pageKinds','storyIdea'])delete s[k]
 Object.assign(s,{title:'我的第一本书',innerPages:6,bodyOrder:[1,2,3,4,5,6],archivedPageIds:[7,8,9,10],pages:Array.from({length:12},()=>({text:'',pic:'',prompt:''}))})
 if(filled){s.pages[1].text='原有绘本不许改变';s.pages[1].pic='/demo-scene-1.jpg';s.pages[1].prompt='旧图描述';s.pages[11].pic='/ending2.png'}
 db.prepare('UPDATE users SET state=? WHERE id=?').run(JSON.stringify(s),row.id);db.close()
}
const tone=()=>{const b=Buffer.alloc(44+160);b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(8000,24);b.writeUInt32LE(16000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(160,40);return b}
;(async()=>{
 await start()
 const teacher={login:'teacher',password:'test-only-123'},kid={login:'newkid',password:'test-only-456',name:'小作者'},empty={login:'oldempty',password:'test-only-789',name:'老空白'},filled={login:'oldfilled',password:'test-only-000',name:'老作品'}
 let tk=(await call('teacher','setup',teacher)).key
 const T=(a,d={})=>call('teacher',a,d,tk)
 for(const who of [kid,empty,filled])await T('create',who)
 legacyState(empty.login);legacyState(filled.login,true)
 let sk=(await call('student','login',kid)).key,rk=(await call('reader','login',kid)).key
 const S=(a,d={})=>call('student',a,d,sk),R=(a,d={})=>call('reader',a,d,rk)
 const oldKey=(await call('student','login',filled)).key,emptyKey=(await call('student','login',empty)).key
 const old=await call('student','state',{},oldKey)
 assert.equal(old.bookSchema,undefined);assert.equal(old.pageOrder.length,8);assert.equal(old.pages[1].text,'原有绘本不许改变');assert.equal(old.pages[11].pic,'/ending2.png')
 assert.equal((await call('student','state',{},emptyKey)).bookSchema,16)
 const open=async n=>{await T('activate-step',{lesson:n,stepId:1});await T('classroom-control',{practiceOpen:true})}
 const before=await S('state'),body=before.bodyOrder,order=before.pageOrder,{endpaper,title,dedication}=before.specialPageIds
 assert.equal(before.bookSchema,16);assert.equal(body.length,11);assert.equal(order.length,16);assert.equal(new Set(order).size,16)
 assert.deepEqual(order.map(i=>before.pages[i].kind),['cover','endpaper','title',...Array(11).fill('inner'),'dedication','back'])
 const context=lesson=>({lesson,stepId:1})
 await open(6)
 await S('book-meta',{...context(6),storyIdea:'兔子要送回迷路的星星。',expected:{storyIdea:''}})
 await bad('student','book-meta',{...context(6),storyIdea:'意外覆盖',expected:{storyIdea:''}},sk)
 await bad('student','book-meta',{...context(6),innerPages:6},sk)
 await bad('student','book-page-edit',{...context(6),operation:'remove',page:body[0]},sk)
 await bad('student','book-page-work',{...context(6),page:title,text:'不应编辑',prompt:'不应编辑'},sk)
 await bad('student','book-submit',context(6),sk)
 await bad('student','resize-book',{innerPages:3},sk)
 await bad('student','edit',{page:body[0],field:'text',value:'旧路由覆盖'},sk)
 await bad('student','edit',{page:body[0],field:'prompt',value:'旧路由覆盖'},sk)
 await bad('student','edit',{page:body[0],field:'title',value:'旧路由覆盖'},sk)
 await bad('student','edit',{page:body[0],field:'pic',value:''},sk)
 await bad('student','edit',{page:body[0],field:'cast',value:{mode:'single',ids:[1]}},sk)
 await bad('student','step-submit',{...context(6),prompt:'不要假提交',refs:[],selected:''},sk)
 await bad('student','submit-lesson',{lesson:6,page:body[0]},sk)
 await bad('student','draw',{page:body[0],n:1,approved:true},sk)
 const studio=await S('studio-state')
 const free=await S('studio-book-create',{expectedRevision:studio.revision,title:'课外自由草稿'})
 assert.equal(free.books[0].pages.length,0);assert.deepEqual((await S('state')).pageOrder,order)
 for(const [n,page] of body.entries())await S('book-page-work',{...context(6),page,text:'故事原文 '+(n+1),prompt:'森林场景 '+(n+1),shot:n%3===0?'远景':n%3===1?'中景':'近景'})
 let s=await S('book-submit',context(6));assert.deepEqual(s.completion,{done:11,total:11,missingPages:[],coverDone:false,backCoverDone:false,completeBook:false})
 const outline=s.stepWork['6:1'].submitted.book
 assert.equal(outline.storyIdea,'兔子要送回迷路的星星。');assert.equal(outline.pages.length,11);assert.equal(outline.pages[0].number,4);assert.equal(outline.pages[10].number,14);assert.equal(outline.pages[0].shot,'远景');assert.equal(outline.pages[0].prompt,'森林场景 1')
 await open(7)
 s=await S('state');assert.equal(s.pages[body[0]].text,outline.pages[0].text);assert.equal(s.pages[body[0]].prompt,outline.pages[0].prompt)
 await bad('student','book-meta',{...context(7),storyIdea:'不能在第7课改',expected:{storyIdea:s.storyIdea}},sk)
 await S('book-meta',{...context(7),title:'寻找小星星'})
 const work=(page,text,prompt,shot='')=>({...context(7),page,text,prompt,shot,refs:[],useHero:false,layout:'bottom',approved:true})
 await S('book-page-work',work(body[1],'正式页独立改写','正式画面修改','近景'))
 await open(6)
 await bad('student','book-meta',{...context(6),title:'不能覆盖正式书名'},sk)
 await bad('student','book-meta',{...context(6),bookStyle:'不能覆盖正式画风'},sk)
 await S('book-page-work',{...context(6),page:body[1],text:'分镜再次修改2',prompt:'分镜新描述2',shot:'远景'})
 await S('book-page-work',{...context(6),page:body[2],text:'分镜再次修改3',prompt:'分镜新描述3',shot:'远景'})
 await open(7);s=await S('state')
 assert.equal(s.pages[body[1]].text,'正式页独立改写');assert.equal(s.pages[body[1]].outline.text,'分镜再次修改2');assert.equal(s.pages[body[2]].text,'分镜再次修改3')
 await S('book-page-work',{...context(7),page:endpaper,template:{color:'#DDEECC'},templatePics:[],expected:{template:s.pages[endpaper].template,templatePics:[]}})
 await S('book-page-work',{...context(7),page:title,template:{penName:'星兔',age:'8',dream:'探险家',inspiration:'我想帮助每一个朋友。'},templatePics:[]})
 await S('book-page-work',{...context(7),page:dedication,template:{message:'愿大家都有好朋友。'},templatePics:[]})
 await S('book-page-work',{...context(7),page:11,template:{synopsis:'一只兔子送回迷路的星星。'},templatePics:[]})
 await bad('student','book-page-work',{...context(7),page:endpaper,template:{color:'javascript:alert(1)'}},sk)
 await bad('student','book-page-generate',work(title,'错误模板','模板不生成'),sk)
 await bad('student','book-page-work',{...context(7),page:title,templatePics:['/art/'+'a'.repeat(40)]},sk)
 const first=S('book-page-generate',work(body[0],'故事原文 1','第一个慢任务','远景'))
 for(let n=0;n<50;n++){if((await S('ping')).pendingPages.includes(body[0]))break;await new Promise(r=>setTimeout(r,20))}
 await bad('student','book-page-generate',work(body[0],'重复','重复请求'),sk)
 const second=S('book-page-generate',work(body[1],'正式页独立改写','正式画面修改','近景'))
 await S('book-page-work',work(body[2],'分镜再次修改3','分镜新描述3','远景'))
 assert.equal(await Promise.race([first.then(()=>1),second.then(()=>2)]),2)
 await first;await second
 s=await S('state');const firstPic=s.pages[body[0]].pic,secondPic=s.pages[body[1]].pic
 await S('book-page-work',{...context(7),page:title,templatePics:[firstPic,secondPic],expected:{templatePics:[]}})
 s=await S('book-page-generate',work(0,'','森林里的星兔封面'))
 assert.equal(s.pages[0].results[0].generatedAuthor,'星兔')
 for(const page of body.slice(2)){s=await S('state');const p=s.pages[page];await S('book-page-generate',work(page,p.text,p.prompt,p.shot))}
 s=await S('book-submit',context(7));assert.deepEqual(s.bookProgress,{done:16,total:16});assert.ok(s.completion.completeBook)
 assert.equal(s.stepWork['7:1'].submitted.book.pages.length,16)
 const traceRows=fs.readFileSync(trace,'utf8').trim().split('\n').map(JSON.parse);assert.equal(traceRows.length,12)
 assert.match(traceRows[0].prompt,/景别：远景/);assert.ok(traceRows.some(x=>x.prompt.includes('作者：星兔')))
 assert.ok(traceRows.some(x=>x.prompt.includes('全书唯一的清晰圆润中文手写印刷正文体')))
 const read=await R('state');assert.equal(read.bookSchema,16);assert.equal(read.pages.length,16);assert.equal(read.name,'星兔')
 assert.equal(read.pages[1].pic,'');assert.equal(read.pages[1].template.color,'#DDEECC');assert.deepEqual(read.pages[2].templatePics,[firstPic,secondPic]);assert.equal(read.pages[14].template.message,'愿大家都有好朋友。');assert.equal(read.pages[15].template.synopsis,'一只兔子送回迷路的星星。')
 const peerR=(await call('reader','login',empty)).key
 const expoGet=(p,key=peerR)=>fetch(base+'reader/expo/'+p,{headers:{Authorization:'Bearer '+key}})
 const peerBook=await(await expoGet('book/'+s.id)).json();assert.equal(peerBook.pages.length,16);assert.deepEqual(peerBook.pages[2].templatePics,[firstPic,secondPic])
 for(const suffix of ['', '/2']){const image=await expoGet('art/'+s.id+'/'+title+suffix);assert.equal(image.status,200);assert.match(image.headers.get('content-type'),/^image\//)}
 assert.equal((await expoGet('art/'+s.id+'/'+body[0]+'/2')).status,404)
 const otherClass=await T('create-class',{name:'隔壁班'})
 const other={login:'otherclass',password:'test-only-other',name:'其他班'}
 await T('create',{...other,classId:otherClass.classId})
 const otherReader=(await call('reader','login',other)).key
 assert.equal((await expoGet('book/'+s.id,otherReader)).status,404)
 assert.equal((await expoGet('art/'+s.id+'/'+title+'/2',otherReader)).status,404)
 let meta=await R('publication-info');assert.ok(meta.ready);assert.equal(meta.pages,16);assert.equal(meta.recorded,0)
 // Immutable published snapshot includes no-image template pages and both authorized pictures.
 const wav=tone(),audio=await fetch(base+'reader/audio/'+body[0],{method:'POST',headers:{Authorization:'Bearer '+rk,'Content-Type':'audio/wav'},body:wav});assert.equal(audio.status,200,await audio.text())
 meta=await R('publication-info');assert.equal(meta.recorded,1)
 const share=(await R('publication-share',{version:meta.version,confirmed:true})).share.path
 const exported=await raw('reader','publication-download',{version:meta.version,confirmed:true},rk);assert.equal(exported.status,200,await exported.clone().text().then(x=>x.slice(0,200)))
 const html=await exported.text();assert.ok(html.includes('我想帮助每一个朋友。'));assert.ok(html.includes('data:audio/wav;base64,'))
 for(const i of [1,14,15])assert.equal((await fetch(new URL(share+'/asset/'+i+'/image',base))).status,404)
 assert.equal((await fetch(new URL(share+'/asset/2/image2',base))).status,200)
 assert.equal((await fetch(new URL(share,base))).status,200)
 await S('book-page-work',{...context(7),page:dedication,template:{message:'新的寄语。'}})
 assert.ok((await(await fetch(new URL(share,base))).text()).includes('愿大家都有好朋友。'))
 assert.notEqual((await R('publication-info')).version,meta.version)
 await stop();await start()
 tk=(await call('teacher','login',teacher)).key;sk=(await call('student','login',kid)).key;rk=(await call('reader','login',kid)).key
 assert.deepEqual((await S('state')).pageOrder,order);assert.equal((await R('publication-info')).share.path,share)
 assert.equal((await fetch(new URL(share+'/asset/2/image2',base))).status,200)
 assert.equal((await call('student','state',{},(await call('student','login',filled)).key)).pages[1].text,'原有绘本不许改变')
 const teacherState=await T('state');const student=teacherState.students.find(x=>x.id===s.id);assert.deepEqual(student.bookProgress,{done:16,total:16});assert.deepEqual(student.outlineProgress,{done:11,total:11})
 console.log('PASS: new 16-page structure, migration safety, CAS outline and templates, inheritance without overwrite, parallel generation, special pages, 16-page submissions, immutable dual-image share and restart.')
})().catch(e=>{console.error(e);process.exitCode=1}).finally(stop)

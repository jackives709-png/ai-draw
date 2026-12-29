// Isolated synthetic provider; never contacts the real image service.
const {spawn}=require('node:child_process'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const root=path.resolve(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'driver-new-courses-')),trace=path.join(dir,'requests.jsonl')
const preload="import fs from 'node:fs';globalThis.fetch=async(url,opt)=>{if(String(url)!=='https://api.yunduanzaoxiang.com/v1/images/generations')throw Error('Unexpected outbound URL');const req=JSON.parse(opt.body);fs.appendFileSync(process.env.TEST_TRACE,JSON.stringify({prompt:req.prompt,refs:req.images?.length||0,fontMatch:req.images?.some(x=>x==='data:image/png;base64,'+fs.readFileSync(process.env.BOOK_BODY_FONT_REFERENCE).toString('base64')),styleMatch:req.images?.some(x=>x==='data:image/jpeg;base64,'+fs.readFileSync(process.env.BOOK_STYLE_REFERENCE).toString('base64'))})+'\\n');await new Promise(r=>setTimeout(r,req.prompt.includes('慢任务')?1600:req.prompt.includes('快任务')?400:40));return Response.json({data:[{b64_json:fs.readFileSync(process.env.TEST_IMAGE).toString('base64')}]})}"
const child=spawn(process.execPath,['--import','data:text/javascript,'+encodeURIComponent(preload),'server.mjs'],{cwd:path.join(root,'backend'),env:{...process.env,PORT:'0',CLASS_HOST:'127.0.0.1',CLASS_DATA:dir,CLASS_LOCAL_PREVIEW:'1',IMAGE_API_KEY:'synthetic-test-key',IMAGE_KEY_FILE:'',BOOK_STYLE_REFERENCE:path.join(root,'frontend','demo-scene-1.jpg'),BOOK_BODY_FONT_REFERENCE:path.join(root,'frontend','break3.png'),TEST_TRACE:trace,TEST_IMAGE:path.join(root,'frontend','threerview.png')},windowsHide:true})
child.stderr.pipe(process.stderr)
;(async()=>{
 const base=await new Promise((resolve,reject)=>{child.stdout.once('data',d=>resolve(d.toString().trim()));child.once('exit',code=>reject(Error('Server exited '+code)))})
 const raw=async(portal,action,data={},key='')=>{const r=await fetch(base+portal+'/'+action,{method:'POST',headers:{Authorization:'Bearer '+key},body:JSON.stringify(data)});return r.json()}
 const call=async(...args)=>{const j=await raw(...args);assert.ok(!j.error,j.error);return j}
 const tk=(await call('teacher','setup',{login:'teacher',password:'test-only-123'})).key
 await call('teacher','create',{login:'student',password:'test-only-456',name:'测试'},tk)
 const sk=(await call('student','login',{login:'student',password:'test-only-456'})).key
 const T=(a,d={})=>call('teacher',a,d,tk),S=(a,d={})=>call('student',a,d,sk)
 const kinds=['character','image','image','image','image','outline','book','read'],counts=[2,4,2,3,2,0,0,0],ppt=[25,19,21,22,22,21,21,12]
 for(let n=1;n<=8;n++){const {steps}=await T('course-plan',{lesson:n});assert.equal(steps[0].kind,kinds[n-1]);assert.equal(steps[0].slots.length,counts[n-1]);assert.equal(steps[0].teaching.length,ppt[n-1])}
 let plan=(await T('course-plan',{lesson:2})).steps[0];plan.teaching[0].notes='编辑后的老师讲稿';plan.slots[0].label='我的自定义表情'
 await T('step-save',{...plan,lesson:2,stepId:1})
 plan=(await T('course-plan',{lesson:2})).steps[0];assert.equal(plan.teaching[0].notes,'编辑后的老师讲稿');assert.equal(plan.slots[0].label,'我的自定义表情')
 const open=async n=>{await T('activate-step',{lesson:n,stepId:1});await T('classroom-control',{practiceOpen:true})}
 await open(1);let state=await S('state');assert.equal(state.step.kind,'character');assert.ok(!state.step.teaching);assert.equal(state.innerPages,11);assert.equal(state.bookSchema,16);assert.equal(state.pageOrder.length,16);assert.equal(state.styleLocked,false);assert.equal(state.bodyFontLocked,true)
 const payload=(lesson,slot,prompt,useHero=false,refs=[])=>({lesson,stepId:1,slot,prompt,useHero,refs,selected:'',approved:true})
 const hero=payload(1,1,'圆耳仓鼠，蓝帽，彩色剪纸风格')
 const h=await S('step-generate',hero);let w=h.stepWork['1:1:slot:1'];assert.ok(w.selected)
 await S('step-submit',{...hero,selected:w.selected});state=await S('state');assert.ok(state.characters[0].ref)
 const avatar=payload(1,2,'圆耳仓鼠头像',true);const av=await S('step-generate',avatar);await S('step-submit',{...avatar,selected:av.stepWork['1:1:slot:2'].selected})
 state=await S('state');assert.equal(state.completion.done,2);assert.equal(state.stepWork['1:1'].submitted.slots.length,2)
 assert.equal(state.characters[0].ref,w.history[0].pic)
 await open(2)
 const a=payload(2,1,'慢任务：仓鼠早安',true),b=payload(2,2,'快任务：仓鼠晚安',true),c=payload(2,3,'第三张草稿',true)
 const wait=async n=>{for(let i=0;i<100;i++){const p=await S('ping');if(p.pending===n)return p;await new Promise(r=>setTimeout(r,25))}throw Error('pending timeout')}
 const first=S('step-generate',a);assert.equal((await wait(1)).pendingSlots[0],'2:1:slot:1')
 assert.ok((await raw('student','step-generate',a,sk)).error)
 const second=S('step-generate',b);assert.equal((await wait(2)).pendingSlots.length,2)
 await S('step-work',c)
 assert.equal(await Promise.race([first.then(()=>1),second.then(()=>2)]),2)
 await second;await first;state=await S('state')
 assert.equal(state.stepWork['2:1:slot:3'].prompt,c.prompt);assert.equal(state.stepWork['2:1:slot:1'].history[0].prompt,a.prompt);assert.equal(state.stepWork['2:1:slot:2'].history[0].prompt,b.prompt)
 const own=state.stepWork['2:1:slot:1'].history[0].pic
 // Teacher switching lessons locks the previous route; own assets can be selected in the new workbench.
 await open(3);assert.ok((await raw('student','step-work',c,sk)).error)
 const dress=payload(3,1,'换成蓝色雨衣',true,[own]);await S('step-work',dress);await S('step-generate',dress)
 for(let n=4;n<=5;n++){await open(n);assert.equal((await S('state')).step.slots.length,counts[n-1])}
 await open(6);await S('book-meta',{lesson:6,stepId:1,storyIdea:'仓鼠探险，帮助迷路的小动物。'})
 await S('book-page-work',{lesson:6,stepId:1,page:1,text:'它走进了树林。',prompt:'剪纸风格，蓝帽仓鼠站在树林远景',shot:'远景'})
 await open(7);await S('book-meta',{lesson:7,stepId:1,title:'仓鼠探险',bookStyle:'彩色剪纸风格'});state=await S('state');assert.equal(state.pages[1].text,'它走进了树林。');assert.equal(state.pages[1].prompt,'剪纸风格，蓝帽仓鼠站在树林远景')
 const pg={lesson:7,stepId:1,page:1,text:state.pages[1].text,prompt:state.pages[1].prompt,refs:[],useHero:true,layout:'bottom',selected:'',approved:true}
 const r=await S('book-page-generate',pg);assert.ok(r.pages[1].integrated);assert.equal(r.pages[1].results[0].generatedText,pg.text)
 const req=fs.readFileSync(trace,'utf8').trim().split('\n').map(JSON.parse)
 assert.equal(req.some(x=>x.styleMatch),false);assert.ok(req.at(-1).fontMatch);assert.ok(req.at(-1).prompt.includes('全书唯一的清晰圆润中文手写印刷正文体'));assert.ok(req.at(-1).prompt.includes('剪纸风格'));assert.ok(req.at(-1).prompt.includes('学生选择的全书画风：彩色剪纸风格'))
 await open(8);assert.equal((await S('state')).step.kind,'read')
 const zip=await fetch(base+'student/portfolio',{method:'POST',headers:{Authorization:'Bearer '+sk},body:'{}'});assert.ok(zip.ok);assert.equal(zip.headers.get('content-type'),'application/zip')
 const bytes=Buffer.from(await zip.arrayBuffer());assert.equal(bytes.readUInt32LE(0),0x04034b50);assert.ok(bytes.includes(Buffer.from('故事文字.txt')));assert.equal(bytes.readUInt32LE(bytes.length-22),0x06054b50)
 assert.ok((await fetch(base+'award.png')).ok)
 console.log('PASS: eight templates, editing, teacher-only lesson switch, separate avatar, parallel slots, reused assets, distinct storyboard fields, font reference retained, free art styles.')
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>child.kill())

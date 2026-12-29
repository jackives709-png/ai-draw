// Test the revised teacher templates through an isolated local classroom; no student data or real generation.
const {spawn}=require('node:child_process')
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const root=path.resolve(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'driver-template-sixteen-'))
const template=JSON.parse(fs.readFileSync(path.join(root,'curriculum','lesson-templates.json'),'utf8'))
const child=spawn(process.execPath,['server.mjs'],{
 cwd:path.join(root,'backend'),
 env:{...process.env,CLASS_DATA:dir,CLASS_HOST:'127.0.0.1',PORT:'0',CLASS_LOCAL_PREVIEW:'1',IMAGE_API_KEY:'synthetic-course-template-test',IMAGE_KEY_FILE:''},
 windowsHide:true
})
child.stderr.pipe(process.stderr)
const seconds=s=>{const [m,v]=s.split(':').map(Number);return m*60+v}
;(async()=>{
 const base=await new Promise((resolve,reject)=>{
   const timeout=setTimeout(()=>reject(Error('Local test server did not start')),12000)
   child.stdout.once('data',d=>{clearTimeout(timeout);resolve(d.toString().trim())})
   child.once('exit',code=>{clearTimeout(timeout);reject(Error('Server exited '+code))})
 })
 assert.match(base,/^http:\/\/127\.0\.0\.1:\d+\/$/)
 const call=async(portal,action,data={},key='')=>{
   const r=await fetch(base+portal+'/'+action,{method:'POST',headers:{Authorization:'Bearer '+key},body:JSON.stringify(data)})
   const j=await r.json()
   assert.ok(!j.error,j.error);return j
 }
 const tk=(await call('teacher','setup',{login:'teacher',password:'template-test-123'})).key
 const T=(a,d={})=>call('teacher',a,d,tk)
 assert.equal(template.version,1)
 const kinds=['character','image','image','image','image','outline','book','read'],counts=[25,19,21,22,22,21,21,12]
 for(let n=1;n<=8;n++){
   const step=(await T('course-plan',{lesson:n})).steps[0]
   assert.equal(step.id,1)
   assert.equal(step.kind,kinds[n-1])
   assert.equal(step.teaching.length,counts[n-1])
   if(n!==6&&n!==7)continue
   assert.equal(step.task,template.lessons[n-1].steps[0].task)
   assert.deepEqual(step.teaching,template.lessons[n-1].steps[0].teaching)
   assert.ok(step.task.includes(n===6?'11页':'16页'))
   assert.match(step.task,/课后自愿进行|不需要本课生图或录音/)
   const lessonText=step.teaching.map(r=>[r.title,r.content,r.notes].join('\n')).join('\n')
   assert.match(lessonText,/11页|十一页/)
   assert.match(lessonText,/16页|十六页/)
   assert.match(lessonText,/景别/)
   if(n===7)for(const word of ['封面','环衬','扉页','第4','14页','寄语','封底','课后自主录音'])assert.ok(lessonText.includes(word),word)
   let elapsed=0,breakCount=0
   for(let i=0;i<step.teaching.length;i++){
     const row=step.teaching[i]
     assert.equal(row.page,i+1)
     const [start,end]=row.time.split(' – ').map(seconds)
     assert.equal(start,elapsed)
     assert.ok(end>start)
     elapsed=end
     if(row.title==='休息五分钟'){breakCount++;assert.equal(end-start,300)}
   }
   assert.equal(elapsed,3600);assert.equal(breakCount,1)
   const before=step.teaching[0].notes
   step.teaching[0].notes='老师编辑后的讲稿：按今天实际情况调整。'
   await T('step-save',{...step,lesson:n,stepId:1})
   const edited=(await T('course-plan',{lesson:n})).steps[0]
   assert.equal(edited.teaching[0].notes,step.teaching[0].notes)
   assert.equal(template.lessons[n-1].steps[0].teaching[0].notes,before)
   assert.equal(edited.teaching.length,21)
 }
 console.log('PASS: eight teacher presets; lesson 6/7 revised 21-page content & complete 60-minute schedules, five-minute breaks, editable classroom templates; isolated data only.')
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>child.kill())

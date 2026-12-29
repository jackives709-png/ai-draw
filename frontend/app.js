const $=id=>document.getElementById(id),main=$('main'),tools=$('tools'),modal=$('modal')
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const practicePage=-2
const backCover=11
const fixedBook=x=>x?.bookSchema===16
const bookKind=(x,i)=>x?.pages?.[i]?.kind||x?.pageKinds?.[i]||(i===0?'cover':i===backCover?'back':'inner')
const templateKind=(x,i)=>fixedBook(x)&&['endpaper','title','dedication','back'].includes(bookKind(x,i))
const templateNames={endpaper:'环衬',title:'扉页',dedication:'作者寄语',back:'封底'}
const label=(i,x=s)=>i===practicePage?'场景练习':i===-1?'角色三视图':fixedBook(x)?(i===0?'01 封面':templateKind(x,i)?String(x.pageOrder.indexOf(i)+1).padStart(2,'0')+' '+templateNames[bookKind(x,i)]:'第 '+(x.pageOrder.indexOf(i)+1)+' 页'):i===0?'封面':i===backCover?'封底':'第 '+Math.max(1,x?.pageOrder?.indexOf(i)??1)+' 页'
const outlineLabel=(i,x=s)=>'正文 '+(bodyPages(x).indexOf(i)+1)+' / 11'
const navLabel=(i,x=s,kind=s.step?.kind)=>fixedBook(x)&&kind==='outline'&&bodyPages(x).includes(i)?'正文 '+(bodyPages(x).indexOf(i)+1):label(i,x)
const bookFormats={square:{name:'正方形',detail:'1:1',ratio:1},a4portrait:{name:'A4 竖版',detail:'210:297',ratio:210/297},a4landscape:{name:'A4 横版',detail:'297:210',ratio:297/210},landscape43:{name:'横版绘本',detail:'4:3',ratio:4/3},landscape169:{name:'宽屏绘本',detail:'16:9',ratio:16/9}}
const formatOf=x=>bookFormats[x?.bookFormat]||bookFormats.square
const paperStyle=x=>' style="--page-ratio:'+formatOf(x).ratio+'"'

const bodyPages=book=>fixedBook(book)?(book.bodyOrder||book.pageOrder.filter(i=>bookKind(book,i)==='inner')):book.pageOrder.slice(1,-1)
const workPages=(book,kind)=>fixedBook(book)&&kind==='outline'?bodyPages(book):book.pageOrder
const pageOutline=(book,id)=>fixedBook(book)?book.pages[id]?.outline||{text:'',prompt:'',shot:''}:book.pages[id]||{}
const templatePictures=q=>Array.isArray(q?.templatePics)?q.templatePics:[q?.templatePic||q?.pic].filter(Boolean)
const templateColor=q=>/^#[0-9a-f]{6}$/i.test(q?.template?.color||'')?q.template.color:'#F7F1DF'
const templateDefaults=(x,i)=>({endpaper:{color:'#F7F1DF'},title:{penName:x.name||'',age:'',dream:'',inspiration:''},dedication:{message:''},back:{synopsis:''}}[bookKind(x,i)]||{})
const templateFields=(x,i)=>({...templateDefaults(x,i),...(x?.pages?.[i]?.template||{})})
const isBodyPage=(book,id)=>bodyPages(book).includes(id)
const bookRefLimit=(book,id)=>isBodyPage(book,id)?(book.bodyReferenceLimit??book.referenceLimit??6):(book.referenceLimit??6)
function neighboringPage(book,id,offset){
 const index=book.pageOrder.indexOf(id)
 return book.pageOrder[index+offset]??id
}
const btn=(text,act,cls='')=>'<button type="button" class="'+cls+'" data-act="'+act+'"'+(act==='close'?' aria-label="关闭"':'')+'>'+text+'</button>'
function disclosure(title,body,cls='',open=false){
 return '<details class="ui-disclosure '+cls+'"'+(open?' open':'')+'><summary>'+title+'</summary><div class="disclosure-body">'+body+'</div></details>'
}
function voiceField(id,title,value,max,placeholder,cls){
 return '<div class="'+cls+' compact-input"><div class="field-heading"><label for="'+id+'">'+title+'</label><div class="field-tools"><small id="'+id+'-length" class="field-count">'+value.length+' 字</small>'+btn('🎙 说一说','voice:'+id,'plain voice-action')+'</div></div><textarea id="'+id+'" maxlength="'+max+'" placeholder="'+placeholder+'">'+esc(value)+'</textarea></div>'
}
const icon=(name,cls='ui-icon')=>{
 const shapes={
  book:'<path d="M12 5c-3-2-6-2-9-1v14c3-1 6-1 9 1 3-2 6-2 9-1V4c-3-1-6-1-9 1z"/><path d="M12 5v14"/>',
  file:'<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v5h4M9 12h6M9 16h6"/>',
  image:'<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8" cy="9" r="1.5"/><path d="m4 18 6-6 4 4 3-3 4 4"/>',
  users:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-3c0-3 3-5 6-5s6 2 6 5v3zM17 5a3 3 0 0 1 0 6m1 2c2 1 3 2 3 4v3"/>',
  switch:'<path d="M4 7h15m-4-4 4 4-4 4M20 17H5m4-4-4 4 4 4"/>',
  gear:'<circle cx="12" cy="12" r="4"/><path d="m12 2 2 3 3 .5 2 3-1 3 2 3-2 3-3 .5-3 3-2-3-3-.5-2-3 1-3-2-3 2-3 3-.5z"/>',
  check:'<path d="m5 12 5 5L20 6"/>',
  help:'<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 0 1 6 0c0 2-3 2.5-3 4m0 3h.01"/>',
  star:'<path d="m12 2 2.9 6.2 6.6.8-4.8 4.8 1.2 6.7-5.9-3.3-5.9 3.3 1.2-6.7-4.8-4.8 6.6-.8z"/>',
  upload:'<path d="M12 17V4m-5 5 5-5 5 5M4 16v4h16v-4"/>',person:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>'
 }
 return '<svg class="'+cls+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(shapes[name]||shapes.file)+'</svg>'
}
let lastViewKey='',lastPageKey=''
function viewMotion(key,pageKey=''){
 const changed=key!==lastViewKey,pageChanged=pageKey&&pageKey!==lastPageKey
 lastViewKey=key;lastPageKey=pageKey
 if(changed){main.classList.remove('view-enter');void main.offsetWidth;main.classList.add('view-enter')}
 else if(pageChanged)main.querySelector('.book-center')?.classList.add('page-enter')
}
function shellContext(value){
 const context=$('portal-context')
 if(context&&context.textContent!==value)context.textContent=value
}
function studentShell(book=false){
 shellContext('第'+s.activeLesson+'课 '+stepTitle(s.activeLesson,s.step))
 tools.innerHTML='<span class="shell-phase">'+phaseName(classPhase(s))+'</span>'+btn(icon('help')+(s.help?' 已举手 · 放下':' 请老师帮忙'),'help',s.help?'orange shell-help':'plain shell-help')+btn(icon('person')+'<span class="profile-label">我的主页</span>','profile','shell-profile')
}
const portal=main.dataset.portal,prefix='/'+portal,params=new URLSearchParams(location.search),formalLogin=params.get('login')==='1',formalStudent=portal==='student'&&formalLogin,storage=portal+(formalLogin?'Formal':'')+'Session'
const freshFormal=formalLogin&&params.get('fresh')==='1'
if(freshFormal)sessionStorage.removeItem(storage)
let key=sessionStorage[storage],localPreview=false,previewStudents=[]
const authHeaders=()=>key?{Authorization:'Bearer '+key}:{}
const classStorage='teacherClassId'
const lessons=[{"title": "创造一个属于自己的角色", "task": "选一种动物，设计颜色和记忆点，再生成自己的角色三视图与头像。", "placeholder": "我想做一只……它最特别的是……"}, {"title": "让我的角色活起来", "task": "选择四个聊天用途，用同一角色做表情、动作或道具不同的表情包。", "placeholder": "我的主角……正在……"}, {"title": "我是小小服装设计师", "task": "给同一个主角设计两套不同场合的服装。", "placeholder": "主角要去……穿……"}, {"title": "欢迎来我家", "task": "设计角色的专属房间、家人合影和房子。", "placeholder": "我的角色住在……"}, {"title": "出发去探险", "task": "完成两幅相互联系的探险画面，思考地点、空间、时间和天气。", "placeholder": "主角来到……正在……"}, {"title": "我来编一个故事", "task": "先讲完整故事，再拆成11页分镜，填写故事文字、画面描述和景别。", "placeholder": "这一页发生了……"}, {"title": "制作我的第一本绘本", "task": "沿用11页分镜，制作包含封面、环衬、扉页、正文、寄语和封底的16页绘本。", "placeholder": "画面里有……"}, {"title": "我的个人作品发布会", "task": "打开绘本，分享故事和自己最喜欢的设计。", "placeholder": "我的书叫……我最喜欢……"}]

let s,toastTimer,drawing=false,submitting=false,switchingLesson=false,switchingClass=false,selectedLesson,queue=Promise.resolve(),version=0,savedVersion=0
let castDraft,changingCharacters=false,resizingBook=false
const cache=new Map(),failedEdits=new Set()
let draftServer=null,draftScope='',drafts={},draftTimer=0,draftRevision=0,draftFlushing=false,draftStorageError=false,syncingStudent=false,generationError=null
const draftEqual=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
function draftContext(r,state=s){return !!state&&r.lesson===state.activeLesson&&r.stepId===state.step?.id&&r.kind===state.step?.kind}
function draftEntries(){return Object.values(drafts).filter(r=>draftContext(r))}
function draftPending(){return draftEntries().length>0}
function draftRecordId(action,payload){return [s.activeLesson,s.step.id,s.step.kind,action,payload.page??payload.slot??(Object.hasOwn(payload,'storyIdea')?'idea':'')].join(':')}
function draftScopeFor(state){return 'littleplanet:draft:'+state.id+':'+(state.classId??'legacy')}
function loadStudentDrafts(){
 if(portal!=='student'||!s?.id)return
 const scope=draftScopeFor(s)
 if(scope!==draftScope){
  draftScope=scope;drafts={}
  try{const raw=JSON.parse(localStorage.getItem(scope)||'{}');if(raw&&typeof raw==='object'&&!Array.isArray(raw))drafts=raw}catch{draftStorageError=true}
  for(const record of Object.values(drafts)){record.status='待同步';record.inflight=false;draftRevision=Math.max(draftRevision,Number(record.rev)||0)}
 }
}
function persistStudentDrafts(){
 if(!draftScope)return
 try{if(Object.keys(drafts).length)localStorage.setItem(draftScope,JSON.stringify(drafts));else localStorage.removeItem(draftScope);draftStorageError=false}catch{draftStorageError=true}
}
function payloadFields(action,kind,p){
 if(action==='book-meta')return Object.hasOwn(p,'storyIdea')?{storyIdea:p.storyIdea||''}:{title:p.title,...(p.bookStyle!==undefined?{bookStyle:p.bookStyle||''}:{})}
 if(action==='step-work')return {prompt:p.prompt||'',refs:[...(p.refs||[])],useHero:!!p.useHero,selected:p.selected||''}
 if(kind==='outline')return {text:p.text||'',prompt:p.prompt||'',...(p.shot!==undefined?{shot:p.shot||''}:{})}
 if(p.template!==undefined)return {template:structuredClone(p.template),templatePics:[...(p.templatePics||[])]}
 return {text:p.text||'',prompt:p.prompt||'',refs:[...(p.refs||[])],useHero:!!p.useHero,layout:p.layout||'bottom',selected:p.selected||'',...(p.shot!==undefined?{shot:p.shot||''}:{})}
}
function serverDraftFields(record,state){
 if(!state||!draftContext(record,state))return null
 const {action,kind,payload}=record
 if(action==='book-meta')return Object.hasOwn(payload,'storyIdea')?{storyIdea:state.storyIdea||''}:{title:state.title,...(payload.bookStyle!==undefined?{bookStyle:state.bookStyle||''}:{})}
 if(action==='step-work'){
  const w=state.stepWork?.[slotWorkKey(record.lesson,record.stepId,payload.slot)]||defaultSlotWork(state,payload.slot)
  return payloadFields(action,kind,w)
 }
 if(!state.pageOrder?.includes(payload.page)||!state.pages?.[payload.page])return null
 const q=state.pages[payload.page]
 if(fixedBook(state)&&kind==='outline')return payloadFields(action,kind,{...pageOutline(state,payload.page),shot:pageOutline(state,payload.page).shot||''})
 if(templateKind(state,payload.page))return payloadFields(action,kind,{template:templateFields(state,payload.page),templatePics:templatePictures(q)})
 return payloadFields(action,kind,{...q,refs:q.refs??state.step.refs??[],useHero:q.useHero??(!!primaryHero(state)&&(q.refs??state.step.refs??[]).length<bookRefLimit(state,payload.page)),layout:q.layout??(payload.page===0?'cover':payload.page===backCover?'pure':'bottom'),...(fixedBook(state)?{shot:q.shot||''}:{})})
}
function intendedDraftFields(record){
 const expected=payloadFields(record.action,record.kind,record.payload)
 if(record.action==='book-meta'&&!Object.hasOwn(expected,'storyIdea')){expected.title=String(expected.title||'').trim()||'我的第一本书';if(expected.bookStyle!==undefined)expected.bookStyle=String(expected.bookStyle).trim()}
 return expected
}
function applyDraftRecord(record){
 if(!draftContext(record)||!s.practiceOpen)return
 const p=record.payload
 if(record.action==='book-meta'){if(Object.hasOwn(p,'storyIdea'))s.storyIdea=p.storyIdea;else{s.title=p.title;if(p.bookStyle!==undefined)s.bookStyle=p.bookStyle}return}
 if(record.action==='step-work'){
  const w=currentWork(p.slot);Object.assign(w,payloadFields(record.action,record.kind,p));return
 }
 const q=s.pages[p.page];if(!q||!s.pageOrder.includes(p.page))return
 const fields=payloadFields(record.action,record.kind,p)
 if(fixedBook(s)&&record.kind==='outline'){q.outline??={text:'',prompt:'',shot:''};Object.assign(q.outline,fields);return}
 if(fields.template){Object.assign(q,fields);q.templatePic=q.pic=q.templatePics[0]||'';return}
 Object.assign(q,fields)
 if(record.kind==='book'&&fields.selected){
  const result=q.results?.find(x=>x.id===fields.selected)
  if(result){q.pic=result.pic;q.rawPic=result.pic;q.integrated=!!result.integrated}
 }
}
function reconcileStudentDrafts(){
 if(portal!=='student')return
 loadStudentDrafts()
 if(!draftServer||!s.practiceOpen)return
 for(const [id,r] of Object.entries(drafts)){
  if(!draftContext(r))continue
  const remote=serverDraftFields(r,draftServer)
  if(remote!==null&&draftEqual(remote,intendedDraftFields(r))){delete drafts[id];continue}
  if(remote===null||!draftEqual(remote,r.base)){r.status='需要确认';r.error='服务器已有不同修改';continue}
  r.status='待同步';applyDraftRecord(r)
 }
 persistStudentDrafts()
}
function queueStudentDraft(action,payload){
 loadStudentDrafts()
 const id=draftRecordId(action,payload),prior=drafts[id]
 const r=prior??{action,lesson:s.activeLesson,stepId:s.step.id,kind:s.step.kind,payload:null}
 if(!prior){r.payload=payload;r.base=serverDraftFields(r,draftServer)}
 r.payload=structuredClone(payload);r.rev=++draftRevision;r.status=r.status==='需要确认'?'需要确认':'待同步'
 drafts[id]=r
 persistStudentDrafts();updateDraftStatus();scheduleDraftFlush()
 return queue
}
function scheduleDraftFlush(){
 clearTimeout(draftTimer)
 if(portal==='student'&&s?.practiceOpen&&draftEntries().some(r=>r.status==='待同步')&&!drawing&&!submitting&&!uploading&&!syncingStudent)
  draftTimer=setTimeout(()=>{void flushStudentDrafts()},650)
}
async function flushStudentDrafts(retry=false){
 clearTimeout(draftTimer)
 if(portal!=='student')return true
 if(draftFlushing){await queue;return !draftPending()}
 draftFlushing=true
 const scope=draftScope
 queue=queue.then(async()=>{
  for(let pass=0;pass<100;pass++){
   if(scope!==draftScope||!s?.practiceOpen)break
   const next=Object.entries(drafts).find(([,r])=>draftContext(r)&&r.status!=='需要确认'&&(retry||r.status==='待同步'))
   if(!next)break
   const [id,r]=next,rev=r.rev
   if(r.base===null){r.status='需要确认';r.error='原始版本无法确认';persistStudentDrafts();continue}
   r.status='保存中…';updateDraftStatus()
   try{
    // Server checks expected fields atomically; retry additionally confirms the current state first.
    if(retry||r.inflight){
     const latest=await api('state'),remote=serverDraftFields(r,latest)
     if(remote!==null&&draftEqual(remote,intendedDraftFields(r))){if(drafts[id]?.rev===rev)delete drafts[id];else if(drafts[id]){drafts[id].base=remote;drafts[id].status='待同步';drafts[id].inflight=false}persistStudentDrafts();continue}
     if(remote===null||!draftEqual(remote,r.base)){r.status='需要确认';r.error='服务器已有不同修改';persistStudentDrafts();continue}
    }
    r.inflight=true
    const sent=structuredClone(r.payload),baseline=structuredClone(r.base)
    const response=await api(r.action,{...sent,expected:baseline})
    if(draftContext(r,response)&&draftContext(r)&&response.submissionChanged!==undefined)s.submissionChanged=response.submissionChanged
    if(scope!==draftScope)break
    const current=drafts[id]
    if(sent.template!==undefined&&current&&draftContext(r,response)&&draftContext(r)){
     const saved=response.pages?.[sent.page],local=s.pages?.[sent.page]
     if(saved&&local){
      // Uploaded classroom materials are copied by the server to stable student art paths.
      const normalized=templatePictures(saved),aliases=new Map((sent.templatePics||[]).map((pic,i)=>[pic,normalized[i]||pic]))
      if(current.rev===rev){
       local.template=structuredClone(saved.template);local.templatePics=[...normalized];local.templatePic=local.pic=normalized[0]||''
      }else{
       current.payload.templatePics=(current.payload.templatePics||[]).map(pic=>aliases.get(pic)||pic)
       local.templatePics=[...current.payload.templatePics];local.templatePic=local.pic=local.templatePics[0]||''
      }
     }
    }
    if(current?.rev===rev)delete drafts[id]
    else if(current){
     current.base=serverDraftFields({...current,payload:sent},response)
     current.status='待同步';current.inflight=false
    }
    persistStudentDrafts();renderStudentNotices()
   }catch(err){
    const current=drafts[id];if(!current)continue
    current.status='保存未完成';current.error=err.message;current.inflight=false
    if(String(err.message).includes('其他窗口')||String(err.message).includes('服务器已有'))current.status='需要确认'
    persistStudentDrafts();break
   }finally{updateDraftStatus()}
  }
 }).catch(err=>{toast(err.message)}).finally(()=>{draftFlushing=false;updateDraftStatus()})
 await queue
 if(draftEntries().some(r=>r.status==='待同步'))scheduleDraftFlush()
 return !draftPending()
}
async function requireStudentSaved(){
 if(portal!=='student'){await queue;return}
 // In-flight saves may have queued a newer edit; flush again until the entire current scope is acknowledged.
 await queue
 await flushStudentDrafts(true)
 if(draftPending()||[...failedEdits].some(f=>f!=='help')){updateDraftStatus();throw Error('还有修改未保存，请重试保存后再继续')}
}
function showDraftConflict(){
 const conflicts=Object.entries(drafts).filter(([,r])=>draftContext(r)&&r.status==='需要确认')
 if(!conflicts.length)return
 modal.dataset.kind='draft-conflict'
 modal.innerHTML='<div class="between"><h2>未同步的本地草稿</h2>'+btn('×','close','round')+'</div><p>服务器已有其他修改，本地草稿未覆盖服务器。请选择保留本地草稿或使用服务器上的版本。</p>'+conflicts.map(([id,r])=>'<section class="draft-conflict-item"><h3>'+esc(r.action==='book-page-work'?(s.pageOrder.includes(r.payload.page)?label(r.payload.page):'已移出的书页'):r.action==='book-meta'?'书名':'当前任务')+'</h3><pre>'+esc(r.payload.title??r.payload.storyIdea??(r.payload.template?Object.values(r.payload.template).filter(Boolean).join('\n'):[r.payload.text,r.payload.prompt,r.payload.shot].filter(Boolean).join('\n'))??'本地修改')+'</pre><div class="task-actions">'+btn('恢复本地草稿','draft-restore:'+encodeURIComponent(id),'green')+btn('使用服务器版本','draft-discard:'+encodeURIComponent(id),'plain')+'</div></section>').join('')
 if(!modal.open)modal.showModal()
}
async function resolveDraftConflict(v,useLocal){
 const id=decodeURIComponent(v),record=drafts[id];if(!record||!draftContext(record))return
 const latest=await api('state')
 if(!draftContext(record,latest))return toast('课堂已切换，草稿仍保存在本机')
 if(useLocal){
  const base=serverDraftFields(record,latest)
  if(base===null||!latest.practiceOpen)return toast('该书页或课堂暂不可编辑，请稍后重试')
  record.base=base;record.status='待同步';record.rev=++draftRevision;record.inflight=false
 }else delete drafts[id]
 persistStudentDrafts();s=latest;reconcileStudentDrafts()
 if(modal.open)modal.close();render()
 if(useLocal)await flushStudentDrafts(true)
}
function updateDraftStatus(){
 if(portal!=='student'||!s)return
 const active=draftEntries(),other=Object.keys(drafts).length-active.length
 const host=$('draft-status');if(!host)return
 const conflict=active.some(r=>r.status==='需要确认'),failed=active.some(r=>r.status==='保存未完成')
 host.hidden=!conflict&&!failed&&!draftStorageError
 host.classList.toggle('draft-warning',conflict||failed||draftStorageError)
 host.innerHTML=active.length?'<span>'+esc(conflict?'本地草稿和服务器版本不同，请确认':failed?'保存未完成 · 草稿已保存在本机':draftFlushing?'保存中…':'有修改等待同步')+'</span>'+btn(conflict?'查看草稿':'重试保存','draft-retry','plain'):other?'<span>其他课堂环节有本地草稿，返回后可恢复。</span>':''
 if(draftStorageError)host.innerHTML+='<span>本机草稿存储不可用，请不要关闭页面。</span>'
 const saved=$('saved')
 if(saved&&active.length)saved.textContent=conflict?'待确认':failed?'保存未完成':'保存中…'
 if(saved&&!active.length&&['保存中…','保存未完成','待确认'].includes(saved.textContent))saved.textContent='已保存'
}
function renderStudentNotices(){
 if(portal!=='student')return
 let notices=$('student-notices')
 if(!notices){main.insertAdjacentHTML('afterbegin','<div id="student-notices"><div id="draft-status" role="status" hidden></div><div id="student-feedback" hidden></div><div id="student-resubmit" role="status" hidden></div></div>');notices=$('student-notices')}
 const f=s.feedback,host=$('student-feedback')
 if(host){
  host.hidden=!(f&&f.lesson===s.activeLesson&&f.stepId===s.step?.id)
  host.innerHTML=host.hidden?'':'<div><strong>老师的提醒</strong><span>'+esc(f.text)+'</span></div>'+(Number.isInteger(f.page)&&s.pageOrder?.includes(f.page)&&isBookKind(s.step.kind)&&s.practiceOpen?btn(navLabel(f.page),'feedback-page','plain'):'')
 }
 const resubmit=$('student-resubmit');if(resubmit){resubmit.hidden=!s.submissionChanged;resubmit.textContent='已提交版本仍保留 · 当前修改尚未重新提交'}
 updateDraftStatus()
}
window.addEventListener('beforeunload',event=>{if(portal==='student'&&draftPending()){persistStudentDrafts();if(draftStorageError){event.preventDefault();event.returnValue=''}}})
window.addEventListener('online',()=>{if(portal==='student'&&s?.practiceOpen&&draftPending()&&!submitting&&!drawing&&!uploading)void flushStudentDrafts(true)})

function toast(t){$('toast').textContent=t;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').textContent='',4000)}
async function api(action='state',v={}){
 const data=portal==='teacher'?{classId:s?.classId??Number(sessionStorage[classStorage]||1),...v}:v
 const r=await fetch(prefix+'/'+action,{method:'POST',headers:authHeaders(),body:JSON.stringify(data)}).catch(()=>{throw Error('连接不到课堂服务。请双击「启动绘本课堂.cmd」，再回到本页重试。')})
 const x=await r.json();if(r.status===401&&(key||s)){persistStudentDrafts();sessionStorage.removeItem(storage);key=null;location.reload()}if(!r.ok)throw Error(x.error);if(portal==='student'&&!['book-page-generate','step-generate'].includes(action)&&x.id!==undefined&&x.stepWork&&x.pages)draftServer=structuredClone(x);return x
}
function img(src,id=s.id,cls=''){
 if(typeof src!=='string'||!src)return ''
 if(src.startsWith('/art/')||src.startsWith('/material/')){
  if(!/^\/(art|material)\/[a-f0-9]{40}$/.test(src))return '<span class="image-failed">图片不可用</span>'
  const owner=id??'self',classId=s.classId??'',cacheKey=portal+'|'+owner+'|'+classId+'|'+src
  if(!cache.has(cacheKey)){
   cache.set(cacheKey,'')
   const headers={...authHeaders(),'X-Student':id??'','X-Class':classId}
   fetch(prefix+src,{headers}).then(r=>{if(!r.ok||!r.headers.get('content-type')?.startsWith('image/'))throw Error();return r.blob()}).then(blob=>{
    const url=URL.createObjectURL(blob);cache.set(cacheKey,url)
    document.querySelectorAll('[data-image-key]').forEach(el=>{if(el.dataset.imageKey===cacheKey)el.src=url})
   }).catch(()=>{cache.delete(cacheKey);document.querySelectorAll('[data-image-key]').forEach(el=>{if(el.dataset.imageKey===cacheKey){el.alt='图片暂未加载';el.classList.add('image-failed')}})})
  }
  return '<img class="'+esc(cls)+'" data-image-key="'+esc(cacheKey)+'" data-src="'+esc(src)+'" '+(cache.get(cacheKey)?'src="'+esc(cache.get(cacheKey))+'"':'')+' alt="绘本插画">'
 }
 return '<img class="'+esc(cls)+'" src="'+esc(src)+'" alt="绘本插画">'
}

function edit(field,value,page=s.page,lesson){
 const lessonContext=s.activeLesson
 const characterId=s.characterId
 const character=s.characters.find(c=>c.id===characterId)
 version++
 if(field==='text')s.pages[page].text=value
 else if(field==='prompt') (page===practicePage?s.practice:s.pages[page]).prompt=value
 else if(field==='lessonDraft')s.lessonDrafts[lesson]=value
 else if(field==='hero')character.description=value
 else if(field==='characterName')character.name=value
 else if(field==='activeCharacter'){
  s.characterId=value
  s.page=-1
 }
 else if(field==='page'){
  s.page=page
  if(page>=0)s.lastBookPage=page
 }
 else if(field==='pic'){
  if(page===practicePage)s.practice.pic=value
  else if(page===-1)character.ref=value
  else s.pages[page].pic=value
 }
 else s[field]=value
 const rev=version
 const fieldKey=field==='lessonDraft'?field+lesson:
  ['hero','characterName'].includes(field)||field==='pic'&&page===-1?field+'-character-'+characterId:
  ['text','pic','prompt'].includes(field)?field+page:field
 if($('saved'))$('saved').textContent='保存中…'
 queue=queue.then(()=>api('edit',{page,field,value,lesson,characterId,lessonContext})).then(()=>{
  failedEdits.delete(fieldKey)
  savedVersion=rev
  if(rev===version&&$('saved'))$('saved').textContent=saveLabel()
 }).catch(e=>{failedEdits.add(fieldKey);if($('saved'))$('saved').textContent=saveLabel();toast(e.message)})
 return queue
}
const saveLabel=()=>failedEdits.size?'有修改未保存，请重试':savedVersion<version?'保存中…':'✓ 已保存'
function bar(x){return '<div class="track"><div style="width:'+count(x)/x.pageOrder.length*100+'%"></div></div>'}
const count=x=>x.pageOrder.filter(id=>x.pages[id].pic).length
const outlineCount=x=>bodyPages(x).filter(id=>x.pages[id].text.trim()).length
const outlineProgress=x=>'已写 '+outlineCount(x)+' / '+x.innerPages+' 页正文'
function lessonStatus(student,lesson){
 if(student.lessonSubmissions[lesson])return '已提交'
 const draft=student.lessonDrafts[lesson]?.trim()
 const work=lesson===2?student.practice.prompt.trim():lesson===3?student.characters.some(c=>c.description.trim()||c.ref):lesson===5?outlineCount(student):false
 return draft||work?'进行中':'未开始'
}
function lessonButtons(active,act){
 return '<nav class="lesson-nav" aria-label="八节课">'+lessons.map((lesson,i)=>{
  const n=i+1
  return '<button data-act="'+act+':'+n+'" aria-pressed="'+(n===active)+'" title="'+lesson.title+'">第 '+n+' 课</button>'
 }).join('')+'</nav>'
}
function entry(id,label,placeholder,value,max,help=''){
 const helpId=id+'-help'
 return '<div class="entry"><label for="'+id+'">'+label+'</label>'+(help?'<small id="'+helpId+'">'+help+'</small>':'')+
 '<textarea id="'+id+'" maxlength="'+max+'" placeholder="'+placeholder+'"'+(help?' aria-describedby="'+helpId+'"':'')+'>'+esc(value)+'</textarea><div class="between">'+btn('🎙 说一说','voice:'+id,'plain')+'<small id="'+id+'-length">'+value.length+' 字</small></div></div>'
}
function bindEntry(id,onInput){
 const input=$(id)
 input.oninput=()=>{
  onInput(input.value)
  $(id+'-length').textContent=input.value.length+' 字'
 }
}
const examples=[
 {text:'我的星球叫果冻星，那里下雨会落下彩色果冻。'},
 {text:'蓝色森林，树上挂满星星，月光照着小路。',pic:'/demo-scene-1.jpg'},
 {text:'戴红围巾的小兔，长耳朵，喜欢探险。',pic:'/demo-hero.jpg'},
 {text:'小兔想找星星。它迷路了，遇到一位朋友，最后一起回家。'},
 {text:'第 1 页：出发。第 2 页：遇到困难。第 3 页：找到办法。'},
 {text:'小兔手拿彩虹画，旁边是一颗发光的星星。',pic:'/demo-scene-2.jpg'},
 {text:'检查书名、封面、故事顺序，选出最想分享的两页。'},
 {text:'我最喜欢这一页，因为它让我想起自己的冒险。'}
]
const hasDrawing=n=>[2,3,6].includes(n)
function studentPage(n){
 if(n===2)return practicePage
 if(n===3)return -1
 if(n===5||n===6)return isBodyPage(s,s.page)?s.page:bodyPages(s)[0]??0
 return s.page
}
function pageSelect(){
 return '<div class="page-picker"><label for="work-page">正文页</label><select id="work-page">'+bodyPages(s).map(i=>'<option value="'+i+'"'+(i===s.page?' selected':'')+'>'+label(i)+'</option>').join('')+'</select>'+(selectedLesson===5||!s.innerPages?btn('设置页数','book-length','plain book-length-button'):'')+'</div>'
}
const characterName=c=>c.name.trim()||'角色 '+c.id
function pageCast(page){
 const primary=s.characters[0]
 return s.pages[page].cast??{mode:'single',ids:primary.description.trim()||primary.ref?[primary.id]:[]}
}
function characterButton(page){
 const selected=page>=0?pageCast(page).ids.map(id=>s.characters.find(c=>c.id===id)):[]
 const sample=selected.find(c=>c.ref)
 const description=page>=0?(selected.map(characterName).join('、')||'选择这一页的出场角色'):s.characters.length+' 个角色 · 创建或编辑三视图'
 return btn(img(sample?.ref||'/rabbitcard.png')+'<div><small>角色库'+(selected.length?' · 本页 '+selected.length+' 个角色':'')+'</small><strong>'+esc(description)+'</strong></div> ›','character-library','hero')
}
function renderCharacterLibrary(){
 const draft=castDraft
 const scroll=modal.querySelector('.cast-list')?.scrollTop??0
 const heading=draft?'<p class="cast-help">'+label(draft.page)+'的出场角色。可以只选一个，也可以让几个角色一起出场。</p>':''
 const modes=draft?'<div class="cast-modes" aria-label="角色选择方式">'+
  ['single','multiple'].map((mode,i)=>'<button data-act="cast-mode:'+mode+'" aria-pressed="'+(draft.mode===mode)+'">'+['单选角色','多选角色'][i]+'</button>').join('')+'</div>':''
 const rows=s.characters.map(c=>{
  const selected=draft?.ids.includes(c.id)
  const preview=img(c.ref||'/rabbitcard.png')
  const name='<strong>'+esc(characterName(c))+'</strong><small>'+(c.ref?'已选三视图':'还没选三视图')+'</small>'
  const choice=draft?
   '<button class="cast-choice" data-act="cast-role:'+c.id+'" aria-pressed="'+selected+'">'+preview+'<span>'+name+'</span><span class="cast-check" aria-hidden="true">'+(selected?'✓':'+')+'</span></button>':
   '<div class="cast-choice">'+preview+'<span>'+name+'</span></div>'
  return '<div class="cast-row">'+choice+btn('编辑三视图','edit-character:'+c.id,'plain')+'</div>'
 }).join('')
 modal.innerHTML='<div class="between"><h2>我的角色库</h2>'+btn('×','close','round')+'</div>'+heading+modes+
 '<div class="cast-list">'+rows+'</div><div class="task-actions">'+btn('＋ 新建角色','create-character','plain')+
 (draft?btn('应用到本页','apply-cast','green'):btn('完成','close','green'))+'</div>'
 modal.querySelector('.cast-list').scrollTop=scroll
}
function openCharacterLibrary(){
 castDraft=s.page>=0?{...pageCast(s.page),page:s.page,changed:false}:null
 renderCharacterLibrary()
 modal.showModal()
}
async function applyCast(){
 if(!castDraft?.changed)return
 const draft=castDraft,{page,mode,ids}=draft
 await requireStudentSaved()
 await api('edit',{page,field:'cast',value:{mode,ids}})
 s.pages[page].cast={mode,ids}
 draft.changed=false
}
let uploading=false,stepEditor=null
const stepKey=()=>s.activeLesson+':'+s.step.id
let slotCursor=null,slotContext=''
const studentSlots=(state=s)=>isDrawKind(state.step.kind)?state.step.slots||[]:[]
const slotWorkKey=(lesson,step,slot)=>lesson+':'+step+(slot?':slot:'+slot:'')
function currentSlot(){const slots=studentSlots();if(slotContext!==stepKey()){slotContext=stepKey();slotCursor=slots[0]?.id??null}if(!slots.some(sl=>sl.id===slotCursor))slotCursor=slots[0]?.id??null;return slots.find(sl=>sl.id===slotCursor)}
const slotKind=(state=s,slot)=>state.step.kind==='character'&&slot===2?'image':state.step.kind
function defaultSlotWork(state,slot){return {prompt:'',refs:[...(state.step.refs||[])],useHero:slotKind(state,slot)==='image'&&!!primaryHero(state),history:[],selected:'',submitted:null}}
function currentWork(slot=currentSlot()?.id){const k=slotWorkKey(s.activeLesson,s.step.id,slot);return s.stepWork[k]??=defaultSlotWork(s,slot)}
function workPayload(){
 const slot=currentSlot()?.id,w=currentWork(slot)
 return {lesson:s.activeLesson,stepId:s.step.id,...(slot?{slot}:{}),prompt:w.prompt,refs:[...w.refs],useHero:!!w.useHero,selected:w.selected}
}
const localSlotJobs=new Map(),slotErrors=new Map()
const slotBusyKey=(slot=currentSlot()?.id,state=s)=>slotWorkKey(state.activeLesson,state.step.id,slot)
const slotBusyNow=(slot=currentSlot()?.id)=>localSlotJobs.has(slotBusyKey(slot))||(s.pendingSlots||[]).includes(slotBusyKey(slot))||(!studentSlots().length&&drawing)
const slotRemaining=()=>Math.max(0,s.quota-s.used-Math.max(s.pending||0,localSlotJobs.size))
function slotNavigation(){const slots=studentSlots();if(!slots.length)return '';const done=slots.filter(sl=>currentWork(sl.id).submitted).length;return '<div class="example"><h3>我的创作 <small>'+done+'/'+slots.length+'</small></h3><div class="book-page-list">'+slots.map(sl=>{const w=currentWork(sl.id),r=w.history.find(x=>x.id===w.selected);return '<button class="book-thumb '+(currentSlot()?.id===sl.id?'active':'')+'" data-act="work-slot:'+sl.id+'" aria-pressed="'+(currentSlot()?.id===sl.id)+'"><span class="book-thumb-image">'+(r?img(r.pic):icon('image'))+'</span><span>'+esc(sl.label)+' '+(slotBusyNow(sl.id)?'<small>生成中</small>':w.submitted?'<small>✓</small>':'')+'</span></button>'}).join('')+'</div></div>'}
async function startSlotGeneration(payload){
 const k=slotBusyKey(payload.slot),scope=draftScopeFor(s),context=stepKey()
 localSlotJobs.set(k,{scope,context});slotErrors.delete(k);render()
 let error
 try{
  await requireStudentSaved()
  if(draftScopeFor(s)!==scope||stepKey()!==context||!s.generationOpen)throw Error('课堂已切换，请重新打开当前作品')
  const result=await api('step-generate',{...payload,expected:expectedFor('step-work',payload),approved:s.live})
  await queue
  if(draftScopeFor(s)===scope&&result.id===s.id){
   if(result.stepWork[k]){s.stepWork[k]=result.stepWork[k];if(draftServer?.id===s.id)draftServer.stepWork[k]=structuredClone(result.stepWork[k])}
   if((result.bookJobRevision||0)>=(s.bookJobRevision||0)){s.bookJobRevision=result.bookJobRevision;s.pendingSlots=result.pendingSlots||[];s.pending=result.pending}
   s.used=Math.max(s.used,result.used);s.quota=result.quota
  }
 }catch(err){error=err;slotErrors.set(k,err.message)}
 finally{localSlotJobs.delete(k);if(draftScopeFor(s)===scope&&stepKey()===context){
   // Do not re-render another slot while a child is typing.
   if(slotBusyKey()===k)render();else{const row=main.querySelector('[data-act="work-slot:'+payload.slot+'"]');if(row){const w=currentWork(payload.slot),selected=w.history.find(r=>r.id===w.selected);row.innerHTML='<span class="book-thumb-image">'+(selected?img(selected.pic):icon('image'))+'</span><span>'+esc(studentSlots().find(sl=>sl.id===payload.slot)?.label||'作品')+(w.submitted?' ✓':'')+'</span>'}updateWorkGuidance()}
   scheduleDraftFlush();toast(error?'生成未完成：'+error.message:'图片画好啦！')
 }}
}
function saveWork(){
 return queueStudentDraft('step-work',workPayload())
}
function thumbnails(paths,removeAction,labels={}){
 return paths.map((path,i)=>'<div class="ref-tile">'+img(path,s.id)+'<span>'+esc(labels[path]||'参考图 '+(i+1))+'</span>'+(removeAction?btn('×',removeAction+':'+i,'remove-ref'):'')+'</div>').join('')
}
function uploadTile(id,text,disabled=false){
 return '<label class="upload-tile'+(disabled?' blocked':'')+'" for="'+id+'">'+icon('upload')+'<span>'+text+'</span><input id="'+id+'" type="file" accept="image/png,image/jpeg,image/webp" multiple '+(disabled?'disabled':'')+'></label>'
}
async function compressImage(file){
 if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>20*1024*1024)throw Error('请选择 20 MB 以内的 JPG、PNG 或 WebP 图片')
 const image=await createImageBitmap(file)
 try{
  const scale=Math.min(1,1024/Math.max(image.width,image.height)),canvas=document.createElement('canvas')
  canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale))
  const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height)
  return canvas.toDataURL('image/jpeg',.88).split(',')[1]
 }finally{image.close()}
}
async function uploadFiles(input,paths,label,context,done,max=6){
 if(uploading)return
 const files=[...input.files]
 if(!files.length)return
 if(files.length+paths.length>max){toast('主角和其他参考图合计最多 6 张');input.value='';return}
 uploading=true;input.disabled=true
 try{
  for(const file of files){
   const data=await compressImage(file)
   const res=await api('upload-material',{data,label,...context})
   paths.push(res.path)
  }
 }catch(e){toast(e.message)}
 finally{uploading=false;done()}
}
const kindNames={text:'文字回答',image:'单图练习',character:'主角创作',outline:'故事规划',book:'绘本创作',read:'阅读展示'}
const isBookKind=kind=>['outline','book'].includes(kind)
const isDrawKind=kind=>['image','character'].includes(kind)
const primaryHero=x=>x.characters?.[0]?.ref||''
function lessonExample(n,step){
 if(step.kind==='character')return {text:'同一只戴红围巾的小兔的正面、侧面、背面。',pic:'/demo-hero.jpg'}
 if(step.kind==='image')return {text:'蓝色星光森林，小兔仰望金色星星。',pic:'/demo-scene-1.jpg'}
 if(step.kind==='book')return {text:'主角和朋友一起走过星光森林。',pic:'/demo-scene-2.jpg'}
 return examples[n-1]||{text:''}
}
let profileWorks=[],assetChoices=[]
function allArtwork(state=s){
 const result=[],seen=new Set()
 for(const [key,w] of Object.entries(state.stepWork||{})){
  const [lesson,step,_,slot]=key.split(':');const works=w.history||[];for(const r of works){if(r?.pic&&!seen.has(r.pic)){seen.add(r.pic);result.push({...r,lesson:Number(lesson),slot:Number(slot)||null})}}
 }
 for(const p of state.pages||[])for(const r of p?.results||[])if(r.pic&&!seen.has(r.pic)){seen.add(r.pic);result.push({...r,lesson:7})}
 for(const r of state.history||[])if(r.pic&&!seen.has(r.pic)){seen.add(r.pic);result.push({...r,lesson:0})}
 return result.sort((a,b)=>(a.lesson||99)-(b.lesson||99)||(b.at||0)-(a.at||0))
}
function showAssetPicker(book=false){
 const refs=book?bookPage().refs:currentWork().refs
 assetChoices=allArtwork().filter(r=>r.pic.startsWith('/art/')&&!refs.includes(r.pic)&&r.pic!==primaryHero(s))
 modal.dataset.kind=book?'book-assets':'work-assets'
 modal.innerHTML='<div class="between"><h2>选择我的作品</h2>'+btn('×','close','round')+'</div><p class="muted">使用之前保存的创作，不必重新上传。</p><div class="profile-work-grid">'+assetChoices.map((r,i)=>btn(img(r.pic)+'<small>'+esc(r.lesson?'第'+r.lesson+'课':'我的作品')+'</small>','asset-pick:'+i,'profile-work')).join('')+'</div>'+(assetChoices.length?'':'<p class="muted">还没有可引用的其他图片。</p>')
 if(!modal.open)modal.showModal()
}
function showProfile(){
 if(s.teacher)return
 modal.dataset.kind='profile'
 const hero=primaryHero(s),progress=bookProgress(s,'book')
 const candidates=allArtwork()
 const unique=new Set()
 profileWorks=candidates.filter(r=>r?.pic).sort((a,b)=>(b.at||0)-(a.at||0)).filter(r=>{if(unique.has(r.pic))return false;unique.add(r.pic);return true})
 modal.innerHTML='<div class="between profile-heading"><div><small>小小星球 · 小作者</small><h2>我的主页</h2></div>'+btn('×','close','round')+'</div>'+
 '<div class="profile-identity"><span class="profile-avatar">'+icon('person')+'</span><div><strong>'+esc(s.name)+'</strong><small>欢迎回来，小作者！</small></div></div>'+
 '<div class="profile-panels"><section class="profile-tile"><h3>我的主角</h3>'+(hero?'<button data-act="profile-hero" class="profile-hero-image">'+img(hero)+'</button><p>创作时可以勾选复用</p>':'<div class="profile-empty">'+icon('star')+'<small>完成主角课程后会出现在这里</small></div>')+'</section><section class="profile-tile"><h3>我的绘本</h3><div class="profile-book-cover">'+(s.pages?.[0]?.pic?img(s.pages[0].pic):icon('book'))+'</div><strong>'+esc(s.title)+'</strong><small>'+progress.done+'/'+progress.total+' 页完成</small><a class="green profile-reader" href="'+(formalStudent?'/reader/?login=1&amp;fresh=1':'/reader/')+'" target="_blank" rel="noopener">翻阅我的绘本 ↗</a></section></div>'+
 '<div id="student-certificate-profile">'+studentCertificateCard()+'</div><section class="profile-gallery"><h3>我的作品库</h3>'+(profileWorks.length?Array.from(new Set(profileWorks.map(r=>r.lesson))).map(n=>'<h4>'+esc(n?'第 '+n+' 课 · '+lessons[n-1]?.title:'其他创作')+'</h4><div class="profile-work-grid">'+profileWorks.map((r,i)=>r.lesson===n?btn(img(r.pic),'profile-work:'+i,'profile-work'):'').join('')+'</div>').join(''):'<p class="muted">完成一次创作后，作品就会出现在这里。</p>')+'</section>'+
 disclosure('账号与设置','<p class="muted">当前登录账号：'+esc(s.login||'')+'</p>'+(localPreview?btn('切换联调学生','preview-switch','plain')+btn('正式登录修改账号或密码','formal-password','plain'):btn('修改账号与密码','change-credentials','plain')+btn('退出账号','logout','plain')),'profile-development')
 if(!modal.open)modal.showModal()
}
function saveBlob(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),15000)}
async function downloadPortfolio(){const r=await fetch(prefix+'/portfolio',{method:'POST',headers:authHeaders(),body:'{}'});if(!r.ok)throw Error('作品集暂时无法下载');saveBlob(await r.blob(),'小小星球-'+s.name+'-作品集.zip')}

let certificateTemplatePromise
function certificateTemplate(){
 if(!certificateTemplatePromise){certificateTemplatePromise=new Promise((resolve,reject)=>{const source=new Image;source.onload=()=>resolve(source);source.onerror=()=>reject(Error('奖状模板暂时无法加载'));source.src='/award.png'}).catch(e=>{certificateTemplatePromise=null;throw e})}
 return certificateTemplatePromise
}
async function drawCertificate(canvas,name){
 const source=await certificateTemplate()
 canvas.width=source.naturalWidth;canvas.height=source.naturalHeight
 const ctx=canvas.getContext('2d');ctx.drawImage(source,0,0)
 ctx.fillStyle='#211812';ctx.textAlign='center';ctx.textBaseline='alphabetic';ctx.font='bold 39px KaiTi, Microsoft YaHei, sans-serif'
 ctx.fillText(name,523,387,180)
}
async function certificateFile(name){
 const c=document.createElement('canvas');await drawCertificate(c,name)
 const blob=await new Promise(resolve=>c.toBlob(resolve,'image/png'))
 if(!blob)throw Error('奖状生成失败，请重试')
 saveBlob(blob,'小小星球-'+name.replace(/[\\/:*?"<>|]/g,'_')+'-小小绘本作家奖状.png')
}
function confetti(host){
 if(!host)return
 host.innerHTML=Array.from({length:64},(_,i)=>{
  const angle=(i*137.508)*Math.PI/180,rad=120+(i%9)*32,dx=Math.cos(angle)*rad,dy=Math.sin(angle)*rad*.7+110
  const colors=['#f6b83e','#f17380','#85cbe9','#8fc9a0','#b8a4e9','#f6d95d']
  return '<i class="certificate-confetti '+(i%7===0?'star-piece':'')+'" style="--x:'+dx.toFixed(1)+'px;--y:'+dy.toFixed(1)+'px;--r:'+((i*73)%720-360)+'deg;--delay:'+((i%11)*18)+'ms;--color:'+colors[i%colors.length]+'"></i>'
 }).join('')
 setTimeout(()=>{if(host.isConnected)host.replaceChildren()},2400)
}
function studentCertificateCard(){
 const award=s.certificate
 if(!award&&s.activeLesson!==8)return ''
 return '<section class="student-certificate-card"><div><h3>🏅 我的电子奖状</h3><p>'+ (award?'恭喜 '+esc(award.name)+' 小作者！老师已发放奖状。':'演讲结束后，等待老师为你颁发专属奖状。')+'</p></div>'+(award?btn('查看奖状','student-certificate','green'):'<small class="muted">待发放</small>')+'</section>'
}
function studentCertificateAction(){return s.certificate?btn('查看我的电子奖状','student-certificate','plain full'):'<p class="certificate-waiting">🏅 演讲结束后由老师发放奖状</p>'}
function refreshStudentCertificateUI(){
 const card=$('student-certificate-profile'),action=$('student-certificate-action')
 if(card)card.innerHTML=studentCertificateCard()
 if(action)action.innerHTML=studentCertificateAction()
}
async function myCertificate(){
 const owner=s.id,sessionKey=key,r=await api('certificate')
 if(s.id!==owner||key!==sessionKey||portal!=='student')return null
 s.certificate=r.certificate;refreshStudentCertificateUI();return r.certificate
}
async function showStudentCertificate(){
 const award=await myCertificate()
 if(!award)return toast('老师还未发放奖状')
 modal.dataset.kind='student-award'
 modal.innerHTML='<div class="between"><div><small>小小星球 · 荣誉时刻</small><h2>'+esc(award.name)+' 的电子奖状</h2></div>'+btn('×','close','round')+'</div><div class="certificate-preview"><canvas id="student-certificate-canvas" aria-label="我的专属电子奖状"></canvas><div class="certificate-confetti-layer" aria-hidden="true"></div></div><div class="task-actions">'+btn('下载电子奖状','download-certificate','green')+btn('返回我的主页','profile','plain')+'</div>'
 if(!modal.open)modal.showModal()
 await drawCertificate($('student-certificate-canvas'),award.name)
 if(modal.dataset.kind==='student-award')confetti(modal.querySelector('.certificate-confetti-layer'))
}
async function downloadCertificate(){
 const award=await myCertificate()
 if(!award)return toast('老师还未发放奖状')
 await certificateFile(award.name)
}

async function downloadArt(pic){if(!pic)return;const r=await fetch(pic.startsWith('/art/')||pic.startsWith('/material/')?prefix+pic:pic,{headers:{...authHeaders(),'X-Student':s.id,'X-Class':s.classId}});if(!r.ok)throw Error('图片暂时无法下载');const b=await r.blob();saveBlob(b,'我的作品.'+(b.type==='image/png'?'png':b.type==='image/webp'?'webp':'jpg'))}
function showProfileImage(pic,title){
 if(!pic)return
 modal.dataset.kind='profile-image'
 modal.innerHTML='<div class="between"><h2>'+esc(title)+'</h2>'+btn('‹ 返回主页','profile','plain')+'</div><div class="profile-large-art">'+img(pic)+'</div>'+btn('下载图片','download-art','plain full');modal.dataset.pic=pic
 if(!modal.open)modal.showModal()
}

let bookCursor=null,bookPreviewChoice=null,bookViewContext=''
const localBookJobs=new Map(),bookErrors=new Map()
const bookJobKey=(page,state=s)=>draftScopeFor(state)+':'+state.activeLesson+':'+state.step.id+':'+page
function activeBookPages(){const pages=new Set(s?.pendingPages||[]);for(const job of localBookJobs.values())if(job.scope===draftScopeFor(s))pages.add(job.page);return pages}
const bookPageBusy=page=>activeBookPages().has(page)
const anyBookBusy=()=>activeBookPages().size>0||!!s.pending
const bookRemaining=()=>Math.max(0,s.quota-s.used-Math.max(activeBookPages().size,s.pending||0))
function applyBookJobStatus(x){if((x.bookJobRevision||0)>=(s.bookJobRevision||0)){s.bookJobRevision=x.bookJobRevision||0;s.pendingPages=x.pendingPages||[];s.pending=x.pending||0}if(x.used!==undefined)s.used=Math.max(s.used||0,x.used);if(x.quota!==undefined)s.quota=x.quota}
function bookPageNav(i){const done=pageComplete(s,i);return '<span class="book-thumb-image">'+bookThumb(s,i)+'</span><span>'+navLabel(i)+' <small data-page-check="'+i+'"'+(done?'':' hidden')+'>✓</small><small class="book-job-badge" data-book-job="'+i+'"'+(bookPageBusy(i)?'':' hidden')+'>生成中</small></span>'}
function updateBookJobUI(page){if(main.dataset.view!=='book')return;const row=main.querySelector('[data-act="book-page:'+page+'"]');if(row)row.innerHTML=bookPageNav(page);updateBookGuidance();const progress=bookProgress(s);if($('book-progress'))$('book-progress').textContent='已完成 '+progress.done+'/'+progress.total+' 页';if($('book-progress-meter')){$('book-progress-meter').value=progress.done;$('book-progress-meter').max=Math.max(1,progress.total)};if($('book-job-summary'))$('book-job-summary').textContent=activeBookPages().size?'· '+activeBookPages().size+' 页生成中':'';if($('book-generation-status'))$('book-generation-status').textContent=s.live?'剩余 '+bookRemaining()+' 张':'示范图片 · 非实时生图（不扣额度）';for(const b of main.querySelectorAll('[data-act=book-page-manager],[data-act=book-add-page],#book-size,#book-title-field,#book-style-field'))b.disabled=anyBookBusy()||submitting||uploading||(b.dataset.act==='book-add-page'&&s.innerPages>=24);for(const i of s.pageOrder){const badge=main.querySelector('[data-book-job="'+i+'"]');if(badge)badge.hidden=!bookPageBusy(i)}}
function pendingBookPreview(p){return bookPreviewChoice?.context===stepKey()+':'+bookCursor?p.results?.find(r=>r.id===bookPreviewChoice.id&&r.id!==p.selected):null}
async function startBookGeneration(payload){
 const jobKey=bookJobKey(payload.page),scope=draftScopeFor(s),context=stepKey()
 const job={scope,page:payload.page,context}
 localBookJobs.set(jobKey,job);bookErrors.delete(jobKey);bookPreviewChoice=null
 payload.layout=payload.page===0?'cover':payload.page===backCover?'pure':'bottom'
 render()
 let result,error
 try{
  await requireStudentSaved()
  if(draftScopeFor(s)!==scope||stepKey()!==context||!s.generationOpen)throw Error('课堂已切换，请重新打开此页')
  result=await api('book-page-generate',{...payload,expected:expectedFor('book-page-work',payload),approved:s.live})
  // Only merge the completed page; never replace another page's unsaved input.
  await queue
  if(draftScopeFor(s)===scope&&result.id===s.id){
   applyBookJobStatus(result)
   if(s.pages[payload.page]&&result.pages[payload.page]){
    const remote=result.pages[payload.page],current=s.pages[payload.page]
    for(const field of ['results','selected','pic','rawPic','integrated'])current[field]=remote[field]
    if(draftServer?.id===s.id&&draftServer.pages[payload.page])Object.assign(draftServer.pages[payload.page],structuredClone(remote))
   }
  }
 }catch(err){error=err;bookErrors.set(jobKey,err.message)}
 finally{
  localBookJobs.delete(jobKey)
  if(draftScopeFor(s)===scope){
   if(main.dataset.view==='book'&&stepKey()===context&&s.practiceOpen){if(bookCursor===payload.page)render();else updateBookJobUI(payload.page)}
   scheduleDraftFlush()
   toast(error?(label(payload.page)+'生成未完成：'+error.message):(label(payload.page)+'画好啦！'))
  }
 }
}
function heroTile(x,checked,action){
 const ref=primaryHero(x)
 return ref?'<button class="hero-pick '+(checked?'hero-selected':'')+'" data-act="'+action+'" aria-pressed="'+!!checked+'">'+img(ref,x.id)+'<span>我的主角</span><i>'+(checked?'✓':'+')+'</i></button>':''
}
function pageComplete(x,i,kind=s.step.kind){
 const q=x.pages[i]||{}
 if(fixedBook(x)){
  if(kind==='outline'){const v=pageOutline(x,i);return isBodyPage(x,i)&&!!(v.text?.trim()&&v.prompt?.trim())}
  const t=templateFields(x,i)
  switch(bookKind(x,i)){
   case 'endpaper':return true
   case 'title':return !!(t.penName?.trim()&&(t.dream?.trim()||t.inspiration?.trim()))
   case 'dedication':return !!t.message?.trim()
   case 'back':return !!t.synopsis?.trim()
   case 'cover':return !!q.pic
   default:return !!(q.pic&&q.text?.trim())
  }
 }
 if(i===0||i===backCover)return kind==='outline'?!!q.text?.trim():!!q.pic
 return kind==='outline'?!!q.text?.trim():!!(q.pic&&(q.text?.trim()||q.layout==='pure'))
}
function bookProgress(x,kind=s.step.kind){
 const ids=fixedBook(x)?workPages(x,kind):bodyPages(x)
 const complete=ids.filter(i=>pageComplete(x,i,kind)).length
 return {done:complete,total:ids.length}
}
function nextMissingPage(){
 const missing=(fixedBook(s)?workPages(s,s.step.kind):bodyPages(s)).filter(i=>!pageComplete(s,i)&&!bookPageBusy(i))
 if(!missing.length)return !fixedBook(s)&&s.step.kind==='book'?[0,backCover].find(i=>!pageComplete(s,i)&&!bookPageBusy(i)):undefined
 const pos=s.pageOrder.indexOf(bookCursor)
 return missing.find(i=>s.pageOrder.indexOf(i)>pos)??missing[0]
}
function generationProblem(context){return generationError?.context===context?generationError.message:''}
function drawErrorContext(page=null){return stepKey()+':'+(page===null?'single':page)}
function expectedFor(action,payload){return serverDraftFields({action,kind:s.step.kind,lesson:s.activeLesson,stepId:s.step.id,payload},draftServer)??undefined}
function updateBookGuidance(){
 if(fixedBook(s)&&(s.step.kind==='outline'||templateKind(s,bookCursor)))return updateFixedGuidance()
 const p=bookPage(),progress=bookProgress(s),outline=s.step.kind==='outline',preview=pendingBookPreview(p),missing=nextMissingPage(),completed=progress.total>0&&progress.done===progress.total
 const next=main.querySelector('[data-act=book-next-missing]')
 if(next){next.hidden=missing===undefined;next.textContent=completed?(missing===undefined?'':'去检查'+label(missing)):'去完成下一页'}
 const selectedResult=p.results?.find(r=>r.id===p.selected)
 const authorChanged=fixedBook(s)&&bookCursor===0&&selectedResult?.generatedAuthor!==undefined&&selectedResult.generatedAuthor!==(templateFields(s,s.specialPageIds.title).penName||s.name)
 const textChanged=!!selectedResult?.integrated&&(selectedResult.generatedText!==p.text||(bookCursor===0&&selectedResult.generatedTitle!==s.title))
 const hint=$('book-action-hint')
 if(hint){const failure=bookErrors.get(bookJobKey(bookCursor))||generationProblem(drawErrorContext(bookCursor));hint.classList.toggle('generation-failure',!!failure);hint.textContent=bookPageBusy(bookCursor)?'本页正在生成，可以先去其他书页继续创作。':failure?'生成未完成：'+failure+'（可再次生成）':preview?'先确认这张图片。':!outline&&p.refs.length+Number(!!p.useHero&&!!primaryHero(s))>bookRefLimit(s,bookCursor)?'固定画风或字体参考已自动占用参考位，请移除额外参考图。':authorChanged?'作者笔名已变更，请检查封面署名；需要时再生成本页。':!outline&&textChanged?'故事文字已修改，图片仍是旧文字；需要时请重新生成本页。':!outline&&!p.prompt?.trim()&&!pageComplete(s,bookCursor)?'先填写画面描述。':!outline&&!p.pic?'生成图片后，在下面挑选。':!pageComplete(s,bookCursor)&&isBodyPage(s,bookCursor)?'请完成这一页的内容。':completed?(outline?'故事规划已完成，可以进入绘本创作。':missing!==undefined?'正文已完成，封面或封底还需检查。':'所有书页已检查，可以提交。'):'这一页已完成，可以继续下一页。'}
 const draw=main.querySelector('[data-act=book-draw]')
 if(draw){draw.disabled=drawing||submitting||uploading||bookPageBusy(bookCursor)||(!activeBookPages().size&&s.pending)||!s.generationOpen||!p.prompt?.trim()||p.refs.length+Number(!!p.useHero&&!!primaryHero(s))>bookRefLimit(s,bookCursor)||(s.live&&bookRemaining()<=0)||!!preview;draw.textContent=bookPageBusy(bookCursor)?'正在画这一页…':'✦ 生成图文绘本页'
  draw.classList.toggle('green',!preview&&!completed);draw.classList.toggle('secondary',!!preview||completed)}
 const send=main.querySelector('[data-act=book-submit]')
 if(send){send.disabled=drawing||submitting||uploading||anyBookBusy()||!!preview||!completed;send.classList.toggle('green',completed&&!preview);send.classList.toggle('secondary',!completed||!!preview)}
 for(const i of s.pageOrder){const mark=main.querySelector('[data-page-check="'+i+'"]');if(mark)mark.hidden=!pageComplete(s,i)}
}
function updateWorkGuidance(){
 const w=currentWork(),imageTask=isDrawKind(s.step.kind),selected=w.history.find(x=>x.id===w.selected),hasPrompt=!!w.prompt.trim()
 const draw=main.querySelector('[data-act=step-draw]'),submit=main.querySelector('[data-act=step-submit]')
 if(draw)draw.disabled=!hasPrompt||!s.generationOpen||slotBusyNow()||submitting||uploading||w.refs.length+Number(!!w.useHero&&!!primaryHero(s))>(s.referenceLimit||6)||(s.live&&slotRemaining()<=0)||(s.step.kind==='character'&&currentSlot()?.id===2&&!primaryHero(s))
 if(submit)submit.disabled=!hasPrompt||submitting||slotBusyNow()||uploading||(imageTask&&!selected)
 const hint=$('step-action-hint')
 if(hint){const failure=slotErrors.get(slotBusyKey())||w.lastError||generationProblem(drawErrorContext());hint.classList.toggle('generation-failure',!!failure);hint.textContent=failure?'生成未完成：'+failure+'（可再次生成）':w.refs.length+Number(!!w.useHero&&!!primaryHero(s))>(s.referenceLimit||6)?'画风参考已自动占用一张，请移除一张额外参考图。':!hasPrompt?'先填写'+(imageTask?'提示词。':'我的回答。'):imageTask&&!selected?'生成图片后，再选一张提交。':w.submitted?'作业已交，如有修改可以重新提交。' :'可以提交作业。'}
}

function templateVisual(x,i){
 const q=x.pages[i]||{},kind=bookKind(x,i),t=templateFields(x,i),pictures=templatePictures(q)
 const art=pictures.length?'<div class="fixed-template-art">'+pictures.map(pic=>img(pic,x.id)).join('')+'</div>':''
 const prefix='<div class="page-visual fixed-template-page fixed-template-'+kind+'"'+paperStyle(x)+'>'
 if(kind==='endpaper')return prefix+'<div class="fixed-endpaper" style="background-color:'+templateColor(q)+'">'+art+'</div></div>'
 if(kind==='title')return prefix+'<div class="fixed-template-content"><small class="fixed-template-kicker">关于小作者</small><h3>'+esc(t.penName||'小作者')+'</h3>'+(t.age?'<p class="fixed-template-meta">年龄 · '+esc(t.age)+' 岁</p>':'')+(t.dream?'<p><b>梦想</b><br>'+esc(t.dream)+'</p>':'')+(t.inspiration?'<p><b>创作灵感</b><br>'+esc(t.inspiration)+'</p>':'')+art+'</div></div>'
 if(kind==='dedication')return prefix+'<div class="fixed-template-content centered"><small class="fixed-template-kicker">小作者寄语</small>'+art+'<p>'+esc(t.message||'想对读者说的话……')+'</p><small>'+esc(x.name||'小作者')+'</small></div></div>'
 return prefix+'<div class="fixed-template-content centered">'+art+'<small class="fixed-template-kicker">故事简介</small><p>'+esc(t.synopsis||'在这里写书的简介')+'</p><div class="fixed-template-brand">✧ 小小星球</div></div></div>'
}
function pageVisual(x,i,previewPic=''){
 if(templateKind(x,i))return templateVisual(x,i)
 const p=x.pages[i]||{},layout=i===0?'cover':p.layout||'bottom',candidate=previewPic?p.results?.find(r=>r.pic===previewPic):null,integrated=previewPic?!!candidate?.integrated:!!p.integrated,legacy=integrated||(!previewPic&&p.pic&&!p.rawPic),pic=previewPic||p.pic
 const art=pic?img(pic,x.id):'<span class="book-empty-art">✧<br>等待这一页的插画</span>'
 if(legacy)return '<div class="page-visual legacy'+(integrated?' integrated-page':'')+'"'+paperStyle(x)+'>'+art+'</div>'
 const words=i===0?'<strong>'+esc(x.title)+'</strong>'+(p.text?'<span class="cover-subtitle">'+esc(p.text)+'</span>':'')+'<span>'+esc(x.name)+' · 小作者</span>' : '<span>'+esc(p.text||(i===backCover?'读完啦':'这一页的故事'))+'</span>'
 return '<div class="page-visual layout-'+layout+((p.text||'').length>160?' very-long':(p.text||'').length>90?' long-text':'')+'"'+paperStyle(x)+'><div class="page-illustration">'+art+'</div>'+(layout==='pure'?'':'<div class="page-words">'+words+'</div>')+'</div>'
}
function bookPage(){
 const ids=workPages(s,s.step.kind),ctx=stepKey()
 if(fixedBook(s)&&bookViewContext&&bookViewContext!==ctx){bookCursor=ids[0];bookPreviewChoice=null}
 bookViewContext=ctx
 if(!ids.includes(bookCursor))bookCursor=fixedBook(s)?(ids.includes(s.lastBookPage)?s.lastBookPage:ids[0]):(ids.includes(s.lastBookPage)&&isBodyPage(s,s.lastBookPage)?s.lastBookPage:bodyPages(s)[0]??0)
 const q=s.pages[bookCursor]
 if(fixedBook(s)&&s.step.kind==='outline')return q.outline??={text:'',prompt:'',shot:''}

 if(templateKind(s,bookCursor)){q.template=templateFields(s,bookCursor);q.templatePics=templatePictures(q);return q}
 const p=q
 p.results??=[];p.selected??='';p.layout??=bookCursor===0?'cover':bookCursor===backCover?'pure':'bottom'
 if(s.step.kind==='book'){
  p.refs??=[...s.step.refs]
  p.useHero??=!!primaryHero(s)&&p.refs.length<bookRefLimit(s,bookCursor)
 }
 return p
}
function bookPayload(){
 const p=bookPage()
 const context={lesson:s.activeLesson,stepId:s.step.id,page:bookCursor}
 if(fixedBook(s)&&s.step.kind==='outline')return {...context,text:p.text||'',prompt:p.prompt||'',shot:p.shot||''}
 if(templateKind(s,bookCursor))return {...context,template:structuredClone(p.template),templatePics:[...p.templatePics]}
 return {...context,text:p.text||'',prompt:p.prompt||'',refs:[...(p.refs||[])],useHero:!!p.useHero,layout:p.layout,selected:p.selected||'',...(fixedBook(s)?{shot:p.shot||''}:{})}
}
function saveBookPage(){
 return queueStudentDraft('book-page-work',bookPayload())
}
function saveBookTitle(){
 const title=s.title,lesson=s.activeLesson,stepId=s.step.id
 return queueStudentDraft('book-meta',{title,bookStyle:s.bookStyle||'',lesson,stepId})
}
function updateBookCanvas(){
 if(fixedBook(s)&&(s.step.kind==='outline'||templateKind(s,bookCursor))){
  if($('book-canvas'))$('book-canvas').innerHTML=s.step.kind==='outline'?outlineCard(s,bookCursor):templateVisual(s,bookCursor)
  const row=main.querySelector('[data-act="book-page:'+bookCursor+'"]');if(row)row.innerHTML=bookPageNav(bookCursor)
  return updateFixedGuidance()
 }
 if($('book-canvas'))$('book-canvas').innerHTML=pageVisual(s,bookCursor,pendingBookPreview(bookPage())?.pic||'')
 if($('book-progress')){const p=bookProgress(s);$('book-progress').textContent='已完成 '+p.done+'/'+p.total+' 页';if($('book-progress-meter')){$('book-progress-meter').value=p.done;$('book-progress-meter').max=Math.max(1,p.total)}}
 updateBookGuidance()
}
function bookThumb(x,i){
 const q=x.pages[i]||{},pic=q.pic
 if(fixedBook(x)&&x===s&&s.step.kind==='outline')return '<span class="thumb-placeholder outline-thumb">'+String(bodyPages(x).indexOf(i)+1).padStart(2,'0')+'</span>'
 if(templateKind(x,i))return pic?'<span class="thumb-composition thumb-legacy"'+paperStyle(x)+'><span class="thumb-art">'+img(pic,x.id)+'</span></span>':'<span class="thumb-placeholder fixed-template-thumb '+bookKind(x,i)+'">'+({endpaper:'✦',title:'✎',dedication:'♡',back:'◇'}[bookKind(x,i)])+'</span>'
 if(!pic)return '<span class="thumb-placeholder">'+(i===0?'★':i===backCover?'◇':x.pageOrder.indexOf(i))+'</span>'
 const layout=q.rawPic&&!q.integrated?(i===0?'cover':q.layout||'bottom'):'legacy'
 return '<span class="thumb-composition thumb-'+layout+'"'+paperStyle(x)+'><span class="thumb-art">'+img(pic,x.id)+'</span>'+(['pure','legacy'].includes(layout)?'':'<span class="thumb-lines" aria-hidden="true"></span>')+'</span>'
}
function showBookAssignment(){
 const n=s.activeLesson,step=s.step,lesson=lessons[n-1],example=lessonExample(n,step)
 const pictures=step.examples?.length?step.examples:(!step.example&&step.id===1&&example.pic?[example.pic]:[])
 const description=step.example||(step.id===1?example.text:'')
 modal.dataset.kind='assignment'
 modal.setAttribute('aria-labelledby','assignment-title')
 modal.innerHTML='<div class="between"><div><small>第 '+n+' 课 · '+esc(stepTitle(n,step))+'</small><h2 id="assignment-title">作业要求</h2></div>'+btn('×','close','round')+'</div><p class="assignment-modal-task">'+esc(step.task||lesson.task)+'</p>'+((description||pictures.length)?'<h3>老师的示例</h3>'+(description?'<p class="assignment-modal-description">'+esc(description)+'</p>':'')+(pictures.length?'<div class="assignment-modal-grid">'+pictures.map(pic=>img(pic)).join('')+'</div>':''):'')+'<div class="assignment-modal-footer">'+btn('知道了','close','green')+'</div>'
 if(!modal.open)modal.showModal()
}
async function mutateBookPage(operation,options={}){
 if(fixedBook(s)||drawing||submitting||uploading||anyBookBusy()||!s.practiceOpen||!isBookKind(s.step.kind))return
 submitting=true
 if(modal.open)modal.querySelectorAll('button').forEach(b=>b.disabled=true)
 try{
  await requireStudentSaved()
  s=await api('book-page-edit',{lesson:s.activeLesson,stepId:s.step.id,operation,...options})
  bookPreviewChoice=null;bookCursor=s.lastBookPage
  if(modal.open)modal.close()
  toast({add:'已添加一页',remove:'已移出书页，可随时恢复',move:'书页顺序已调整',restore:'已恢复书页'}[operation])
 }catch(e){toast(e.message);if(modal.open)modal.close()}
 finally{submitting=false;render()}
}
function showBookPageManager(){
 if(fixedBook(s))return
 const ids=bodyPages(s),index=ids.indexOf(bookCursor),archived=s.archivedPageIds||[]
 const hasContent=id=>{const p=s.pages[id]||{};return !!(p.text||p.pic||p.prompt||p.results?.length||p.cast?.ids?.length||p.refs?.length||s.recordedPageIds?.includes(id))}
 const contentPages=archived.filter(hasContent),blankPages=archived.filter(id=>!hasContent(id))
 modal.dataset.kind='page-manager'
 modal.setAttribute('aria-labelledby','page-manager-title')
 const control=(text,act,disabled=false)=>'<button type="button" class="plain" data-act="'+act+'"'+(disabled?' disabled':'')+'>'+text+'</button>'
 modal.innerHTML='<div class="between"><h2 id="page-manager-title">管理书页</h2>'+btn('×','close','round')+'</div><p class="page-manager-intro">封面和封底始终保留。正文顺序可以调整，移出的书页可恢复，文字、图片和录音不会丢失。</p><section class="page-manager-current"><h3>'+label(bookCursor)+'</h3><div class="task-actions">'+control('向前移动','book-move:-1',index<=0)+control('向后移动','book-move:1',index<0||index===ids.length-1)+control('移出本页','book-remove-page',index<0||ids.length<=1)+'</div></section><section class="page-manager-archive"><h3>已移出的书页（'+archived.length+'）</h3>'+(archived.length?'<div class="archive-list">'+contentPages.map(page=>{const q=s.pages[page]||{};return '<div class="archive-row">'+(q.pic?img(q.pic):'<span class="archive-placeholder">'+icon('file')+'</span>')+'<span>'+esc((q.text||q.prompt||'已编辑正文').slice(0,42))+(s.recordedPageIds?.includes(page)?' · 有录音':'')+'</span>'+control('恢复','book-restore:'+page,ids.length>=24)+'</div>'}).join('')+(blankPages.length?'<div class="archive-row"><span class="archive-placeholder">'+icon('file')+'</span><span>空白正文 · '+blankPages.length+' 页</span>'+control('恢复一页','book-restore:'+blankPages[0],ids.length>=24)+'</div>':'')+'</div>':'<p class="muted">没有移出的书页。</p>')+'</section>'
 if(!modal.open)modal.showModal()
}
const shots=['','远景','中景','近景']
function shotField(value){
 return '<div class="book-field fixed-shot"><label for="book-shot">景别 <small>选填</small></label><select id="book-shot">'+shots.map(x=>'<option value="'+x+'"'+(x===(value||'')?' selected':'')+'>'+ (x||'由 AI 决定')+'</option>').join('')+'</select><small>远景看环境，中景看动作，近景看细节。</small></div>'
}
const outlinePhase=(x,i)=>{const pos=bodyPages(x).indexOf(i);return pos<3?'开端':pos<7?'发展':pos<9?'高潮':'结局'}
function outlineCard(x,i){
 const q=pageOutline(x,i)
 return '<article class="outline-paper"><div class="between"><span class="outline-tag">'+outlinePhase(x,i)+'</span><small>'+outlineLabel(i,x)+'</small></div><div class="outline-paper-body"><h3>故事文字</h3><p class="'+(q.text?'':'outline-empty')+'">'+esc(q.text||'在这里写下故事情节')+'</p><h3>画面描述</h3><p class="'+(q.prompt?'':'outline-empty')+'">'+esc(q.prompt||'在这里描述角色、场景和动作')+'</p><h3>景别</h3><p>'+esc(q.shot||'未选择 · 由 AI 决定')+'</p></div><small>对应绘本第 '+(bodyPages(x).indexOf(i)+4)+' 页</small></article>'
}
function fixedBookSettings(open=false){
 return '<div class="book-info"><div class="book-info-head"><b>我的绘本 <small class="book-format-label">'+esc(formatOf(s).name)+'</small></b><a class="book-preview-link" href="'+(formalStudent?'/reader/?login=1&amp;fresh=1':'/reader/')+'" target="_blank" rel="noopener">'+icon('book')+' 预览</a></div><details class="ui-disclosure book-metadata"'+(open?' open':'')+'><summary><span id="book-metadata-title">'+esc(s.title||'未命名绘本')+'</span><small>16 页</small></summary><div class="disclosure-body"><div class="book-title-group"><label for="book-title-field">书名</label><input id="book-title-field" maxlength="36" value="'+esc(s.title)+'"><label for="book-style-field">全书画风（选填）</label><input id="book-style-field" maxlength="150" placeholder="例如：蜡笔、剪纸、水彩……" value="'+esc(s.bookStyle||'')+'"></div></div></details></div>'
}
function fixedBookNavigation(outline){
 const progress=bookProgress(s)
 return '<aside class="card book-pages">'+btn(icon('file')+' 作业要求','book-assignment','plain book-task-button')+'<div class="book-pages-heading"><h2>'+(outline?'故事分镜':'书页')+'</h2><div class="book-progress-inline"><small id="book-progress">已完成 '+progress.done+'/'+progress.total+' 页</small><small id="book-job-summary">'+(activeBookPages().size?'· '+activeBookPages().size+' 页生成中':'')+'</small><progress id="book-progress-meter" aria-label="完成进度" value="'+progress.done+'" max="'+progress.total+'"></progress>'+btn('去完成下一页','book-next-missing','plain book-next-missing')+'</div></div><div class="book-page-list">'+workPages(s,s.step.kind).map(i=>'<button data-act="book-page:'+i+'" class="book-thumb '+(i===bookCursor?'active':'')+'" aria-pressed="'+(i===bookCursor)+'">'+bookPageNav(i)+'</button>').join('')+'</div><small class="fixed-page-note">'+(outline?'11 页正文分镜，不需要生图':'全书固定 16 页')+'</small></aside>'
}
function fixedSubmitArea(outline){
 const isSubmitted=!!currentWork().submitted
 return '<div class="book-submit-area"><small id="book-action-hint" role="status"></small>'+btn('保存并继续','book-save-next','plain full')+btn(submitting?'提交中…':isSubmitted?'重新提交':outline?'提交故事规划':'提交绘本','book-submit','secondary full')+'</div>'
}
function updateFixedGuidance(){
 const outline=s.step.kind==='outline',progress=bookProgress(s),done=progress.done===progress.total,missing=nextMissingPage()
 const meter=$('book-progress-meter');if(meter){meter.max=progress.total;meter.value=progress.done}
 if($('book-progress'))$('book-progress').textContent='已完成 '+progress.done+'/'+progress.total+' 页'
 if($('book-job-summary'))$('book-job-summary').textContent=activeBookPages().size?'· '+activeBookPages().size+' 页生成中':''
 for(const i of workPages(s,s.step.kind)){const mark=main.querySelector('[data-page-check="'+i+'"]');if(mark)mark.hidden=!pageComplete(s,i)}
 const next=main.querySelector('[data-act=book-next-missing]');if(next)next.hidden=missing===undefined
 const hint=$('book-action-hint');if(hint)hint.textContent=done?(outline?'11 页分镜全部完成，可以提交。':'16 页全部完成，可以提交。'):pageComplete(s,bookCursor)?'本页已完成，可以继续下一页。':outline?'留下故事文字和画面描述，就完成了这一页。':'填好本页文字即可；插画可以选用已有作品。'
 const submit=main.querySelector('[data-act=book-submit]');if(submit){submit.disabled=!done||submitting||uploading||anyBookBusy();submit.classList.toggle('green',done);submit.classList.toggle('secondary',!done)}
 const saveNext=main.querySelector('[data-act=book-save-next]');if(saveNext){saveNext.disabled=submitting||uploading;saveNext.textContent=workPages(s,s.step.kind).at(-1)===bookCursor?'保存本页':'保存并继续'}
}
function renderFixedOutline(){
 const q=bookPage(),locked=submitting||uploading
 main.dataset.view='book';main.dataset.bookStage='outline';studentShell(true)
 main.innerHTML='<div class="book-studio fixed-outline-studio">'+fixedBookNavigation(true)+'<section class="card book-center"><div class="between book-canvas-heading"><h2>我的故事构思</h2><small id="saved">'+(currentWork().submitted?'已交故事规划':'')+'</small></div><div class="fixed-idea-panel">'+voiceField('story-idea','先想一想完整故事（选填）',s.storyIdea||'',1000,'谁？在哪里？想做什么？遇到什么困难？最后怎么样？','book-field')+'</div><div id="book-canvas">'+outlineCard(s,bookCursor)+'</div></section><section class="card book-editor"><h2>'+outlineLabel(bookCursor)+' · 编辑分镜</h2><small class="muted">写好这一页，下一节课直接画成插图。</small>'+voiceField('book-text','故事文字',q.text||'',300,'读者会看到的文字……','book-field')+voiceField('book-prompt','画面描述',q.prompt||'',600,'谁、在哪里、正在做什么？','book-field')+shotField(q.shot)+fixedSubmitArea(true)+'</section></div>'
 const idea=$('story-idea');idea.disabled=locked;idea.oninput=()=>{s.storyIdea=idea.value;$('story-idea-length').textContent=idea.value.length+' 字';queueStudentDraft('book-meta',{lesson:s.activeLesson,stepId:s.step.id,storyIdea:idea.value})}
 const text=$('book-text'),prompt=$('book-prompt'),shot=$('book-shot')
 for(const el of [text,prompt,shot])el.disabled=locked
 text.oninput=()=>{q.text=text.value;$('book-text-length').textContent=q.text.length+' 字';saveBookPage();updateBookCanvas()}
 prompt.oninput=()=>{q.prompt=prompt.value;$('book-prompt-length').textContent=q.prompt.length+' 字';saveBookPage();updateBookCanvas()}
 shot.onchange=()=>{q.shot=shot.value;saveBookPage();updateBookCanvas()}
 for(const b of main.querySelectorAll('[data-act^="book-page:"]'))b.disabled=locked
 updateFixedGuidance();renderStudentNotices();viewMotion('book:'+s.activeLesson+':'+s.step.id,String(bookCursor))
}
const templatePictureLimit=()=>bookKind(s,bookCursor)==='title'?2:1
function showTemplateAssetPicker(){
 const q=bookPage(),chosen=new Set(templatePictures(q)),hero=primaryHero(s)
 assetChoices=allArtwork().filter(r=>r.pic&&!chosen.has(r.pic))
 if(hero&&!chosen.has(hero)&&!assetChoices.some(r=>r.pic===hero))assetChoices.unshift({pic:hero,lesson:1})
 modal.dataset.kind='template-assets'
 modal.innerHTML='<div class="between"><h2>选择已有插画</h2>'+btn('×','close','round')+'</div><p class="muted">不会消耗生图额度。</p><div class="profile-work-grid">'+assetChoices.map((r,i)=>btn(img(r.pic)+'<small>'+esc(r.lesson?'第'+r.lesson+'课':'我的作品')+'</small>','template-asset-pick:'+i,'profile-work')).join('')+'</div>'+(assetChoices.length?'':'<p class="muted">还没有可选图片，也可以直接上传。</p>')
 if(!modal.open)modal.showModal()
}
function templateEditor(x,id){
 const kind=bookKind(x,id),t=templateFields(x,id),max=templatePictureLimit(),q=x.pages[id],pics=templatePictures(q)
 const field=(key,label,max,placeholder,multi=true)=>multi?voiceField('template-'+key,label,t[key]||'',max,placeholder,'book-field'):'<div class="book-field"><label for="template-'+key+'">'+label+'</label><input id="template-'+key+'" maxlength="'+max+'" value="'+esc(t[key]||'')+'" placeholder="'+placeholder+'"></div>'
 let fields=''
 if(kind==='endpaper')fields='<div class="book-field"><label for="template-color">环衬底色</label><div class="template-color-row"><input type="color" id="template-color" value="'+templateColor(q)+'"><small>留白也很好看，任选一种浅色。</small></div><div class="template-swatch-row">'+['#F7F1DF','#FFFFFF','#E8F2DF','#DCEBF5','#F5E3DE','#F2E7F6'].map(color=>'<button type="button" class="template-swatch" data-act="template-color:'+color+'" style="--swatch:'+color+'" aria-label="选用 '+color+' 色" aria-pressed="'+(templateColor(q).toUpperCase()===color)+'"></button>').join('')+'</div></div>'
 if(kind==='title')fields=field('penName','作者笔名',24,'我的笔名',false)+field('age','年龄（选填）',2,'岁',false)+field('dream','我的梦想（梦想或灵感任选一项）',60,'我想成为……')+field('inspiration','创作灵感（梦想或灵感任选一项）',120,'我为什么想写这本书？')
 if(kind==='dedication')fields=field('message','小作者寄语',160,'我想对读者说……')
 if(kind==='back')fields=field('synopsis','故事简介',160,'用几句话介绍这本书')
 const hero=primaryHero(s)
 return fields+'<div class="book-field"><div class="between"><h3>'+(kind==='title'?'主角和配角插画':'装饰插画')+' <small>选填</small></h3><small>'+pics.length+'/'+max+'</small></div><div class="reference-strip">'+thumbnails(pics,'template-remove')+uploadTile('template-upload','上传插画',pics.length>=max||uploading)+'</div><div class="template-picture-actions">'+(hero&&!pics.includes(hero)&&pics.length<max?btn('使用我的主角','template-hero','plain'):'')+btn('从我的作品选择','template-assets','plain')+'</div><small>直接使用以前的插画，无需重新生图。</small></div>'
}
function renderFixedTemplate(){
 const open=!!main.querySelector('.book-metadata[open]'),q=bookPage(),kind=bookKind(s,bookCursor),locked=submitting||uploading
 main.dataset.view='book';main.dataset.bookStage='illustration';studentShell(true)
 main.innerHTML='<div class="book-studio">'+fixedBookNavigation(false)+'<section class="card book-center"><div class="between book-canvas-heading"><h2>'+label(bookCursor)+'</h2><small id="saved">'+(currentWork().submitted?'整本作业已交':'')+'</small></div><div id="book-canvas">'+templateVisual(s,bookCursor)+'</div></section><section class="card book-editor">'+fixedBookSettings(open)+'<h2>'+templateNames[kind]+' · 编辑模板</h2><small class="muted">文字直接排版，修改不消耗生图额度。</small>'+templateEditor(s,bookCursor)+fixedSubmitArea(false)+'</section></div>'
 for(const key of Object.keys(q.template)){
  const input=$('template-'+key);if(!input)continue
  input.disabled=locked;input.oninput=()=>{q.template[key]=input.value;if($('template-'+key+'-length'))$('template-'+key+'-length').textContent=input.value.length+' 字';saveBookPage();updateBookCanvas()}
 }
 $('book-title-field').disabled=anyBookBusy()||locked
 $('book-title-field').oninput=e=>{s.title=e.target.value;if($('book-metadata-title'))$('book-metadata-title').textContent=s.title||'未命名绘本';saveBookTitle()}
 $('book-style-field').disabled=anyBookBusy()||locked;$('book-style-field').oninput=e=>{s.bookStyle=e.target.value;saveBookTitle()}
 $('template-upload').onchange=e=>uploadFiles(e.currentTarget,q.templatePics,'学生参考图',{lesson:s.activeLesson,stepId:s.step.id},()=>{q.templatePic=q.pic=q.templatePics[0]||'';saveBookPage();render()},templatePictureLimit())
 for(const b of main.querySelectorAll('[data-act^="book-page:"],[data-act^="template-remove:"],[data-act=template-assets],[data-act=template-hero]'))b.disabled=locked||(b.dataset.act==='template-assets'&&q.templatePics.length>=templatePictureLimit())
 updateFixedGuidance();renderStudentNotices();viewMotion('book:'+s.activeLesson+':'+s.step.id,String(bookCursor))
}

function renderBook(){
 bookPage()
 if(fixedBook(s)&&s.step.kind==='outline')return renderFixedOutline()
 if(templateKind(s,bookCursor))return renderFixedTemplate()
 const metadataWasOpen=!!main.querySelector('.book-metadata[open]')
 const p=bookPage(),n=s.activeLesson,step=s.step,outline=step.kind==='outline',lesson=lessons[n-1],example=lessonExample(n,step)
 const progress=bookProgress(s),locked=false,sub=currentWork().submitted,hero=primaryHero(s)
 const exampleImages=step.examples?.length?step.examples:(!step.example&&step.id===1&&example.pic?[example.pic]:[]) 
 const selected=p.results.find(r=>r.id===p.selected),preview=pendingBookPreview(p)
 const refs=p.refs||[]
 const busyNow=drawing||submitting||uploading||bookPageBusy(bookCursor)||(!activeBookPages().size&&s.pending)
 const bookLocked=drawing||submitting||uploading||anyBookBusy()
 main.dataset.view='book';main.dataset.bookStage=outline?'outline':'illustration';studentShell(true)
 const nav=workPages(s,step.kind).map(i=>{
  const q=s.pages[i],done=outline?q.text.trim():q.pic&&(q.text.trim()||q.layout==='pure'||i===0||i===backCover)
  return '<button data-act="book-page:'+i+'" class="book-thumb '+(i===bookCursor?'active':'')+'" aria-pressed="'+(i===bookCursor)+'">'+bookPageNav(i)+'</button>'
 }).join('')
 const reference=outline?'':'<div class="book-field"><div class="between"><h3>参考图 <small>选填</small></h3><small>'+(refs.length+Number(!!p.useHero&&!!hero))+'/'+bookRefLimit(s,bookCursor)+(s.styleLocked?' · 画风已锁定':'')+(s.bodyFontLocked&&isBodyPage(s,bookCursor)?' · 字体已锁定':'')+'</small></div><div class="reference-strip book-refs">'+(hero?heroTile(s,p.useHero,'book-toggle-hero'):'')+thumbnails(refs,'book-remove-ref',step.referenceLabels)+uploadTile('book-upload','上传图片',refs.length+Number(!!p.useHero&&!!hero)>=bookRefLimit(s,bookCursor)||busyNow)+'</div>'+
 (step.refs.some(path=>!refs.includes(path))?disclosure('老师的其他素材',step.refs.filter(path=>!refs.includes(path)).map(path=>btn('＋ '+esc(step.referenceLabels[path]||'老师参考图'),'book-add-ref:'+step.refs.indexOf(path),'plain')).join(''),'teacher-extra'):'')+btn('从我的作品选择','book-assets','plain')+'</div>'
 const storyLabel=bookCursor===0?'封面副标题（选填）':bookCursor===backCover?'封底文字（选填）':'故事文字'
 const settings=fixedBook(s)?fixedBookSettings(metadataWasOpen):'<div class="book-info"><div class="book-info-head"><b>我的绘本 <small class="book-format-label">'+esc(formatOf(s).name)+'</small></b><a class="book-preview-link" href="'+(formalStudent?'/reader/?login=1&amp;fresh=1':'/reader/')+'" target="_blank" rel="noopener">'+icon('book')+' 预览</a></div><details class="ui-disclosure book-metadata"'+(metadataWasOpen||!s.innerPages||outline?' open':'')+'><summary><span id="book-metadata-title">'+esc(s.title||'未命名绘本')+'</span><small>'+s.innerPages+' 页</small></summary><div class="disclosure-body"><div class="book-title-group"><label for="book-title-field">书名</label><input id="book-title-field" maxlength="36" value="'+esc(s.title)+'"><label for="book-size">正文</label><select id="book-size">'+(!s.innerPages?'<option value="0" selected disabled>未设置</option>':'')+(s.innerPages>24?[...Array.from({length:24},(_,i)=>i+1),s.innerPages]:Array.from({length:24},(_,i)=>i+1)).map(v=>'<option value="'+v+'" '+(v===s.innerPages?'selected':'')+'>'+v+' 页</option>').join('')+'</select><label for="book-style-field">全书画风（选填）</label><input id="book-style-field" maxlength="150" placeholder="例如：蜡笔、剪纸、水彩……" value="'+esc(s.bookStyle||'')+'"></div></div></details></div>'
 const candidates=outline?'':'<div class="book-candidate-panel"><div class="between candidate-heading"><h3>候选图片'+(p.results.length?'（'+p.results.length+'）':'')+'</h3>'+(preview?'<span class="candidate-unconfirmed">待确定</span>':selected?'<span class="candidate-confirmed">✓ 已选定</span>':'')+'</div>'+(p.results.length?'<div class="studio-history book-candidates">'+p.results.map((r,i)=>'<button type="button" data-act="book-pick:'+esc(r.id)+'" aria-label="候选图片 '+(i+1)+(r.id===p.selected?'，已选定':'')+'" aria-pressed="'+(preview?r.id===preview.id:r.id===p.selected)+'" class="'+(r.id===(preview?.id||p.selected)?'chosen':'')+'">'+img(r.pic)+(r.id===p.selected?'<span class="candidate-mark" aria-hidden="true">✓</span>':'')+'</button>').join('')+'</div>':'<p class="candidate-empty">生成图片后，在这里挑选。</p>')+(preview?'<div class="candidate-actions">'+btn('取消','book-cancel-pick','plain')+btn('确定使用这张图','book-confirm-pick','green')+'</div>':'')+'</div>'
 main.innerHTML=
 '<div class="book-studio"><aside class="card book-pages">'+btn(icon('file')+' 作业要求','book-assignment','plain book-task-button')+'<div class="book-pages-heading"><h2>书页</h2><div class="book-progress-inline"><small id="book-progress">已完成 '+progress.done+'/'+progress.total+' 页</small><small id="book-job-summary">'+(activeBookPages().size?'· '+activeBookPages().size+' 页生成中':'')+'</small><progress id="book-progress-meter" aria-label="绘本完成进度" value="'+progress.done+'" max="'+Math.max(1,progress.total)+'"></progress>'+btn('去完成下一页','book-next-missing','plain book-next-missing')+'</div></div><div class="book-page-list">'+nav+'</div>'+(fixedBook(s)?'<small class="fixed-page-note">全书固定 16 页</small>':'<div class="book-page-tools">'+btn('＋ 加一页','book-add-page','plain add-book-page')+btn('管理','book-page-manager','plain')+'</div>')+'</aside>'+
 '<section class="card book-center"><div class="between book-canvas-heading"><h2>'+label(bookCursor)+'</h2><small id="saved">'+(sub?'整本作业已交':'')+'</small></div><div id="book-canvas">'+pageVisual(s,bookCursor,preview?.pic||'')+'</div>'+candidates+'</section>'+
 '<section class="card book-editor">'+settings+'<h2>'+ (outline?'故事规划 · 写下每页故事':'绘本创作 · 编辑当前页')+'</h2>'+
 (fixedBook(s)&&bookCursor===0?'<small class="cover-author-caption">封面署名：'+esc(templateFields(s,s.specialPageIds.title).penName||s.name)+'。在扉页修改笔名。</small>':'')+voiceField('book-text',storyLabel,p.text||'',300,'写下这页故事。','book-field')+
 voiceField('book-prompt','画面描述',p.prompt||'',600,'画面里有什么？','book-field')+(fixedBook(s)&&isBodyPage(s,bookCursor)?shotField(p.shot):'')+(!outline?
 reference+
 btn(bookPageBusy(bookCursor)?'正在画这一页…':'✦ 生成图文绘本页','book-draw','green full studio-primary')+'<small id="book-generation-status" class="generation-status">'+(s.live?'剩余 '+bookRemaining()+' 张':'示范图片 · 非实时生图（不扣额度）')+'</small>':'<p class="muted">每页分别写故事文字和画面描述。绘本创作会自动继承两项内容，不必重复填写。</p>')+'<div class="book-submit-area"><small id="book-action-hint" role="status"></small>'+btn(submitting?'提交中…':sub?'重新提交整本':'提交'+(outline?'故事规划':'绘本'),'book-submit','secondary full')+'</div></section></div>'
 const text=$('book-text');text.oninput=()=>{p.text=text.value;$('book-text-length').textContent=text.value.length+' 字';saveBookPage();updateBookCanvas()}
 text.disabled=busyNow
 if($('book-prompt')){$('book-prompt').oninput=()=>{p.prompt=$('book-prompt').value;$('book-prompt-length').textContent=p.prompt.length+' 字';saveBookPage();updateBookGuidance()};$('book-prompt').disabled=busyNow}
 $('book-title-field').oninput=e=>{s.title=e.target.value;if($('book-metadata-title'))$('book-metadata-title').textContent=s.title||'未命名绘本';saveBookTitle();updateBookCanvas()}
 $('book-title-field').disabled=bookLocked
 $('book-style-field').disabled=bookLocked;$('book-style-field').oninput=e=>{s.bookStyle=e.target.value;saveBookTitle()}
 if($('book-shot'))$('book-shot').onchange=e=>{p.shot=e.target.value;saveBookPage()}
 if($('book-size')){$('book-size').disabled=bookLocked
 $('book-size').onchange=async e=>{
  const count=Number(e.target.value);if(bookLocked)return
  submitting=true
  try{await requireStudentSaved();s=await api('book-meta',{lesson:s.activeLesson,stepId:s.step.id,innerPages:count});if(!s.pageOrder.includes(bookCursor))bookCursor=bodyPages(s).at(-1)||0}catch(error){toast(error.message)}finally{submitting=false;render()}
 }}
 if($('book-shot'))$('book-shot').disabled=busyNow
 if($('book-upload'))$('book-upload').onchange=e=>uploadFiles(e.currentTarget,p.refs,'学生参考图',{lesson:n,stepId:step.id},()=>{saveBookPage();render()},bookRefLimit(s,bookCursor)-Number(!!hero&&!!p.useHero))
 for(const b of main.querySelectorAll('[data-act^="book-page:"]'))b.disabled=drawing||submitting||uploading
 for(const b of main.querySelectorAll('[data-act^="book-pick:"],[data-act=book-confirm-pick],[data-act=book-cancel-pick],[data-act^="book-remove-ref:"],[data-act^="book-add-ref:"],[data-act=book-toggle-hero]'))b.disabled=busyNow
 if(main.querySelector('[data-act=book-page-manager]'))main.querySelector('[data-act=book-page-manager]').disabled=bookLocked
 const addPage=main.querySelector('[data-act=book-add-page]');if(addPage)addPage.disabled=bookLocked||s.innerPages>=24
 const draw=main.querySelector('[data-act=book-draw]')
 if(draw)draw.disabled=busyNow||!s.generationOpen||(s.live&&bookRemaining()<=0)
 main.querySelector('[data-act=book-submit]').disabled=bookLocked||!!preview||!progress.total||progress.done!==progress.total
 updateBookGuidance();renderStudentNotices()
 viewMotion('book:'+n+':'+step.id, String(bookCursor))
}
function render(){
 if(s.teacher)return dashboard()
 if(s.practiceOpen&&isBookKind(s.step.kind))return renderBook()
 const n=selectedLesson=s.activeLesson,lesson=lessons[n-1],step=s.step,example=lessonExample(n,step),sl=currentSlot(),w=currentWork(),workBusy=slotBusyNow()
 const locked=!s.practiceOpen,imageTask=isDrawKind(step.kind),selected=w.history.find(x=>x.id===w.selected)
 const submitted=!!w.submitted
 const exampleImages=step.examples.length?step.examples:(!step.example&&step.id===1&&example.pic?[example.pic]:[])
 main.dataset.view=locked?'listen':imageTask?'single':'text';studentShell(false)
 const hero=slotKind(s,sl?.id)==='image'?primaryHero(s):'',heroCount=Number(!!hero&&!!w.useHero)
 const refPanel='<div class="work-field"><div class="between"><h3>参考图 <small>选填</small></h3><small>'+(w.refs.length+heroCount)+' / '+(s.referenceLimit||6)+(s.styleLocked?' · 画风已锁定':'')+'</small></div><div class="reference-strip">'+(hero?heroTile(s,w.useHero,'step-toggle-hero'):'')+thumbnails(w.refs,'remove-work-ref',step.referenceLabels)+uploadTile('student-upload','上传图片',w.refs.length+heroCount>=(s.referenceLimit||6)||workBusy||uploading)+'</div>'+btn('从我的作品选择','work-assets','plain')+'</div>'
 const promptPanel=voiceField('work-prompt',imageTask?'提示词':'我的回答',w.prompt,600,imageTask?(sl?.hint||'想画什么？写下来就好。画风也可以自己描述。'):'把你的想法写下来。','work-field')
 let content=locked?'<div class="listen-state"><span class="listen-icon">✧</span><h2>先听老师讲课</h2><p>老师开放练习后，就可以开始创作。</p></div>':
 imageTask?'<div class="studio-grid"><div class="studio-result"><div class="between"><h3>'+esc(sl?.label||'我的图片')+'</h3><small id="saved">'+(submitted?'作业已交':selected?'已选择':'')+'</small></div><div class="studio-preview">'+(selected?img(selected.pic):'<div class="preview-empty">'+icon('image')+'<p>你的画会在这里出现</p></div>')+'</div>'+(w.history.length>1?'<div class="studio-history">'+w.history.map(r=>btn(img(r.pic),'step-pick:'+r.id,r.id===w.selected?'chosen':'')).join('')+'</div>':'')+'</div><div class="studio-input">'+promptPanel+refPanel+'<div class="studio-actions">'+btn(workBusy?'正在生成…':selected?'再画一张':'✦ 生成图片','step-draw',(selected?'secondary':'green')+' full studio-primary')+btn(submitting?'提交中…':slotKind(s,sl?.id)==='character'?(submitted?'更新我的主角':'设为主角并提交'):(submitted?'重新交作业':'交给老师'),'step-submit',(selected?'green':'secondary')+' full studio-submit')+'<small id="step-action-hint" role="status"></small><small class="generation-status">'+(!s.generationOpen?'等待老师开放练习':s.live?'剩余 '+slotRemaining()+' 张；提示词与参考图发送至生图服务':'示范图片 · 非实时生图（不扣额度）')+'</small></div></div></div>':

 '<div class="text-task">'+(step.kind==='read'?'<a class="plain book-link" href="'+(formalStudent?'/reader/?login=1&amp;fresh=1':'/reader/')+'" target="_blank" rel="noopener">打开我的电子绘本 ↗</a>'+btn('下载我的作品集','download-portfolio','plain full')+'<div id="student-certificate-action">'+studentCertificateAction()+'</div>':'')+promptPanel+'<small id="step-action-hint" role="status"></small>'+btn(submitting?'提交中…':submitted?'重新交作业':'交给老师','step-submit','green')+'</div>'
 const task=step.task||lesson.task
 main.innerHTML=(!locked&&imageTask?'':'<div class="student-top"><div class="student-headline">'+icon('star','headline-star')+'<h1>'+esc(task.length<=28?task:stepTitle(n,step))+'</h1></div></div>')+
 '<div class="student-workbench studio-workbench"><aside class="card assignment"><h2 class="assignment-heading">'+icon('file')+'老师的作业</h2>'+'<p class="assignment-text">'+esc(step.task||(step.id===1?lesson.task:'请按老师的要求完成练习。'))+'</p>'+(!locked?slotNavigation():'')+'<div class="example"><h3>'+icon('image')+'示例</h3>'+(exampleImages.length?'<div class="example-gallery">'+exampleImages.map(path=>img(path)).join('')+'</div>':'')+'<p>'+esc(step.example||(step.id===1?example.text:''))+'</p></div>'+
 (step.refs.length&&(locked||step.refs.some(path=>!w.refs.includes(path)))?'<div class="teacher-materials"><h3>老师提供的素材</h3><div class="reference-strip">'+step.refs.map((path,i)=>'<div class="ref-tile">'+img(path)+'<span>'+esc(step.referenceLabels[path]||'参考图')+'</span>'+(!locked&&!w.refs.includes(path)?btn('＋','add-teacher-ref:'+i,'use-ref'):'')+'</div>').join('')+'</div></div>':'')+
 '</aside><section class="card simple-work" id="workspace">'+(!locked&&imageTask?'':'<div class="between"><h2>'+(step.kind==='character'?'创作我的主角':imageTask?'生图工作台':'我的练习')+'</h2><small id="saved">'+(submitted?'作业已交':'')+'</small></div>')+content+'</section></div>'
 renderStudentNotices()
 viewMotion('student:'+n+':'+step.id+':'+phaseName(classPhase(s)))
 if(locked)return
 const input=$('work-prompt')
 input.oninput=()=>{w.prompt=input.value;$('work-prompt-length').textContent=input.value.length+' 字';saveWork();updateWorkGuidance()}
 input.disabled=workBusy||submitting
 const draw=main.querySelector('[data-act=step-draw]')
 if(draw)draw.disabled=!s.generationOpen||workBusy||uploading||(s.live&&slotRemaining()<=0)
 main.querySelector('[data-act=step-submit]').disabled=submitting||workBusy||uploading||(imageTask&&!selected)
 if($('student-upload'))$('student-upload').onchange=e=>uploadFiles(e.currentTarget,w.refs,'学生参考图',{lesson:n,stepId:step.id},()=>{saveWork();render()},(s.referenceLimit||6)-heroCount)
 updateWorkGuidance()
}
function applyBookLayout(latest){
 const previousPages=new Set(s.pageOrder)
 s.pages=latest.pages.map((page,id)=>previousPages.has(id)?s.pages[id]??page:page)
 s.innerPages=latest.innerPages
 s.pageOrder=latest.pageOrder
 s.bodyOrder=latest.bodyOrder
 s.archivedPageIds=latest.archivedPageIds
 if(!s.pageOrder.includes(s.lastBookPage))s.lastBookPage=s.pageOrder.at(-2)
 if(s.page>=0&&!s.pageOrder.includes(s.page))s.page=s.lastBookPage
}
function bookLengthForm(){
 modal.innerHTML='<div class="between"><h2>设置内页</h2>'+btn('×','close','round')+'</div>'+
 '<form id="book-length-form"><label for="inner-pages">内页数量</label>'+
 '<input id="inner-pages" type="number" step="1" min="0" inputmode="numeric" required value="'+s.innerPages+'">'+
 '<small id="book-length-total" role="status"></small><p>封面和封底各保留一页。减少页数会收起末尾的内页，调回原页数即可找回。</p>'+
 '<div class="err" role="alert"></div><button class="green full" type="submit">应用页数</button></form>'
 const form=$('book-length-form'),input=$('inner-pages')
 const updateTotal=()=>{
  const count=input.valueAsNumber
  $('book-length-total').textContent=Number.isSafeInteger(count)&&count>=0?'含封面和封底，共 '+(count+2)+' 页':''
 }
 input.oninput=updateTotal
 updateTotal()
 form.onsubmit=async event=>{
  event.preventDefault()
  if(resizingBook)return
  const submit=form.querySelector('[type=submit]')
  const count=input.valueAsNumber
  resizingBook=true
  submit.disabled=true
  try{
   await requireStudentSaved()
   const result=await api('resize-book',{innerPages:count,lessonContext:s.activeLesson})
   applyBookLayout(result)
   if(modal.open)modal.close()
   render()
   main.querySelector('.book-length-button')?.focus({preventScroll:true})
   toast('已设置为 '+s.innerPages+' 页内页')
  }catch(error){
   form.querySelector('.err').textContent=error.message
   if(!form.isConnected)toast(error.message)
  }finally{
   resizingBook=false
   submit.disabled=false
  }
 }
 modal.showModal()
}
const classPhase=x=>x.practiceOpen?'practice':'listen'
const phaseName=p=>({listen:'听课',practice:'练习'}[p])
const stepTitle=(n,step)=>step.title==='绘本分镜'?'故事规划':step.title==='绘本创造'?'绘本创作':step.id===1&&step.title==='课堂任务'?lessons[n-1].title:step.title
let teacherFilter='all',teacherFilterContext='',teacherFeedbackBusy=false
const teacherFeedbackDrafts=new Map()
let teacherReviewContext=null,teacherBookContext=null

/* Teacher image viewer: a separate modal keeps review context and scroll position intact. */
function teacherArt(pic,student,caption,cls=''){
 if(!pic)return ''
 return '<button type="button" class="teacher-art-trigger '+cls+'" data-act="teacher-art" data-owner="'+student.id+'" data-pic="'+esc(pic)+'" data-caption="'+esc(caption)+'" aria-label="查看大图：'+esc(caption)+'" title="点击查看大图">'+img(pic,student.id)+'</button>'
}
let teacherArtViewer=null,teacherArtItems=[],teacherArtIndex=0,teacherArtZoom=1
function openTeacherArt(trigger){
 const owner=Number(trigger.dataset.owner),student=s.students.find(st=>st.id===owner)
 if(!s.teacher||!student)return
 teacherArtItems=[...modal.querySelectorAll('[data-act="teacher-art"]')].filter(b=>Number(b.dataset.owner)===owner).map(b=>({pic:b.dataset.pic,caption:b.dataset.caption,owner}))
 teacherArtIndex=[...modal.querySelectorAll('[data-act="teacher-art"]')].filter(b=>Number(b.dataset.owner)===owner).indexOf(trigger)
 if(trigger.dataset.bookPage){const x=modal.dataset.kind==='teacher-book'?teacherBookContext?.data:reader;if(x?.id===owner){teacherArtItems=x.pageOrder.filter(i=>x.pages[i]?.pic).map(i=>({pic:x.pages[i].pic,caption:label(i,x),owner,page:i}));teacherArtIndex=teacherArtItems.findIndex(a=>a.page===Number(trigger.dataset.bookPage))}}
 if(teacherArtIndex<0)return
 if(!teacherArtViewer){
  teacherArtViewer=document.createElement('dialog')
  teacherArtViewer.className='teacher-art-viewer'
  teacherArtViewer.setAttribute('aria-label','学生作品大图')
  teacherArtViewer.addEventListener('close',()=>{teacherExitFullscreen(teacherArtViewer);teacherArtItems=[];teacherArtViewer.replaceChildren();if(teacherArtViewer.returnFocus?.isConnected)teacherArtViewer.returnFocus.focus({preventScroll:true})})
  teacherArtViewer.addEventListener('keydown',e=>{
   if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();turnTeacherArt(e.key==='ArrowLeft'?-1:1)}
  })
  document.body.append(teacherArtViewer)
 }
 teacherArtViewer.returnFocus=trigger
 teacherArtZoom=1;renderTeacherArt()
 if(!teacherArtViewer.open)teacherArtViewer.showModal()
}
function renderTeacherArt(){
 const a=teacherArtItems[teacherArtIndex],student=s.students.find(st=>st.id===a?.owner)
 if(!a||!student)return
 teacherArtViewer.innerHTML='<div class="between teacher-art-heading"><div><h2>'+esc(student.name)+' · 原图查看</h2><small>'+esc(a.caption)+'</small></div>'+btn('×','teacher-art-close','round')+'</div><div class="teacher-art-scroll"><div class="teacher-art-stage">'+img(a.pic,a.owner)+'</div></div><div class="teacher-art-toolbar">'+btn('‹ 上一张','teacher-art-prev','plain')+'<span>'+ (teacherArtIndex+1)+' / '+teacherArtItems.length+'</span>'+btn('下一张 ›','teacher-art-next','plain')+btn('－','teacher-art-minus','plain')+'<span id="teacher-art-scale">适应窗口</span>'+btn('＋','teacher-art-plus','plain')+btn('全屏','teacher-art-full','plain')+'</div>'
 teacherArtViewer.querySelector('[data-act="teacher-art-prev"]').disabled=teacherArtIndex===0
 teacherArtViewer.querySelector('[data-act="teacher-art-next"]').disabled=teacherArtIndex===teacherArtItems.length-1
 applyTeacherArtZoom()
}
function applyTeacherArtZoom(){
 const stage=teacherArtViewer.querySelector('.teacher-art-stage')
 stage.style.width=(teacherArtZoom*100)+'%';stage.style.height=(teacherArtZoom*100)+'%'
 teacherArtViewer.querySelector('#teacher-art-scale').textContent=teacherArtZoom===1?'适应窗口':Math.round(teacherArtZoom*100)+'%'
 teacherArtViewer.querySelector('[data-act="teacher-art-minus"]').disabled=teacherArtZoom<=1
 teacherArtViewer.querySelector('[data-act="teacher-art-plus"]').disabled=teacherArtZoom>=4
}
function turnTeacherArt(n){const next=teacherArtIndex+n;if(next>=0&&next<teacherArtItems.length){teacherArtIndex=next;teacherArtZoom=1;renderTeacherArt()}}
function teacherPageArt(x,i){if(templateKind(x,i))return templateVisual(x,i);const pic=x.pages[i]?.pic;if(!pic)return pageVisual(x,i);return '<button type="button" class="teacher-art-trigger teacher-book-art-trigger" data-act="teacher-art" data-owner="'+x.id+'" data-pic="'+esc(pic)+'" data-book-page="'+i+'" data-caption="'+esc(label(i,x))+'" title="点击查看原图" aria-label="查看'+esc(label(i,x))+'原图">'+pageVisual(x,i)+'</button>'}
let teacherFullscreenOwner=null
function teacherEnterFullscreen(el){if(!document.fullscreenElement&&document.documentElement.requestFullscreen){teacherFullscreenOwner=el;document.documentElement.requestFullscreen().catch(()=>{teacherFullscreenOwner=null;const b=el.querySelector('[data-act=publication-full],[data-act=teacher-art-full]');if(b){b.textContent='F11 全屏';b.title='浏览器限制自动全屏，请按键盘 F11'};toast('浏览器暂不允许自动全屏，可按 F11')})}}
function teacherExitFullscreen(el){if(teacherFullscreenOwner===el){teacherFullscreenOwner=null;if(document.fullscreenElement===document.documentElement)document.exitFullscreen?.().catch(()=>{})}}
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement)teacherFullscreenOwner=null})
function teacherCloseArt(){teacherExitFullscreen(teacherArtViewer);teacherArtViewer?.close()}

/* Presentation lists only completed submitted Lesson 7 books, never live drafts. */
let publicationContext=null

let awardContext=null,awardBusy=false,awardDrawRevision=0
function openPublicationAward(id){
 const st=publicationContext?.students.find(row=>row.id===id)
 if(!s.teacher||s.activeLesson!==8||!st||publicationContext.classId!==s.classId)return
 awardContext={id,classId:s.classId,studentName:st.name,issued:st.certificate||null}
 renderPublicationAward(true)
}
function renderPublicationAward(celebrate=false){
 const c=awardContext;if(!c||c.classId!==s.classId)return
 modal.dataset.kind='publication-award'
 modal.innerHTML='<div class="between"><div><small>第 8 课 · 小小星球 · 荣誉时刻</small><h2>'+esc(c.studentName)+' 的电子奖状</h2></div>'+btn('‹ 返回发布会','award-back','plain')+'</div><div class="certificate-preview"><canvas id="teacher-certificate-canvas" aria-label="电子奖状预览"></canvas><div class="certificate-confetti-layer" aria-hidden="true"></div></div><div class="certificate-award-form"><label for="certificate-name">奖状笔名<input id="certificate-name" maxlength="15" value="'+esc(c.issued?.name||c.studentName)+'"></label><div class="certificate-award-actions"><span class="certificate-state '+(c.issued?'issued':'')+'">'+(c.issued?'✓ 已发放':'待确认发放')+'</span>'+btn(c.issued?'确认补发':'确认发放','award-confirm','green')+(c.issued?btn('下载奖状','award-download','plain'):'')+'</div><small id="certificate-award-error" role="status">确认后，学生可在自己的主页领取。</small></div>'
 if(!modal.open)modal.showModal()
 const input=$('certificate-name')
 const confirmButton=modal.querySelector('[data-act="award-confirm"]');confirmButton.disabled=true
 const paint=async()=>{const revision=++awardDrawRevision,canvas=$('teacher-certificate-canvas'),name=input.value.trim();confirmButton.disabled=true;try{await drawCertificate(canvas,name);if(revision!==awardDrawRevision||!canvas.isConnected)return;confirmButton.disabled=false;if(celebrate){celebrate=false;confetti(modal.querySelector('.certificate-confetti-layer'))}}catch(error){if(canvas?.isConnected)$('certificate-award-error').textContent='奖状模板暂时无法加载，请刷新重试'} }
 input.addEventListener('input',()=>{void paint()})
 void paint()
}
async function confirmPublicationAward(){
 const c=awardContext
 if(!c||awardBusy||!s.teacher||c.classId!==s.classId||s.activeLesson!==8)return
 const name=$('certificate-name').value.trim(),error=$('certificate-award-error'),button=modal.querySelector('[data-act="award-confirm"]')
 if(!name)return error.textContent='请填写奖状笔名'
 if(c.issued?.name===name){error.textContent='此奖状已发放，无需重复发放。';confetti(modal.querySelector('.certificate-confetti-layer'));return}
 // Avoid leaving the preview while a confirmation is in flight.
 awardBusy=true;button.disabled=true;$('certificate-name').disabled=true;modal.querySelector('[data-act="award-back"]').disabled=true
 try{
  s=await api('issue-certificate',{id:c.id,classId:c.classId,name,expectedIssuedAt:c.issued?.issuedAt??null})
  const row=s.students.find(st=>st.id===c.id),roster=publicationContext?.students.find(st=>st.id===c.id)
  if(!row?.certificate)throw Error('奖状未发放成功，请重试')
  c.issued=row.certificate;if(roster)roster.certificate=row.certificate
  dashboard();renderPublicationAward(true)
  $('certificate-award-error').textContent='奖状已发放！学生端将同步收到。'
 }catch(e){error.textContent=e.message;button.disabled=false;$('certificate-name').disabled=false;modal.querySelector('[data-act="award-back"]').disabled=false}
 finally{awardBusy=false}
}

function publicationBook(student){
 const submissions=Object.entries(student.stepWork||{}).filter(([key,w])=>/^7:\d+$/.test(key)&&w?.submitted?.book&&w.submitted.kind==='book').map(([,w])=>w.submitted).sort((a,b)=>(b.submittedAt||0)-(a.submittedAt||0))
 for(const sub of submissions){
  const book=teacherSnapshotBook(student,sub)
  if(book&&book.pageOrder.length>=3&&book.pageOrder[0]===0&&book.pageOrder.at(-1)===backCover&&book.pageOrder.every(id=>fixedBook(book)?pageComplete(book,id,'book'):!!book.pages[id].pic))return book
 }
 return null
}
function showPublication(){
 if(!s.teacher||s.activeLesson!==8)return toast('请先切换到第八课')
 publicationContext={classId:s.classId,students:s.students.map(st=>({id:st.id,name:st.name,book:publicationBook(st),certificate:st.certificate||null}))}
 renderPublication()
}
function renderPublication(){
 if(!publicationContext||publicationContext.classId!==s.classId||s.activeLesson!==8)return modal.close()
 teacherExitFullscreen(modal)
 modal.dataset.kind='publication-list'
 const rows=publicationContext.students,ready=rows.filter(st=>st.book).length
 modal.innerHTML='<div class="between"><div><small>第 8 课 · 小小星球</small><h2>我的个人作品发布会</h2></div>'+btn('×','close','round')+'</div><p class="publication-intro">已准备 '+ready+' / '+rows.length+' 本正式绘本 · 建议每位小作者分享 5 分钟</p><div class="publication-grid">'+rows.map(st=>'<article class="review-card"><div class="between"><strong>'+esc(st.name)+'</strong><div class="publication-card-actions">'+btn(st.certificate?'✓ 查看奖状':'🏅 发放奖状','publication-award:'+st.id,'plain publication-award-button'+(st.certificate?' award-issued':''))+'<small class="student-state '+(st.book?'done':'idle')+'">'+(st.book?'可展示':'待提交')+'</small></div></div>'+(st.book?'<div class="publication-cover">'+img(st.book.pages[0].pic,st.id)+'</div><strong class="publication-title">'+esc(st.book.title)+'</strong>'+btn('开始展示','publication-start:'+st.id,'green full'):'<div class="publication-cover publication-empty">尚未提交完整绘本</div>')+'</article>').join('')+'</div>'+(!rows.length?'<p>本班还没有学生。</p>':'')+'<div class="task-actions">'+btn('刷新列表','publication-open','plain')+'</div>'
 if(!modal.open)modal.showModal()
}
function startPublication(id){
 const c=publicationContext,student=c?.students.find(st=>st.id===id)
 if(!student?.book||c.classId!==s.classId||s.activeLesson!==8)return
 c.active=id;c.index=0;renderPublicationPage()
 teacherEnterFullscreen(modal)
}
function renderPublicationPage(){
 const c=publicationContext,st=c?.students.find(st=>st.id===c.active)
 if(!st?.book||c.classId!==s.classId||s.activeLesson!==8)return
 const x=st.book,ids=x.pageOrder,i=ids[c.index],spread=publicationSpread(x,c.index)
 modal.dataset.kind='publication-stage'
 modal.innerHTML='<div class="publication-stage-header"><div><small>小小星球 · 个人作品发布会</small><h2>'+esc(x.title)+' <span>· '+esc(st.name)+' 小作者</span></h2></div><div class="publication-stage-actions">'+btn('全屏','publication-full','plain')+btn('结束展示','publication-back','plain')+'</div></div><div class="publication-page'+(spread.length>1?' publication-spread':'')+'">'+spread.map(index=>pageVisual(x,ids[index])).join('')+'</div><div class="publication-nav">'+btn('‹ 上一页','publication-prev','plain')+'<span>'+esc(spread.map(index=>label(ids[index],x)).join(' · '))+' · '+(spread[0]+1)+(spread.length>1?'–'+(spread.at(-1)+1):'')+' / '+ids.length+'</span>'+btn('下一页 ›','publication-next','plain')+'</div>'
 modal.querySelector('[data-act="publication-prev"]').disabled=c.index===0
 modal.querySelector('[data-act="publication-next"]').disabled=spread.at(-1)===ids.length-1
 if(!modal.open)modal.showModal()
}
function publicationSpread(book,index){
 if(!fixedBook(book)||!matchMedia('(min-width:900px)').matches||index===0||index===book.pageOrder.length-1)return [index]
 const start=index%2===0?index-1:index
 return [start,start+1]
}
function turnPublication(offset){
 const c=publicationContext,book=c?.students.find(st=>st.id===c.active)?.book
 if(!book)return
 const spread=publicationSpread(book,c.index),next=offset>0?spread.at(-1)+1:spread[0]-1
 if(next>=0&&next<book.pageOrder.length){c.index=next;renderPublicationPage()}
}
matchMedia('(min-width:900px)').addEventListener('change',()=>{if(modal.dataset.kind==='publication-stage'&&modal.open)renderPublicationPage()})
modal.addEventListener('keydown',e=>{
 if(modal.dataset.kind==='publication-stage'&&(e.key==='ArrowLeft'||e.key==='ArrowRight')){e.preventDefault();turnPublication(e.key==='ArrowLeft'?-1:1)}
})
modal.addEventListener('cancel',e=>{
 if(modal.dataset.kind==='publication-stage'||modal.dataset.kind==='publication-award'){e.preventDefault();if(!awardBusy){awardContext=null;renderPublication()}}
})
modal.addEventListener('close',()=>{if(!modal.open){teacherExitFullscreen(modal);publicationContext=null;awardContext=null}})

function teacherSubmission(x){return x.completion?.slots&&x.completion.done!==x.completion.total?null:x.stepWork?.[stepKey()]?.submitted}
function teacherNeedsCompletion(x){return !teacherSubmission(x)||!!x.submissionChanged||(x.completion?.slots&&x.completion.done!==x.completion.total)}
function studentProgress(x){
 const w=x.stepWork?.[stepKey()]
 if(x.help)return {label:'求助中',tone:'urgent'}
 if(x.pending)return {label:'生图中'+(x.completion?.slots?' · '+x.completion.done+'/'+x.completion.total:''),tone:'working'}
 if(x.completion?.slots&&x.completion.done!==x.completion.total)return {label:x.completion.done+'/'+x.completion.total+' 件已交'+(x.completion.slots.some(sl=>sl.failed)?' · 有失败':''),tone:x.completion.done?'working':'idle'}
 if(w?.submitted){const p=fixedBook(x)&&isBookKind(s.step.kind)?bookProgress(x,s.step.kind):null;return x.submissionChanged?{label:'已交 · 有修改'+(p?' · '+p.done+'/'+p.total:''),tone:'working'}:{label:p?'已交 · '+p.done+'/'+p.total:'已交作业',tone:'done'}}
 if(isBookKind(s.step.kind)){
  const p=x.completion||bookProgress(x)
  return {label:p.done===p.total&&p.total?'待提交 · '+p.done+'/'+p.total:p.done+'/'+p.total+' 页',tone:p.done?'working':'idle'}
 }
 if(w?.selected)return {label:'待提交',tone:'working'}
 return w?.prompt?{label:'练习中',tone:'working'}:{label:s.practiceOpen?'未开始':'听课中',tone:'idle'}
}
function teacherFilterMatch(x,key){
 return key==='all'||(key==='help'&&x.help)||(key==='unfinished'&&teacherNeedsCompletion(x))||(key==='submitted'&&!!teacherSubmission(x))
}
function teacherFilterCounts(){
 return Object.fromEntries(['all','help','unfinished','submitted'].map(key=>[key,s.students.filter(x=>teacherFilterMatch(x,key)).length]))
}
function teacherSortStudents(a,b){
 const rank=x=>x.help?0:x.pending?1:teacherNeedsCompletion(x)?2:3
 return rank(a)-rank(b)||a.id-b.id
}
function dashboard(){
 const lesson=s.activeLesson,phase=classPhase(s),current=s.classes.find(room=>room.id===s.classId)
 const context=s.classId+':'+stepKey()
 if(context!==teacherFilterContext){teacherFilterContext=context;teacherFilter='all'}
 const counts=teacherFilterCounts(),online=s.students.filter(x=>x.online).length
 const list=s.students.filter(x=>teacherFilterMatch(x,teacherFilter)).sort(teacherSortStudents)
 const next=s.steps.find(x=>x.id>s.step.id),focused=document.activeElement?.dataset.act
 sessionStorage[classStorage]=String(s.classId)
 if(localPreview)localStorage.previewClassId=String(s.classId)
 main.dataset.view='teacher';shellContext('教师控制台')
 tools.innerHTML='<span class="teacher-login">'+esc(s.login)+' · 教师</span>'+(localPreview?'<small class="plain">本机联调</small><a class="plain" href="/teacher/?login=1" target="_blank" rel="noopener">正式登录</a>':btn('退出','logout','plain'))
 main.innerHTML='<div class="teacher-heading"><div class="class-select"><label class="class-picker-wrap">'+icon('users')+'<select id="class-picker" aria-label="切换班级">'+s.classes.map(room=>'<option value="'+room.id+'"'+(room.id===s.classId?' selected':'')+'>'+esc(room.name)+'</option>').join('')+'</select></label>'+btn(icon('gear')+' 班级管理','class-settings','plain')+'<small class="teacher-book-format">绘本 · '+esc(formatOf(s).name)+'</small></div></div>'+
 '<section class="card teaching-console"><div class="teaching-body"><div class="lesson-current"><span class="lesson-symbol">'+icon(isBookKind(s.step.kind)?'book':'image')+'</span><div><div class="lesson-index">第 '+lesson+' 课 · 环节 '+s.step.id+' / '+s.steps.length+'</div><h2>'+esc(stepTitle(lesson,s.step))+' <span class="lesson-kind">'+esc(kindNames[s.step.kind]||'练习')+'</span></h2></div></div><p class="current-task" title="'+esc(s.step.task||lessons[lesson-1].task)+'">'+esc(s.step.task||(s.step.id===1?lessons[lesson-1].task:'本环节尚未填写作业要求'))+'</p>'+
 '<div class="lesson-toolbar"><div class="lesson-actions">'+btn(icon('switch')+' 课程与备课','course-plan','plain')+btn('课程总览','course-overview','plain')+(next?btn('下一环节 ›','next-step:'+next.id):'')+'</div><div class="phase-segments" aria-label="全班课堂状态">'+['listen','practice'].map(p=>'<button data-act="phase:'+p+'" aria-pressed="'+(phase===p)+'" class="'+p+'">'+phaseName(p)+'</button>').join('')+'</div></div></div><div class="lesson-brand-art" aria-hidden="true"></div></section>'+
 '<section class="card student-board"><div class="student-board-head"><div class="board-title"><h2>学生进度</h2><span class="metric online-metric"><i class="online-dot on"></i> 在线 '+online+'/'+s.students.length+'</span><small id="sync" class="sr-only">每 5 秒同步</small></div><div class="board-summary">'+btn('查看作业','review-current','plain text-action')+(lesson===8?btn('作品发布会','publication-open','green'):'' )+'</div></div>'+
 '<div class="teacher-filters" role="group" aria-label="学生状态筛选">'+[['all','全部'],['help','求助'],['unfinished','待完成'],['submitted','已交']].map(([key,text])=>'<button type="button" data-act="teacher-filter:'+key+'" aria-pressed="'+(teacherFilter===key)+'" class="teacher-filter '+(key==='help'&&counts.help?'teacher-filter-urgent':'')+'">'+text+' <b>'+counts[key]+'</b></button>').join('')+'</div>'+
 (list.length?'<div class="student-rows">'+list.map(x=>studentCard(x,lesson)).join('')+'</div>':s.students.length?'<div class="teacher-empty teacher-filter-empty"><p>'+(teacherFilter==='help'?'当前没有求助的学生':teacherFilter==='submitted'?'当前没有已交作业的学生':'当前没有待完成的学生')+'</p>'+btn('查看全部','teacher-filter:all','plain')+'</div>':'<div class="teacher-empty"><p>本班还没有学生</p>'+btn('添加学生','new','green')+'</div>')+'</section>'
 $('class-picker').onchange=switchClass
 for(const button of main.querySelectorAll('[data-act=new]')){button.disabled=current.size>=s.classCapacity;if(button.disabled)button.title='本班已满 '+s.classCapacity+' 人'}
 if(focused)document.querySelector('[data-act="'+CSS.escape(focused)+'"]')?.focus({preventScroll:true})
}
async function switchClass(event){
 const picker=event.currentTarget
 if(switchingClass||switchingLesson){picker.value=s.classId;return}
 switchingClass=true
 picker.disabled=true
 try{
  s=await api('state',{classId:Number(picker.value)})
  dashboard()
 }catch(error){
  picker.value=s.classId
  picker.disabled=false
  toast(error.message)
 }finally{switchingClass=false}
}
function studentCard(x,lesson){
 const st=studentProgress(x),ordinal=s.students.findIndex(a=>a.id===x.id)+1
 return '<button class="student-row '+(x.help?'needs-help':'')+'" data-act="student-lesson:'+x.id+'"><span class="student-id"><span class="student-number">'+ordinal+'</span><span><strong>'+esc(x.name)+'</strong><small><i class="online-dot '+(x.online?'on':'')+'"></i>'+(x.online?'在线':'离线')+'</small></span></span><span class="student-state '+st.tone+'">'+st.label+'</span><span class="row-open">›</span></button>'
}
function teacherFeedbackKey(student){return s.classId+':'+stepKey()+':'+student.id}
function teacherWorkContent(student,work,submitted=false,workLabel='作品'){
 const pic=submitted?work?.pic:work?.history?.find(x=>x.id===work.selected)?.pic
 const refs=work?.refs||[]
 return '<div class="work-detail"><h3>提示词 / 答案</h3><p>'+esc(work?.prompt||'暂未填写')+'</p></div>'+
 (refs.length?'<h3>参考图</h3><div class="reference-strip">'+refs.map((path,i)=>'<div class="ref-tile">'+teacherArt(path,student,(submitted?'已交作业 · ':'当前草稿 · ')+workLabel+' · 参考图 '+(i+1))+'<span>参考图 '+(i+1)+'</span></div>').join('')+'</div>':'')+
 (pic?'<div class="detail-art">'+teacherArt(pic,student,(submitted?'已交作业 · ':'当前草稿 · ')+workLabel)+'</div>':'')
}
function teacherFeedbackForm(student){
 const draft=teacherFeedbackDrafts.get(teacherFeedbackKey(student))||{page:'',text:''}
 const bookFeedback=isBookKind(s.step.kind)||s.step.kind==='read'
 const options=bookFeedback?'<label for="teacher-feedback-page">针对书页</label><select id="teacher-feedback-page" name="page"><option value="">整份作业</option>'+workPages(student,s.step.kind).map(p=>'<option value="'+p+'"'+(String(p)===draft.page?' selected':'')+'>'+esc(navLabel(p,student,s.step.kind))+'</option>').join('')+'</select>':''
 const feedback=student.feedback
 const last=feedback?'<div class="teacher-feedback-last"><small>最近反馈'+(feedback.page!==null&&feedback.page!==undefined?(student.pageOrder.includes(feedback.page)?' · '+esc(navLabel(feedback.page,student,s.step.kind)):' · 已移出书页'):'')+'</small><p>'+esc(feedback.text)+'</p></div>':''
 return '<section class="teacher-feedback-box"><h3>课堂反馈</h3>'+last+'<form id="teacher-feedback-form">'+options+'<label for="teacher-feedback-text">给学生的提醒</label><textarea id="teacher-feedback-text" name="text" maxlength="300" rows="3" required placeholder="例如：请补充这一页的画面描述">'+esc(draft.text)+'</textarea><div class="teacher-feedback-footer"><small id="teacher-feedback-error" role="status"></small><button class="green" type="submit">发送反馈</button></div></form></section>'
}
function wireTeacherFeedback(student){
 const form=$('teacher-feedback-form')
 if(!form)return
 const text=form.elements.text,page=form.elements.page,button=form.querySelector('[type=submit]')
 const scope={classId:s.classId,lesson:s.activeLesson,stepId:s.step.id},draftKey=teacherFeedbackKey(student)
 const storeDraft=()=>{teacherFeedbackDrafts.set(draftKey,{page:page?.value||'',text:text.value});button.disabled=teacherFeedbackBusy||!text.value.trim()}
 form.oninput=storeDraft;form.onchange=storeDraft;storeDraft()
 form.onsubmit=async e=>{
  e.preventDefault()
  const value=text.value.trim()
  if(!value||teacherFeedbackBusy)return
  if(scope.classId!==s.classId||scope.lesson!==s.activeLesson||scope.stepId!==s.step.id){$('teacher-feedback-error').textContent='课堂环节已切换，请重新打开学生详情';return}
  teacherFeedbackBusy=true;button.disabled=true;text.disabled=true;if(page)page.disabled=true
  try{
   const result=await api('feedback',{...scope,id:student.id,page:page?.value?Number(page.value):null,text:value})
   teacherFeedbackDrafts.delete(draftKey)
   if(s.classId===scope.classId&&s.activeLesson===scope.lesson&&s.step.id===scope.stepId){s=result;dashboard();if(modal.open&&modal.dataset.kind==='detail'&&Number(modal.dataset.student)===student.id)showStudentLesson(s.students.find(st=>st.id===student.id))}
   toast('课堂反馈已发送')
  }catch(error){
   if(form.isConnected)$('teacher-feedback-error').textContent=error.message
   else toast(error.message)
  }finally{
   teacherFeedbackBusy=false
   if(form.isConnected){text.disabled=false;if(page)page.disabled=false;button.disabled=!text.value.trim()}
   else if(modal.open&&modal.dataset.kind==='detail'&&Number(modal.dataset.student)===student.id){const b=$('teacher-feedback-form')?.querySelector('[type=submit]'),t=$('teacher-feedback-text');if(b&&t)b.disabled=!t.value.trim()}
  }
 }
}
function teacherSlotContent(student,submitted=false){
 const slots=s.step.slots||[];return slots.map(sl=>{
  const w=student.stepWork?.[slotWorkKey(s.activeLesson,s.step.id,sl.id)]
  const current=submitted?w?.submitted:w
  const pending=student.pendingSlots?.includes(slotWorkKey(s.activeLesson,s.step.id,sl.id))
  return '<section class="work-detail"><h3>'+esc(sl.label)+' <small>'+(pending?'生成中':w?.submitted?'已交':w?.selected?'待提交':'未完成')+'</small></h3>'+teacherWorkContent(student,current,submitted,sl.label)+'</section>'
 }).join('')
}
function showCourseOverview(){
 modal.dataset.kind='course-overview'
 const rows=lessons.map((l,i)=>{const n=i+1,done=s.students.filter(st=>st.courseProgress?.find(p=>p.lesson===n)?.complete).length;return '<div class="plan-row"><div><strong>第 '+n+' 课 · '+esc(l.title)+'</strong><small>'+done+'/'+s.students.length+' 人完成'+(n===s.activeLesson?' · 当前课堂':'')+'</small></div>'+btn('备课','course-plan:'+n,'plain')+'</div>'}).join('')
 modal.innerHTML='<div class="between"><h2>八节课进度总览</h2>'+btn('×','close','round')+'</div><div class="plan-steps">'+rows+'</div>'
 if(!modal.open)modal.showModal()
}
function showStudentLesson(student){
 if(!student)return
 const w=student.stepWork?.[stepKey()],submission=w?.submitted,st=studentProgress(student)
 const same=modal.dataset.kind==='detail'&&Number(modal.dataset.student)===student.id
 const expanded=same&&modal.querySelector('.student-settings')?.open,scroll=same?modal.scrollTop:0
 const isBook=isBookKind(s.step.kind)
 const progress=isBook?(student.completion||bookProgress(student)):null
 const kind=s.step.kind,outline=kind==='outline',progressLabel=outline?'分镜':fixedBook(student)?'成书':'正文'
 const draftBody=isBook?'<h3>'+esc(student.title)+'</h3><p>'+progressLabel+' '+progress.done+'/'+progress.total+' 页完成</p>'+btn(outline?'查看故事分镜':'翻看绘本','teacher-draft-book:'+student.id,'plain') : s.step.slots?.length?teacherSlotContent(student):teacherWorkContent(student,w)
 const submissionBody=s.step.slots?.length?teacherSlotContent(student,true):submission?(isBook&&submission.book?'<h3>'+esc(submission.book.title||submission.prompt||student.title)+'</h3><p>'+progressLabel+' '+(submission.progress?esc(submission.progress.done+'/'+submission.progress.total):esc(submission.book.pages?.length||submission.book.innerPages||0))+' 页完成</p>'+btn(outline?'查看故事分镜':'翻看绘本','teacher-submitted-book:'+student.id,'green'):teacherWorkContent(student,submission,true)):'<p class="teacher-empty-copy">还没有作业</p>'
 const timestamp=submission?.submittedAt?new Date(submission.submittedAt).toLocaleString():''
 modal.dataset.kind='detail';modal.dataset.student=String(student.id)
 modal.innerHTML='<div class="between"><div><small>'+esc(stepTitle(s.activeLesson,s.step))+'</small><h2>'+esc(student.name)+'</h2></div>'+btn('×','close','round')+'</div><div class="detail-status"><span class="student-state '+st.tone+'">'+st.label+'</span><small>'+(student.online?'在线':'离线')+'</small>'+(student.help?btn('标记已帮助','resolve-help:'+student.id,'green'):'')+'</div>'+
 '<section class="teacher-work-versions"><div class="teacher-version formal"><div class="between"><h3>已交作业</h3>'+(submission?'<small class="student-state done">已提交</small>':'')+'</div>'+(timestamp?'<small class="teacher-version-time">'+esc(timestamp)+'</small>':'')+submissionBody+'</div><div class="teacher-version draft"><div class="between"><h3>当前草稿</h3>'+(student.submissionChanged?'<small class="student-state working">有未提交修改</small>':'')+'</div>'+draftBody+'</div></section>'+
 teacherFeedbackForm(student)+
 '<details class="student-settings" '+(expanded?'open':'')+'><summary>账号、额度与历史作品</summary><p>登录账号：'+esc(student.login)+' · 剩余 '+Math.max(0,student.quota-student.used)+' 张</p><div class="task-actions">'+btn('查看绘本','book:'+student.id,'plain')+btn('设置额度','quota:'+student.id,'plain')+btn('修改账号','rename-student:'+student.id,'plain')+btn('重置密码','reset:'+student.id)+'</div></details>'
 wireTeacherFeedback(student)
 if(!modal.open)modal.showModal()
 modal.scrollTop=scroll
}
function teacherSnapshotBook(student,submission){
 const snapshot=submission?.book
 if(!snapshot||!Array.isArray(snapshot.pages)||!snapshot.pages.length)return null
 const pages={},pageOrder=[]
 for(const page of snapshot.pages){
  if(!Number.isInteger(page.id)||pageOrder.includes(page.id))continue
  pageOrder.push(page.id)
  pages[page.id]={...page,rawPic:page.layout&&page.pic?page.pic:''}
  if(submission.kind==='outline')pages[page.id].outline={text:page.text||'',prompt:page.prompt||'',shot:page.shot||''}
 }
 return pageOrder.length?{id:student.id,name:student.name,title:snapshot.title||submission.prompt||'',bookFormat:snapshot.bookFormat||'square',bookSchema:snapshot.bookSchema||undefined,pageOrder,pages,bodyOrder:pageOrder.filter(i=>pages[i].kind==='inner'),storyIdea:snapshot.storyIdea||'',outlineMode:submission.kind==='outline'}:null
}
function openTeacherBook(student,formal=false){
 if(!student)return
 const fromReview=modal.dataset.kind==='review'&&teacherReviewContext
 const lesson=fromReview?teacherReviewContext.lesson:s.activeLesson
 const step=fromReview?teacherReviewContext.step:s.step
 const submission=student.stepWork?.[lesson+':'+step.id]?.submitted
 const raw=formal?teacherSnapshotBook(student,submission):student
 if(!raw)return toast('暂时没有已提交的绘本')
 const outline=step.kind==='outline'
 const data=outline&&fixedBook(raw)?{...raw,pageOrder:bodyPages(raw),outlineMode:true}:raw
 teacherBookContext={studentId:student.id,formal,data,outline:fixedBook(data)&&outline,returnTo:fromReview?'review':'detail',review:fromReview?teacherReviewContext:null}
 showTeacherBook(data.pageOrder[0])
}
function showTeacherBook(page){
 const c=teacherBookContext;if(!c)return
 const x=c.data,ids=x.pageOrder
 if(!ids.includes(page))page=ids[0]
 const index=ids.indexOf(page)
 modal.dataset.kind='teacher-book'
 modal.innerHTML='<div class="between"><div><small>'+esc(x.name)+' · '+(c.formal?'已交作业':'当前草稿')+'</small><h2>'+esc(x.title)+'</h2></div><div class="teacher-book-top-actions">'+btn('‹ 返回','teacher-book-back','plain')+btn('×','close','round')+'</div></div><div class="modal-page-visual">'+(c.outline?'<div class="teacher-outline-review">'+(x.storyIdea?'<div class="teacher-story-idea"><strong>完整故事构思</strong><p>'+esc(x.storyIdea)+'</p></div>':'')+outlineCard(x,page)+'</div>':teacherPageArt(x,page))+'</div><div class="teacher-book-pagination"><button type="button" class="plain" data-act="teacher-book-turn:'+neighboringPage(x,page,-1)+'"'+(index===0?' disabled':'')+'>‹ 上一页</button><label>跳转到<select id="teacher-book-page" aria-label="跳转到书页">'+ids.map(id=>'<option value="'+id+'"'+(id===page?' selected':'')+'>'+esc(c.outline?outlineLabel(id,x):label(id,x))+'</option>').join('')+'</select></label><button type="button" class="plain" data-act="teacher-book-turn:'+neighboringPage(x,page,1)+'"'+(index===ids.length-1?' disabled':'')+'>下一页 ›</button></div>'
 $('teacher-book-page').onchange=e=>showTeacherBook(Number(e.currentTarget.value))
 if(!modal.open)modal.showModal()
}
function returnTeacherBook(){
 const c=teacherBookContext;if(!c)return
 teacherBookContext=null
 if(c.returnTo==='review'&&c.review)return showReview(c.review.lesson,c.review.step,c.review.backToPlan)
 return showStudentLesson(s.students.find(st=>st.id===c.studentId))
}
let plan=null,planLoading=false
async function showCoursePlan(lesson=s.activeLesson){
 if(planLoading)return
 planLoading=true
 try{plan=await api('course-plan',{lesson});renderCoursePlan()}finally{planLoading=false}
}
function renderCoursePlan(){
 const lesson=plan.lesson
 modal.dataset.kind='plan'
 modal.innerHTML='<div class="between"><div><small>不影响当前课堂，可提前备课</small><h2>课程与环节</h2></div>'+btn('×','close','round')+'</div>'+
 '<label class="plan-picker">课程<select id="plan-lesson">'+lessons.map((l,i)=>'<option value="'+(i+1)+'"'+(lesson===i+1?' selected':'')+'>第 '+(i+1)+' 课 · '+esc(l.title)+'</option>').join('')+'</select></label>'+
 '<div class="plan-steps">'+plan.steps.map(st=>{
  const current=lesson===s.activeLesson&&st.id===s.step.id
  const done=s.students.filter(x=>x.stepWork?.[lesson+':'+st.id]?.submitted).length
  return '<div class="plan-row '+(current?'current':'')+'"><div><strong>环节 '+st.id+' · '+esc(stepTitle(lesson,st))+'</strong><small>'+esc(kindNames[st.kind]||'练习')+' · '+done+'/'+s.students.length+' 已交</small></div><div class="plan-actions">'+btn('作业','step-review:'+st.id,'plain')+btn('编辑','step-editor:'+st.id,'plain')+(current?'<span class="plan-current">当前授课</span>':btn('开始此环节','activate-step:'+st.id,'green'))+'</div></div>'
 }).join('')+btn('＋ 添加教学环节','step-editor:'+(plan.steps.at(-1).id+1),'plain full')+'</div>'
 $('plan-lesson').onchange=e=>showCoursePlan(Number(e.currentTarget.value))
 if(!modal.open)modal.showModal()
}
function showClassSettings(){
 modal.dataset.kind='settings'
 const current=s.classes.find(room=>room.id===s.classId)
 modal.innerHTML='<div class="between"><h2>班级管理</h2>'+btn('×','close','round')+'</div><div class="class-settings-card"><h3>'+esc(current.name)+'</h3><p>'+current.size+'/'+s.classCapacity+' 名学生</p><div class="task-actions">'+btn('＋ 新建学生账号','new','green')+btn('＋ 新建班级','new-class','plain')+'</div></div><section class="class-settings-card book-format-settings"><h3>绘本尺寸</h3><p>当前班级统一使用此画幅，学生创作和阅读端同步显示。</p><form id="book-format-form"><div class="format-editor"><div class="format-swatch" id="format-swatch"'+paperStyle(s)+'></div><div><label for="book-format-picker">基本比例</label><select id="book-format-picker">'+Object.entries(bookFormats).map(([key,f])=>'<option value="'+key+'" '+(key===(s.bookFormat||'square')?'selected':'')+'>'+esc(f.name)+' · '+f.detail+'</option>').join('')+'</select><small class="muted" id="format-description">'+esc(formatOf(s).detail)+'</small></div></div><button class="green full" type="submit">保存绘本尺寸</button></form></section><details class="student-settings"><summary>生图服务状态</summary><p>'+(s.configured?'已配置真实生图密钥':'示范模式，尚未配置生图密钥')+'</p></details>'
 modal.querySelector('[data-act=new]').disabled=current.size>=s.classCapacity
 const picker=$('book-format-picker'),form=$('book-format-form')
 picker.onchange=()=>{const f=bookFormats[picker.value];$('format-swatch').style.setProperty('--page-ratio',f.ratio);$('format-description').textContent=f.detail}
 form.onsubmit=async e=>{e.preventDefault();const submit=form.querySelector('[type=submit]');submit.disabled=true;try{s=await api('book-format',{format:picker.value});dashboard();showClassSettings();toast('本班绘本尺寸已保存')}catch(error){toast(error.message);submit.disabled=false}}
 if(!modal.open)modal.showModal()
}
function showReview(lesson,step,backToPlan=false){
 const k=lesson+':'+step.id,current=lesson===s.activeLesson&&step.id===s.step.id
 teacherReviewContext={lesson,step,backToPlan}
 modal.dataset.kind='review'
 modal.innerHTML='<div class="between"><div>'+ (backToPlan?btn('‹ 返回课程','back-plan','plain'):'')+'<h2>'+esc(stepTitle(lesson,step))+' · 作业对比</h2><small>仅展示已经提交的作业，不混入当前草稿。</small></div>'+btn('×','close','round')+'</div><div class="review-grid">'+s.students.slice().sort((a,b)=>Number(!!b.stepWork?.[k]?.submitted)-Number(!!a.stepWork?.[k]?.submitted)||a.id-b.id).map(st=>{
  const work=st.stepWork?.[k],submitted=work?.submitted
  const book=submitted?.book
  return '<article class="review-card '+(!submitted?'review-unsubmitted':'')+'"><div class="between"><strong>'+esc(st.name)+'</strong><small class="student-state '+(submitted?'done':'idle')+'">'+(submitted?'已提交':work?.prompt?'进行中':'未开始')+'</small></div>'+
   (current&&st.submissionChanged&&submitted?'<small class="teacher-review-changed">当前草稿有未提交修改</small>':'')+
   (submitted?(submitted.slots?.length?submitted.slots.map(sl=>teacherArt(sl.pic,st,'已交作业 · '+sl.label)).join(''):(submitted.pic?teacherArt(submitted.pic,st,'已交作业 · '+(book?'绘本封面':'作品')):''))+'<p>'+esc(book?.title||submitted.prompt||'')+'</p>'+(book&&Array.isArray(book.pages)?'<p class="muted">'+(step.kind==='outline'?'分镜':book.bookSchema===16?'成书':'正文')+' '+esc(book.bookSchema===16?book.pages.length:book.innerPages)+' 页</p>'+btn(step.kind==='outline'?'查看故事分镜':'翻看绘本','teacher-submitted-book:'+st.id,'plain full'):''):'<p class="teacher-empty-copy">还没有作业</p>')+
   (current&&!submitted?btn('查看学生进度','student-lesson:'+st.id,'plain full'):'')+'</article>'
 }).join('')+'</div>'
 if(!modal.open)modal.showModal()
}
function editorValues(){
 const form=$('step-form')
 if(!form||!stepEditor)return
 const v=Object.fromEntries(new FormData(form))
 Object.assign(stepEditor,{title:v.title,kind:v.kind,task:v.task,example:v.example,label:v.label})
 stepEditor.slots=stepEditor.slots.map((sl,i)=>({...sl,label:v['slot-label-'+i]??sl.label,hint:v['slot-hint-'+i]??sl.hint}))
 stepEditor.teaching=stepEditor.teaching.map((row,i)=>({...row,title:v['teach-title-'+i]??row.title,time:v['teach-time-'+i]??row.time,content:v['teach-content-'+i]??row.content,notes:v['teach-notes-'+i]??row.notes}))

}
function renderStepEditor(){
 const d=stepEditor
 const examplesOpen=!!modal.querySelector('.editor-examples[open]'),refsOpen=!!modal.querySelector('.editor-refs[open]')
 modal.dataset.kind='editor'
 modal.innerHTML='<div class="between"><h2>第 '+d.lesson+' 课 · 环节 '+d.stepId+'</h2>'+btn('‹ 返回课程','back-plan','plain')+'</div><form id="step-form"><label>环节名称<input name="title" maxlength="40" required value="'+esc(d.title)+'"></label><label>练习类型<select name="kind">'+Object.entries(kindNames).map(([k,name])=>'<option value="'+k+'" '+(d.kind===k?'selected':'')+'>'+name+'</option>').join('')+'</select></label><label>作业要求<textarea name="task" maxlength="400">'+esc(d.task)+'</textarea></label>'+disclosure('示例说明与图片 · '+d.examples.length+' 张','<label>示例说明<textarea name="example" maxlength="300">'+esc(d.example)+'</textarea></label><div class="reference-strip">'+thumbnails(d.examples,'remove-step-example')+uploadTile('example-upload','上传示例',d.examples.length>=6)+'</div>','editor-examples',examplesOpen)+disclosure('参考素材 · '+d.refs.length+' 张','<p class="muted">学生打开本环节时自动带入这些图片。</p><label>素材类型<select name="label">'+['参考图','主角','配角','场景','风格'].map(v=>'<option '+(d.label===v?'selected':'')+'>'+v+'</option>').join('')+'</select></label><div class="reference-strip">'+thumbnails(d.refs,'remove-step-ref',d.labels)+uploadTile('teacher-ref-upload','上传参考图',d.refs.length>=6)+'</div>','editor-refs',refsOpen)+disclosure('本课独立创作位 · '+d.slots.length,d.slots.map((sl,i)=>'<label>作品 '+(i+1)+'<input name="slot-label-'+i+'" maxlength="40" value="'+esc(sl.label)+'"></label><label>创作提示<textarea name="slot-hint-'+i+'" maxlength="400">'+esc(sl.hint||'')+'</textarea></label>').join('')+'<div class="task-actions">'+btn('＋ 添加创作位','add-template-slot','plain')+'</div>','editor-slots',!!modal.querySelector('.editor-slots[open]'))+disclosure('课件内容与教师讲稿 · '+d.teaching.length+' 页',d.teaching.map((row,i)=>'<details class="ui-disclosure"><summary>第 '+row.page+' 页 · '+esc(row.title)+'</summary><div class="disclosure-body"><label>标题<input name="teach-title-'+i+'" maxlength="120" value="'+esc(row.title)+'"></label><label>时间<input name="teach-time-'+i+'" maxlength="60" value="'+esc(row.time)+'"></label><label>教学内容<textarea rows="5" name="teach-content-'+i+'" maxlength="4000">'+esc(row.content)+'</textarea></label><label>教师讲稿<textarea rows="5" name="teach-notes-'+i+'" maxlength="5000">'+esc(row.notes)+'</textarea></label></div></details>').join(''),'editor-teaching',!!modal.querySelector('.editor-teaching[open]'))+'<div class="err"></div><button class="green full" type="submit">保存本环节</button></form>'
 $('example-upload').onchange=e=>{editorValues();uploadFiles(e.currentTarget,d.examples,'示例图',{},renderStepEditor)}
 $('teacher-ref-upload').onchange=e=>{editorValues();const label=d.label;const before=d.refs.length;uploadFiles(e.currentTarget,d.refs,label,{},()=>{for(const path of d.refs.slice(before))d.labels[path]=label;renderStepEditor()})}
 $('step-form').onsubmit=async e=>{
  e.preventDefault()
  if(uploading)return
  editorValues();const form=e.currentTarget,button=form.querySelector('[type=submit]')
  button.disabled=true
  try{s=await api('step-save',{lesson:d.lesson,stepId:d.stepId,title:d.title,kind:d.kind,task:d.task,example:d.example,examples:d.examples,refs:d.refs,slots:d.slots,teaching:d.teaching});dashboard();await showCoursePlan(d.lesson);toast('教学环节已保存')}
  catch(error){form.querySelector('.err').textContent=error.message;button.disabled=false}
 }
}
let reader
function book(x,i){
 modal.dataset.kind='book'
 reader=x
 if(!x.pageOrder.includes(i))i=x.pageOrder[0]
 const p=x.pages[i]
 modal.innerHTML='<div class="between"><h2>'+esc(x.title)+'</h2>'+btn('×','close','round')+'</div><div class="modal-page-visual">'+(s.teacher?teacherPageArt(x,i):pageVisual(x,i))+'</div><div class="between">'+btn('‹ 上一页','turn:'+neighboringPage(x,i,-1))+'<b>'+label(i,x)+'</b>'+btn('下一页 ›','turn:'+neighboringPage(x,i,1))+'</div>'
 if(!modal.open)modal.showModal()
}
function fields(newPass,reset=false){
 return (reset?'':'<label>账号<input name="login" autocomplete="username" required maxlength="24" placeholder="请输入账号"></label>')+'<label>密码<input name="password" autocomplete="'+(newPass?'new-password':'current-password')+'" type="password" required minlength="8" maxlength="128" placeholder="至少 8 位"></label>'+(newPass?'<label>确认密码<input type="password" autocomplete="new-password" name="confirm" required placeholder="再输入一次密码"></label>':'')+'<div class="err" role="alert"></div>'
}
function wire(action,id){
 const form=$('auth')
 form.onsubmit=async e=>{
 e.preventDefault()
 const v=Object.fromEntries(new FormData(form))
 const error=form.querySelector('.err'),submit=form.querySelector('[type=submit]')
 if(action!=='login'&&v.password!==v.confirm){error.textContent='两次密码不一致';return}
 submit.disabled=true
 try{
 const data=await api(action,{...v,id})
 if(data.key){sessionStorage.removeItem(storage);key=null;location.reload();return}
 s=data;dashboard()
 const account=action==='create'?v.login.trim().toLowerCase():s.students.find(x=>x.id===id).login
 const message='小小星球\n账号：'+account+'\n密码：'+v.password
 modal.innerHTML='<h2>登录信息已准备好</h2><p>请单独发给家长，关闭后不再显示密码。</p><textarea readonly id="message"></textarea><div class="between">'+btn('复制账号和密码','clipboard','green')+btn('完成','close')+'</div>'
 $('message').value=message
 }catch(e){error.textContent=e.message;submit.disabled=false}
 }
}
modal.onclose=()=>{castDraft=null;modal.removeAttribute('aria-labelledby');delete modal.dataset.kind;delete modal.dataset.student;modal.replaceChildren()}
function studentCredentialsForm(){
 if(portal!=='student'||localPreview)return
 modal.dataset.kind='student-credentials'
 modal.innerHTML='<div class="between"><h2>修改账号与密码</h2>'+btn('×','close','round')+'</div><p class="muted">可只改账号、只改密码，也可以一起改。不改密码时留空；修改密码后需重新登录。</p><form id="student-credentials-form"><label>登录账号<input name="login" value="'+esc(s.login||'')+'" required minlength="2" maxlength="24" autocomplete="username" placeholder="例如 lele 或 123456"></label><label>当前密码<input name="currentPassword" type="password" autocomplete="current-password" required maxlength="128"></label><label>新密码（选填）<input name="password" type="password" autocomplete="new-password" minlength="8" maxlength="128" placeholder="不修改请留空，至少 8 位"></label><label>确认新密码<input name="confirm" type="password" autocomplete="new-password" maxlength="128" placeholder="修改密码时填写"></label><div class="err" role="alert"></div><button class="green full" type="submit">保存修改</button></form>'
 if(!modal.open)modal.showModal()
 const form=$('student-credentials-form')
 form.onsubmit=async e=>{
  e.preventDefault();const v=Object.fromEntries(new FormData(form)),button=form.querySelector('[type=submit]'),error=form.querySelector('.err')
  if(v.password!==v.confirm){error.textContent='两次新密码不一致';return}
  if(v.login.trim().toLowerCase()===s.login&&!v.password){error.textContent='请至少修改一项';return}
  button.disabled=true
  try{
   await requireStudentSaved()
   const result=await api('change-credentials',{login:v.login,currentPassword:v.currentPassword,password:v.password,confirm:v.confirm})
   form.reset()
   if(result.passwordChanged){sessionStorage.removeItem(storage);sessionStorage.setItem('studentPasswordChanged','1');key=null;location.reload();return}
   s.login=result.login;showProfile();toast('账号已修改，原密码和作品不变')
  }catch(err){error.textContent=err.message;button.disabled=false}
 }
}
async function automaticReset(id,button){
 if(portal!=='teacher')return
 button.disabled=true
 try{
  const {issuedAccount,...state}=await api('reset',{id,auto:true});s=state;dashboard()
  modal.innerHTML='<div class="between"><h2>新登录信息已准备好</h2>'+btn('×','close','round')+'</div><p>旧密码及会话已失效。请单独发给家长，关闭后不再显示新密码。</p><textarea readonly id="message" rows="4"></textarea><div class="task-actions">'+btn('复制账号和密码','clipboard','green')+btn('完成','close','plain')+'</div>'
  $('message').value='小小星球｜学生登录信息\n昵称：'+issuedAccount.name+'\n账号：'+issuedAccount.login+'\n密码：'+issuedAccount.password
 }catch(err){toast(err.message);button.disabled=false}
}
function renameStudentForm(id){
 if(portal!=='teacher')return
 const student=s.students.find(x=>x.id===id);if(!student)return
 modal.dataset.kind='student-account'
 modal.innerHTML='<div class="between"><h2>修改登录账号 · '+esc(student.name)+'</h2>'+btn('×','close','round')+'</div><p class="muted">建议用简短数字或好记的拼音。改后旧账号不能再登录，原密码、作品、额度和当前登录状态保持不变。</p><form id="rename-student-form"><label>新账号<input name="login" required minlength="2" maxlength="24" autocomplete="off" value="'+esc(student.login)+'" placeholder="例如 lele 或 123456"></label><div class="err" role="alert"></div><button class="green full" type="submit">保存新账号</button></form>'
 if(!modal.open)modal.showModal()
 const form=$('rename-student-form')
 form.onsubmit=async e=>{e.preventDefault();const v=Object.fromEntries(new FormData(form)),button=form.querySelector('[type=submit]');button.disabled=true
  try{s=await api('rename-student',{id,login:v.login});dashboard();showStudentLesson(s.students.find(x=>x.id===id));toast('登录账号已更新，密码和作品不变')}
  catch(error){form.querySelector('.err').textContent=error.message;button.disabled=false}
 }
}
function account(id){
 modal.dataset.kind='account'
 const reset=!!id
 const current=s.classes.find(room=>room.id===s.classId)
 if(!reset&&current.size>=s.classCapacity)return toast('本班已满，请新建或切换班级')
 if(!reset){
  modal.innerHTML='<div class="between"><div><small>'+esc(current.name)+' · 剩余 '+(s.classCapacity-current.size)+' 个名额</small><h2>新建学生账号</h2></div>'+btn('×','close','round')+'</div><form id="quick-student"><label>学生昵称<input name="name" maxlength="15" required placeholder="例如：小星星" autocomplete="off"></label><label>自定义账号 <small>选填</small><input name="login" maxlength="24" placeholder="例如 lele，留空生成6位数字" autocomplete="off"></label><details class="ui-disclosure"><summary>自定义密码（选填）</summary><div class="disclosure-body"><label>密码<input name="password" type="password" autocomplete="new-password" minlength="8" maxlength="128" placeholder="留空由系统安全生成"></label><label>确认密码<input name="confirm" type="password" autocomplete="new-password" placeholder="自定义时再输入一次"></label></div></details><small class="muted">不填写账号时自动生成6位数字，密码留空则安全生成。创建后请立即复制登录信息，关闭后不再显示密码。</small><div class="err" role="alert"></div><button class="green full" type="submit">创建学生</button></form>'
  if(!modal.open)modal.showModal()
  const form=$('quick-student')
  form.onsubmit=async e=>{
   e.preventDefault()
   const values=Object.fromEntries(new FormData(form)),button=form.querySelector('[type=submit]')
   if(values.password!==values.confirm){form.querySelector('.err').textContent='两次密码不一致';return}
   button.disabled=true
   try{
    const {issuedAccount,createdStudentId,...state}=await api('issue-student',{name:values.name,login:values.login,password:values.password})
    s=state;dashboard()
    modal.innerHTML='<div class="between"><h2>登录信息已准备好</h2>'+btn('×','close','round')+'</div><div class="created-student"><strong>'+esc(issuedAccount.name)+'</strong><p>请单独发给家长，关闭后不再显示密码。忘记密码可在学生详情中重置。</p></div><textarea readonly id="message" rows="4"></textarea><div class="task-actions">'+btn('复制账号和密码','clipboard','green')+btn('完成','close','plain')+(localPreview?'<a class="plain open-student" target="_blank" rel="noopener" href="/student/?student='+createdStudentId+'">进入该学生端 ↗</a><a class="plain open-student" target="_blank" rel="noopener" href="/student/?login=1&amp;fresh=1">打开学生登录页 ↗</a>':'')+'</div>'
    $('message').value='小小星球｜学生登录信息\n昵称：'+issuedAccount.name+'\n账号：'+issuedAccount.login+'\n密码：'+issuedAccount.password
   }catch(error){form.querySelector('.err').textContent=error.message;button.disabled=false}
  }
  return
 }
 modal.innerHTML='<div class="between"><h2>'+(reset?'重置密码 · '+esc(s.students.find(x=>x.id===id).login):'新建学生账号')+'</h2>'+btn('×','close','round')+'</div><form id="auth">'+(reset?'<p>原密码及登录会话将失效，作品和剩余额度保留。</p>':'<p>加入 '+esc(current.name)+' · 剩余 '+(s.classCapacity-current.size)+' 个名额</p><label>学生笔名<input name="name" maxlength="15" placeholder="可选，建议使用昵称"></label>')+fields(true,reset)+'<button class="green full" type="submit">'+(reset?'保存新密码':'创建账号')+'</button></form>'+(reset?btn('自动生成新密码并重置','reset-auto:'+id,'plain full'):'')
 if(!modal.open)modal.showModal();wire(reset?'reset':'create',id)
}
function classForm(){
 modal.dataset.kind='class'
 modal.innerHTML='<div class="between"><h2>新建班级</h2>'+btn('×','close','round')+'</div>'+
 '<form id="class-form"><label for="class-name">班级名称</label><input id="class-name" name="name" required maxlength="32" placeholder="例如：周六上午班">'+
 '<div class="err" role="alert"></div><button class="green full" type="submit">创建班级</button></form>'
 const form=$('class-form')
 form.onsubmit=async event=>{
  event.preventDefault()
  const submit=form.querySelector('[type=submit]')
  submit.disabled=true
  try{
   s=await api('create-class',{name:form.elements.name.value})
   modal.close()
   dashboard()
   toast('班级已创建，可以添加学生了')
  }catch(error){
   form.querySelector('.err').textContent=error.message
   submit.disabled=false
  }
 }
 modal.showModal()
}
async function login(){
 let setup;try{({setup}=await api('info'))}catch(e){main.innerHTML='<div class="card top">连接不到课堂服务，请重新启动绘本课堂后刷新。</div>';return}
 tools.innerHTML='<span class="plain">'+(portal==='teacher'?'教师管理端':'学生创作端')+'</span>'
 main.innerHTML='<div class="welcome card"><img src="/cover2.png" alt="小动物和它们的彩虹画"><form id="auth"><h1>'+(setup?'创建教师账号':portal==='teacher'?'教师登录':'小作者登录')+'</h1><p>'+(setup?'首次使用，请先设置自己的教师账号和密码。':portal==='teacher'?'管理学生、作品和生图额度。':'用老师给你的账号和密码，开始创作吧！')+'</p>'+fields(setup)+'<button type="submit" class="green full">'+(setup?'创建并进入教师端':portal==='teacher'?'进入教师工作台　→':'进入小小星球　→')+'</button></form></div>'
 if(sessionStorage.getItem('studentPasswordChanged')==='1'&&portal==='student'){sessionStorage.removeItem('studentPasswordChanged');const p=$('auth').querySelector('p');if(p)p.textContent='登录信息已修改，请使用最新账号和密码登录。'}
 wire(setup?'setup':'login')
}
function voice(id){
 const SR=window.SpeechRecognition||window.webkitSpeechRecognition
 if(!SR)return toast('请用键盘上的语音输入，或请家长帮忙打字')
 const rec=new SR(),el=$(id)
 rec.lang='zh-CN';const trigger=main.querySelector('[data-act="voice:'+id+'"]');if(trigger){trigger.setAttribute('aria-pressed','true');trigger.classList.add('voice-listening');trigger.disabled=true}
 const reset=()=>{if(trigger?.isConnected){trigger.removeAttribute('aria-pressed');trigger.classList.remove('voice-listening');trigger.disabled=false}}
 rec.onresult=e=>{if(!el.isConnected||el.disabled)return;el.value=(el.value+e.results[0][0].transcript).slice(0,el.maxLength);el.oninput()}
 rec.onerror=()=>{reset();toast('没听清，请检查麦克风权限，也可以打字')};rec.onend=reset
 try{rec.start();toast('正在听，请说出你的想法…')}catch(error){reset();toast('麦克风暂时无法使用，请直接输入')}
}
document.onclick=async e=>{
 const b=e.target.closest('[data-act]');if(!b)return
 const [a,v]=b.dataset.act.split(':'),n=Number(v)
 try{
 if(changingCharacters)return
 if(portal==='student'&&a==='draft-retry'){await flushStudentDrafts(true);showDraftConflict();return}
 if(portal==='student'&&(a==='draft-restore'||a==='draft-discard'))return await resolveDraftConflict(v,a==='draft-restore')
 if(portal==='student'&&(a==='book-next-missing'||a==='feedback-page')){
  const page=a==='feedback-page'?s.feedback?.page:nextMissingPage()
  if(Number.isInteger(page)&&workPages(s,s.step.kind).includes(page)&&s.practiceOpen&&!drawing&&!submitting&&!uploading){bookPreviewChoice=null;bookCursor=page;render();main.querySelector('[data-act="book-page:'+page+'"]')?.scrollIntoView({block:'nearest'})}
  return
 }
 if(portal==='student'&&a==='work-slot'){
  if(submitting||uploading||!s.practiceOpen||!studentSlots().some(sl=>sl.id===n))return
  slotCursor=n;render();return
 }
 if(portal==='student'&&(a==='work-assets'||a==='book-assets')){if(!s.practiceOpen||uploading||(a==='work-assets'?slotBusyNow():bookPageBusy(bookCursor)))return;return showAssetPicker(a==='book-assets')}
 if(portal==='student'&&a==='asset-pick'){
  const pic=assetChoices[n]?.pic,book=modal.dataset.kind==='book-assets';if(!pic||!s.practiceOpen)return
  const w=book?bookPage():currentWork(),max=book?bookRefLimit(s,bookCursor):(s.referenceLimit||6)
  if(w.refs.length+Number(!!w.useHero)>=max)return toast('参考图数量已满')
  if(!w.refs.includes(pic))w.refs.push(pic);modal.close();book?saveBookPage():saveWork();render();return
 }
 if(a==='download-portfolio'&&portal==='student'){await downloadPortfolio();return}
 if(a==='student-certificate'&&portal==='student')return await showStudentCertificate()
 if(a==='download-certificate'&&portal==='student'){await downloadCertificate();return}
 if(a==='download-art'&&portal==='student'){await downloadArt(modal.dataset.pic);return}
 if(a==='profile'){return showProfile()}
 if(a==='profile-hero'){return showProfileImage(primaryHero(s),'我的主角')}
 if(a==='profile-work'){return showProfileImage(profileWorks[n]?.pic,'我的作品')}
 if(a==='preview-switch'&&localPreview){
  if(drawing||submitting||uploading||anyBookBusy())return toast('请等当前操作完成再切换')
  await requireStudentSaved()
  const roster=(await api('local-preview',{studentId:s.id}));key=roster.key;sessionStorage[storage]=key;previewStudents=roster.students
  modal.dataset.kind='profile-preview'
  modal.innerHTML='<div class="between"><h2>切换联调学生</h2>'+btn('×','close','round')+'</div><div class="plan-steps">'+previewStudents.map(st=>'<div class="plan-row"><div><strong>'+esc(st.name)+'</strong><small>'+esc(st.className)+'</small></div>'+btn(st.id===s.id?'当前学生':'进入','preview-student:'+st.id,st.id===s.id?'plain':'green')+'</div>').join('')+'</div>'
  if(!modal.open)modal.showModal();return
 }
 if(a==='preview-student'&&localPreview){
  if(drawing||submitting||uploading||anyBookBusy())return toast('请等当前操作完成再切换')
  await requireStudentSaved()
  sessionStorage.previewStudentId=String(n);localStorage.previewStudentId=String(n)
  location.assign('/student/?student='+n);return
 }
 if(a==='logout'){await requireStudentSaved();await api('logout');sessionStorage.removeItem(storage);location.reload();return}
 if(switchingClass)return
 if(a==='new-class')return classForm()
 if(a==='new')return account()
 if(a==='quota'){
 const x=s.students.find(x=>x.id===n)
 const value=prompt('设置 '+x.login+' 的总张数（已用 '+x.used+' 张，剩余 = 总数 − 已用）',x.quota)
 if(value===null||!value.trim())return
 const updated=await api('quota',{id:n,total:Number(value)})
 if(!switchingClass&&s.classId===updated.classId){s=updated;dashboard()}
 return}
 if(a==='rename-student')return renameStudentForm(n)
 if(a==='reset')return account(n)
 if(a==='reset-auto')return automaticReset(n,b)
 if(a==='change-credentials')return studentCredentialsForm()
 if(a==='formal-password'){location.assign('/student/?login=1&fresh=1');return}
 if(a==='clipboard'){try{await navigator.clipboard.writeText($('message').value);b.textContent='已复制'}catch{$('message').select();b.textContent='请手动复制'}return}
 if(a==='close'){if(uploading)return;teacherExitFullscreen(modal);return modal.close()}
 if(a==='book-length'&&!fixedBook(s))return bookLengthForm()
 if(a==='character-library')return openCharacterLibrary()
 if(a==='cast-mode'||a==='cast-role'){
  if(a==='cast-mode'){
   castDraft.mode=v
   if(v==='single')castDraft.ids=castDraft.ids.slice(0,1)
  }else{
   const ids=castDraft.ids
   castDraft.ids=ids.includes(n)?ids.filter(id=>id!==n):castDraft.mode==='single'?[n]:[...ids,n]
  }
  castDraft.changed=true
  renderCharacterLibrary()
  modal.querySelector('[data-act="'+b.dataset.act+'"]').focus({preventScroll:true})
  return
 }
 if(a==='apply-cast'||a==='edit-character'||a==='create-character'){
  changingCharacters=true
  b.disabled=true
  try{
   await applyCast()
   if(a==='create-character'){
    await requireStudentSaved()
    const result=await api('create-character',{lessonContext:s.activeLesson})
    Object.assign(s,{characters:result.characters,characterId:result.characterId,page:result.page})
   }
   if(a==='edit-character')edit('activeCharacter',n,-1)
   if(modal.open)modal.close()
   render()
   if(a==='apply-cast')toast('本页的出场角色已保存')
   else $('character-name')?.scrollIntoView({block:'nearest'})
  }finally{changingCharacters=false;b.disabled=false}
  return
 }
 if(a==='read')return book(s,s.page)
 if(a==='turn')return book(reader,n)
 if(a==='book'){const student=s.students.find(x=>x.id===n);return book(student,student.page)}
 if(a==='teacher-art'&&s.teacher)return openTeacherArt(b)
 if(a==='teacher-art-close'&&s.teacher)return teacherCloseArt()
 if(a==='teacher-art-prev'&&s.teacher)return turnTeacherArt(-1)
 if(a==='teacher-art-next'&&s.teacher)return turnTeacherArt(1)
 if((a==='teacher-art-minus'||a==='teacher-art-plus')&&s.teacher){teacherArtZoom=Math.max(1,Math.min(4,teacherArtZoom+(a==='teacher-art-plus' ? .5 : -.5)));return applyTeacherArtZoom()}
 if(a==='teacher-art-full'&&s.teacher)return teacherEnterFullscreen(teacherArtViewer)
 if(a==='publication-open'&&s.teacher){s=await api('state');dashboard();return showPublication()}
 if(a==='publication-award'&&s.teacher)return openPublicationAward(n)
 if(a==='award-confirm'&&s.teacher)return await confirmPublicationAward()
 if(a==='award-back'&&s.teacher){if(awardBusy)return;awardContext=null;return renderPublication()}
 if(a==='award-download'&&s.teacher&&awardContext?.issued)return await certificateFile(awardContext.issued.name)
 if(a==='publication-start'&&s.teacher)return startPublication(n)
 if(a==='publication-prev'&&s.teacher)return turnPublication(-1)
 if(a==='publication-next'&&s.teacher)return turnPublication(1)
 if(a==='publication-full'&&s.teacher)return teacherEnterFullscreen(modal)
 if(a==='publication-back'&&s.teacher)return renderPublication()
 if(a==='teacher-filter'&&s.teacher){if(['all','help','unfinished','submitted'].includes(v)){teacherFilter=v;dashboard()}return}
 if(a==='teacher-draft-book'&&s.teacher)return openTeacherBook(s.students.find(st=>st.id===n),false)
 if(a==='teacher-submitted-book'&&s.teacher)return openTeacherBook(s.students.find(st=>st.id===n),true)
 if(a==='teacher-book-turn'&&s.teacher)return showTeacherBook(n)
 if(a==='teacher-book-back'&&s.teacher)return returnTeacherBook()
 if(a==='student-lesson'){s=await api('state');dashboard();return showStudentLesson(s.students.find(x=>x.id===n))}
 if(a==='resolve-help'){
  s=await api('resolve-help',{id:n});dashboard();showStudentLesson(s.students.find(x=>x.id===n));toast('已标记为帮助完成');return
 }
 if(a==='class-settings')return showClassSettings()
 if(a==='course-overview'&&s.teacher)return showCourseOverview()
 if(a==='course-plan')return await showCoursePlan(Number.isInteger(n)&&n>=1&&n<=8?n:s.activeLesson)
 if(a==='add-template-slot'&&s.teacher){editorValues();if(stepEditor.slots.length>=8)return toast('最多8个创作位');stepEditor.slots.push({id:Math.max(0,...stepEditor.slots.map(sl=>sl.id))+1,label:'新作品',hint:''});renderStepEditor();return}
 if(a==='back-plan'){if(uploading)return;return await showCoursePlan(plan?.lesson||s.activeLesson)}
 if(a==='phase'){
  if(switchingLesson)return
  switchingLesson=true
  try{
   const target=v
   if(['listen','practice'].includes(target)&&target!==classPhase(s)){s=await api('classroom-control',{practiceOpen:target==='practice'});dashboard()}
  }finally{switchingLesson=false}
  return
 }
 if(a==='review-current'||a==='step-review'){
  if(switchingLesson)return
  const fromPlan=a==='step-review'&&modal.dataset.kind==='plan'
  const lesson=fromPlan?plan.lesson:s.activeLesson,step=fromPlan?plan.steps.find(x=>x.id===n):s.step
  switchingLesson=true
  try{s=await api('state')}finally{switchingLesson=false}
  if(step)showReview(lesson,step,fromPlan)
  return
 }
 if(a==='activate-step'||a==='next-step'||a==='step-select'){
  if(switchingLesson)return
  const lesson=a==='activate-step'?plan.lesson:s.activeLesson
  if(lesson===s.activeLesson&&n===s.step.id)return
  switchingLesson=true
  try{s=await api('activate-step',{lesson,stepId:n});if(modal.open)modal.close();dashboard();toast('已切换环节，全班进入听课状态')}finally{switchingLesson=false}
  return
 }
 if(a==='step-editor'){
  const lesson=plan?.lesson||s.activeLesson,st=(plan?.steps||s.steps).find(x=>x.id===n)
  stepEditor={lesson,stepId:n,title:st?.title||'新环节',kind:st?.kind||'image',task:st?.task||(n===1?lessons[lesson-1].task:''),example:st?.example||(n===1?examples[lesson-1].text:''),examples:[...(st?.examples||[])],refs:[...(st?.refs||[])],labels:{...(st?.referenceLabels||{})},label:'参考图',slots:structuredClone(st?.slots||[]),teaching:structuredClone(st?.teaching||[])}
  renderStepEditor();if(!modal.open)modal.showModal();return
 }
 if(a==='remove-step-example'||a==='remove-step-ref'){
  if(uploading)return
  editorValues();(a==='remove-step-example'?stepEditor.examples:stepEditor.refs).splice(n,1);renderStepEditor();return
 }
 if(a==='step-toggle-hero'){
  if(slotBusyNow()||submitting||uploading||!s.practiceOpen||!primaryHero(s))return
  const w=currentWork()
  if(!w.useHero&&w.refs.length>=(s.referenceLimit||6))return toast('请先移除一张参考图')
  w.useHero=!w.useHero;saveWork();render();return
 }
 if(a==='book-assignment'&&portal==='student')return showBookAssignment()
 if(a==='book-page-manager'&&portal==='student')return showBookPageManager()
 if(a==='book-add-page'&&portal==='student')return mutateBookPage('add',{after:bookCursor})
 if(a==='book-remove-page'&&portal==='student')return mutateBookPage('remove',{page:bookCursor})
 if(a==='book-move'&&portal==='student')return mutateBookPage('move',{page:bookCursor,direction:n})
 if(a==='book-restore'&&portal==='student')return mutateBookPage('restore',{page:n,after:bookCursor})
 if(['book-page','book-pick','book-confirm-pick','book-cancel-pick','book-remove-ref','book-add-ref','book-toggle-hero'].includes(a)){
  if(!s.practiceOpen||!isBookKind(s.step.kind)||drawing||submitting||uploading)return
  const p=bookPage()
  if(a==='book-page'){if(workPages(s,s.step.kind).includes(n)){bookPreviewChoice=null;bookCursor=n;render()}return}
  if(s.step.kind!=='book'||templateKind(s,bookCursor)||bookPageBusy(bookCursor))return
  if(a==='book-pick'){const r=p.results.find(r=>r.id===v);if(r){bookPreviewChoice=r.id===p.selected?null:{context:stepKey()+':'+bookCursor,id:r.id};render()}return}
  if(a==='book-cancel-pick'){bookPreviewChoice=null;render();return}
  if(a==='book-confirm-pick'){const r=pendingBookPreview(p);if(!r)return;bookPreviewChoice=null;p.selected=r.id;p.pic=r.pic;p.rawPic=r.pic;p.integrated=!!r.integrated;toast('已确定使用这张图')}
  if(a==='book-remove-ref')p.refs.splice(n,1)
  if(a==='book-add-ref'&&p.refs.length+Number(!!p.useHero&&!!primaryHero(s))<bookRefLimit(s,bookCursor)&&!p.refs.includes(s.step.refs[n]))p.refs.push(s.step.refs[n])
  if(a==='book-toggle-hero'&&primaryHero(s)){if(!p.useHero&&p.refs.length>=bookRefLimit(s,bookCursor))return toast('请先移除一张参考图');p.useHero=!p.useHero}
  saveBookPage();render();return
 }
 if(portal==='student'&&a==='book-save-next'){
  if(!s.practiceOpen||drawing||submitting||uploading)return
  await requireStudentSaved()
  const ids=workPages(s,s.step.kind),next=ids[ids.indexOf(bookCursor)+1];if(next!==undefined){bookCursor=next;bookPreviewChoice=null;render()}else toast('已保存最后一页')
  return
 }
 if(portal==='student'&&a==='template-color'){
  const color=v;if(!s.practiceOpen||s.step.kind!=='book'||bookKind(s,bookCursor)!=='endpaper'||!/^#[0-9a-f]{6}$/i.test(color)||uploading||submitting)return
  const q=bookPage();q.template.color=color;saveBookPage();render();return
 }
 if(portal==='student'&&a==='template-assets'){
  if(!s.practiceOpen||s.step.kind!=='book'||!templateKind(s,bookCursor)||uploading)return
  return showTemplateAssetPicker()
 }
 if(portal==='student'&&['template-asset-pick','template-hero','template-remove'].includes(a)){
  if(!s.practiceOpen||s.step.kind!=='book'||!templateKind(s,bookCursor)||uploading)return
  const q=bookPage(),limit=templatePictureLimit()
  if(a==='template-remove')q.templatePics.splice(n,1)
  else{
   const pic=a==='template-hero'?primaryHero(s):assetChoices[n]?.pic
   if(!pic)return
   if(!q.templatePics.includes(pic)){if(q.templatePics.length>=limit)return toast('这页最多放 '+limit+' 张插画');q.templatePics.push(pic)}
  }
  q.templatePic=q.pic=q.templatePics[0]||'';saveBookPage();if(modal.open)modal.close();render();return
 }
 if(a==='book-draw'||a==='book-submit'){
  if(drawing||submitting||uploading||!s.practiceOpen||!isBookKind(s.step.kind))return
  const payload=bookPayload(),isDraw=a==='book-draw'
  if(isDraw){if(templateKind(s,payload.page)||s.step.kind!=='book'||bookPageBusy(payload.page)||(!activeBookPages().size&&s.pending)||!s.generationOpen||(s.live&&bookRemaining()<=0)||!payload.prompt?.trim())return;return await startBookGeneration(payload)}
  if(anyBookBusy())return
  if(!isDraw&&pendingBookPreview(bookPage()))return toast('请先确定使用哪张图片')
  if(isDraw){bookPreviewChoice=null;payload.layout=bookCursor===0?'cover':bookCursor===backCover?'pure':'bottom'}
  if(isDraw&&!payload.prompt.trim())return toast('先写下画面描述')
  if(isDraw&&!s.generationOpen)return
  const errorContext=drawErrorContext(bookCursor)
  if(isDraw)generationError=null
  drawing=isDraw;submitting=!isDraw;render()
  try{
   await requireStudentSaved()
   s=await api(isDraw?'book-page-generate':'book-submit',isDraw?{...payload,expected:expectedFor('book-page-work',payload),approved:s.live}:{lesson:payload.lesson,stepId:payload.stepId})
   toast(isDraw?'这一页画好啦！':s.step.kind==='outline'?'故事分镜已交给老师':'绘本作业已交给老师')
  }catch(error){if(isDraw)generationError={context:errorContext,message:error.message};throw error}finally{drawing=false;submitting=false;render()}
  return
 }
 if(a==='remove-work-ref'||a==='add-teacher-ref'||a==='step-pick'){
  if(slotBusyNow()||submitting||uploading||!s.practiceOpen)return
  const w=currentWork()
  if(a==='remove-work-ref')w.refs.splice(n,1)
  if(a==='add-teacher-ref'&&w.refs.length+Number(!!w.useHero&&!!primaryHero(s))<(s.referenceLimit||6)&&!w.refs.includes(s.step.refs[n]))w.refs.push(s.step.refs[n])
  if(a==='step-pick')w.selected=v
  saveWork();render();return
 }
 if(a==='step-draw'||a==='step-submit'){
  if(slotBusyNow()||submitting||uploading||!s.practiceOpen)return
  const w=currentWork(),payload=workPayload()
  if(!w.prompt.trim())return toast('先写下你的想法吧')
  if(a==='step-draw'&&!s.generationOpen)return
  if(a==='step-draw')return await startSlotGeneration(payload)
  const errorContext=drawErrorContext()
  drawing=a==='step-draw';submitting=!drawing
  if(drawing)generationError=null
  render()
  try{
   await requireStudentSaved()
   const result=await api(drawing?'step-generate':'step-submit',{...payload,expected:expectedFor('step-work',payload),approved:s.live})
   s=result;toast(drawing?'图片画好啦！':'作业已交给老师')
  }catch(error){if(drawing)generationError={context:errorContext,message:error.message};throw error}finally{drawing=false;submitting=false;render()}
  return
 }
 if(a==='set-lesson'){
  if(switchingLesson||n===s.activeLesson)return
  switchingLesson=true
  try{s=await api('lesson',{lesson:n});dashboard()}
  finally{switchingLesson=false}
  return
 }
 if(a==='submit-lesson'){
  if(submitting)return
  submitting=true
  const lesson=selectedLesson,page=s.page
  b.disabled=true;b.textContent='正在提交…'
  try{
   await requireStudentSaved()
   const result=await api('submit-lesson',{lesson,page,characterId:s.characterId,lessonContext:lesson})
   s.lessonSubmissions=result.lessonSubmissions
   toast('第 '+lesson+' 课已交给老师')
  }finally{submitting=false;render()}
  return
 }
 if(a==='voice')return voice(v)
 if(a==='page')edit('page',n,n)
 if(a==='help')edit('help',!s.help)
 if(a==='name'){const name=prompt('你的笔名（最多 15 字）',s.name);if(name?.trim())edit('name',name.trim().slice(0,15))}
 if(a==='clear'||a==='pick')edit('pic',a==='clear'?'':s.history[n].pic)
 if(a==='draw'){
 if(drawing||!s.practiceOpen||!s.generationOpen)return
 const page=s.page,characterId=s.characterId,num=Number($('amount').value),lessonContext=s.activeLesson
 drawing=true;b.disabled=true;b.textContent='正在画画…'
 try{await requireStudentSaved();const r=await api('draw',{page,n:num,approved:s.live,characterId,lessonContext});Object.assign(s,{history:r.history,used:r.used,pending:0,activeLesson:r.activeLesson,practiceOpen:r.practiceOpen,generationOpen:r.generationOpen,taskOverride:r.taskOverride,exampleText:r.exampleText});toast(label(page)+'画好了 '+r.count+' 张，挑一张吧！')}
 finally{drawing=false;render()}return}
 render()
 }catch(err){toast(err.message)}
}

async function init(){
 try{
  const info=await api('info')
  if(freshFormal){
   await api('forget-login');params.delete('fresh');history.replaceState(null,'',location.pathname+'?'+params.toString()+location.hash);return login()
  }
  if(info.localPreview&&!formalLogin){
   const preview=await api('local-preview',{studentId:Number((portal==='student'&&new URLSearchParams(location.search).get('student'))||sessionStorage.previewStudentId||localStorage.previewStudentId||0),classId:Number(localStorage.previewClassId||1)})
   localPreview=true;key=preview.key;sessionStorage[storage]=key;previewStudents=preview.students
   if(portal==='student'){sessionStorage.previewStudentId=String(preview.id);localStorage.previewStudentId=String(preview.id)}
  }
 }catch(e){return login(e.message)}
 try{s=await api();selectedLesson=s.activeLesson;if(key)sessionStorage[storage]=key;loadStudentDrafts();reconcileStudentDrafts();render();scheduleDraftFlush()}catch(e){return login(esc(e.message))}
 setInterval(async()=>{
 try{
 if(s.teacher){
  const liveDetail=modal.open&&modal.dataset.kind==='detail',detailId=Number(modal.dataset.student)
  if(teacherArtViewer?.open||(modal.open&&!liveDetail)||switchingLesson||switchingClass||teacherFeedbackBusy)return
  const before=s,latest=await api()
  if(!teacherArtViewer?.open&&s===before&&!switchingLesson&&!switchingClass&&!teacherFeedbackBusy&&(!modal.open||modal.dataset.kind==='detail')&&JSON.stringify(latest)!==JSON.stringify(s)){
   s=latest;dashboard()
   if(modal.open&&modal.dataset.kind==='detail'&&!$('teacher-feedback-form')?.contains(document.activeElement))showStudentLesson(s.students.find(x=>x.id===detailId))
  }
 }else if(!submitting&&!resizingBook&&!uploading){
  const r=await api('ping')
  if(submitting||resizingBook||uploading)return
  if(!drawing&&(!r.pending||r.pendingPages?.length)&&r.practiceOpen&&r.activeLesson===s.activeLesson&&r.step?.id===s.step.id&&draftEntries().some(d=>d.status==='保存未完成'||d.status==='待同步'))void flushStudentDrafts(true)
  const certificateChanged=JSON.stringify(s.certificate??null)!==JSON.stringify(r.certificate??null)
   if(certificateChanged){s.certificate=r.certificate??null;refreshStudentCertificateUI();if(s.certificate)toast('🎉 老师发放了你的专属奖状，去我的主页领取吧！')}
   const feedbackChanged=JSON.stringify(s.feedback)!==JSON.stringify(r.feedback)
  if(feedbackChanged||s.submissionChanged!==r.submissionChanged){s.feedback=r.feedback;s.submissionChanged=r.submissionChanged;renderStudentNotices()}
  const sameSlot=studentSlots().length&&r.activeLesson===s.activeLesson&&r.step?.id===s.step.id&&r.practiceOpen===s.practiceOpen&&main.dataset.view==='single'
   const localSlotsRunning=localSlotJobs.size>0
   if(sameSlot&&localSlotsRunning){if((r.bookJobRevision||0)>=(s.bookJobRevision||0)){s.bookJobRevision=r.bookJobRevision;s.pendingSlots=r.pendingSlots||[];s.pending=r.pending;s.used=r.used;s.quota=r.quota};updateWorkGuidance()}
   const sameBook=s.step.kind==='book'&&r.step?.kind==='book'&&r.activeLesson===s.activeLesson&&r.step.id===s.step.id&&main.dataset.view==='book'
   const remoteFinished=(s.pendingPages||[]).some(page=>!(r.pendingPages||[]).includes(page)&&!localBookJobs.has(bookJobKey(page)))
   const localRunning=[...localBookJobs.values()].some(job=>job.scope===draftScopeFor(s))
   if(sameBook&&localRunning&&!remoteFinished){applyBookJobStatus(r);updateBookJobUI(bookCursor)}
   const changed=JSON.stringify(s.step)!==JSON.stringify(r.step)||JSON.stringify(s.pageOrder)!==JSON.stringify(r.pageOrder)||['bookFormat','activeLesson','practiceOpen','generationOpen','taskOverride','exampleText','pending','quota','used','innerPages','help'].some(k=>s[k]!==r[k])||JSON.stringify(s.pendingPages||[])!==JSON.stringify(r.pendingPages||[])||JSON.stringify(s.pendingSlots||[])!==JSON.stringify(r.pendingSlots||[])||remoteFinished
  if(changed){
   if(drawing||syncingStudent)return
   syncingStudent=true;clearTimeout(draftTimer)
   try{
    await queue
    const latest=await api()
    if(drawing||submitting||resizingBook||uploading)return
    const keepProfile=modal.open&&['profile','profile-image','student-award'].includes(modal.dataset.kind)
    if(modal.open&&!keepProfile)modal.close()
    s=latest
    failedEdits.clear();reconcileStudentDrafts()
    render()
    if(keepProfile&&modal.dataset.kind==='profile')showProfile()
   }finally{syncingStudent=false;scheduleDraftFlush()}
  }
 }
 }catch(e){if($('sync')){$('sync').classList.remove('sr-only');$('sync').textContent='同步中断，正在重试'}else toast(e.message)}
 },5000)
}
document.addEventListener('keydown',e=>{
 if(e.key!=='Escape'||modal.open)return
 const open=main.querySelector('details.book-metadata[open]')
 if(open){open.open=false;open.querySelector('summary')?.focus();e.preventDefault()}
})
init()






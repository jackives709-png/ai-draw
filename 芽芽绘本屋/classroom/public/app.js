const $=id=>document.getElementById(id),main=$('main'),tools=$('tools'),modal=$('modal')
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const practicePage=-2
const backCover=11
const label=i=>i===practicePage?'场景练习':i===-1?'角色三视图':i===0?'封面':i===backCover?'封底':'第 '+(i>backCover?i-1:i)+' 页'
const bodyPages=book=>book.pageOrder.slice(1,-1)
const isBodyPage=(book,id)=>bodyPages(book).includes(id)
function neighboringPage(book,id,offset){
 const index=book.pageOrder.indexOf(id)
 return book.pageOrder[index+offset]??id
}
const btn=(text,act,cls='')=>'<button class="'+cls+'" data-act="'+act+'">'+text+'</button>'
const portal=main.dataset.portal,prefix='/'+portal,storage=portal+'Session',key=sessionStorage[storage]
const classStorage='teacherClassId'
const lessons=[
 {title:'我的星球诞生了',task:'给星球起个名字，说说它长什么样，哪里最特别。',placeholder:'我的星球叫……最特别的是……'},
 {title:'神奇的语言魔法',task:'描述星球上的一个地方，试画一张，再写下这个地方和星球的一条规则。',placeholder:'我站在……我看见……每当……就会……',action:'去场景练习',page:practicePage},
 {title:'星球上的第一位居民',task:'做出主角三视图，选一张绑定，再介绍主角和它的愿望。',placeholder:'它叫……它最特别的地方是……它最想……',action:'去画主角',page:-1},
 {title:'如果有一天……',task:'讲一个完整的故事。说说主角的愿望、遇到的麻烦、它的办法和最后的变化。',placeholder:'故事开始时……如果有一天……它想了一个办法……最后……'},
 {title:'让故事变成绘本',task:'先决定你想做几页正文，再给每页写几个词或一句故事。想一想，翻到下一页会发生什么。',placeholder:'我最想画第……页（选填）',action:'去写分镜',page:1},
 {title:'我是小小导演',task:'打开一张正文页，写画面描述并选图。提交时，说说你为什么选这张。',placeholder:'我选这张，因为……',action:'去选一页画',page:1},
 {title:'我的第一本星球绘本',task:'从封面翻到封底，核对书名、笔名和故事顺序，记下想读给大家听的两页。',placeholder:'书名……笔名……我想读第……页和第……页。我还想改……',action:'翻开我的书'},
 {title:'小小星球博览会',task:'介绍你的书，读两页。读完后，给一位小伙伴留一句话。',placeholder:'我读了第……页和第……页。我记住了你书里的……',action:'翻开我的书'}
]
let s,toastTimer,drawing=false,submitting=false,switchingLesson=false,switchingClass=false,selectedLesson,queue=Promise.resolve(),version=0,savedVersion=0
let castDraft,changingCharacters=false,resizingBook=false
const cache=new Map(),failedEdits=new Set()
function toast(t){$('toast').textContent=t;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').textContent='',4000)}
async function api(action='state',v={}){
 const data=portal==='teacher'?{classId:s?.classId??Number(sessionStorage[classStorage]||1),...v}:v
 const r=await fetch(prefix+'/'+action,{method:'POST',headers:{Authorization:'Bearer '+key},body:JSON.stringify(data)}).catch(()=>{throw Error('连接不到课堂服务。请双击「启动绘本课堂.cmd」，再回到本页重试。')})
 const x=await r.json();if(r.status===401&&key){sessionStorage.removeItem(storage);location.reload()}if(!r.ok)throw Error(x.error);return x
}
function img(src,id=s.id,cls=''){
 if(!src)return ''
 if(src.startsWith('/art/')){
 if(!cache.has(src)){
 cache.set(src,'')
 fetch(prefix+src,{headers:{Authorization:'Bearer '+key,'X-Student':id}}).then(r=>{if(!r.ok)throw Error();return r.blob()}).then(b=>{
 const url=URL.createObjectURL(b);cache.set(src,url);document.querySelectorAll('[data-src="'+src+'"]').forEach(el=>el.src=url)
 }).catch(()=>{cache.delete(src);toast('图片加载失败，请刷新')})}
 return '<img class="'+cls+'" data-src="'+src+'" '+(cache.get(src)?'src="'+cache.get(src)+'"':'')+' alt="绘本插画">'}
 return '<img class="'+cls+'" src="'+src+'" alt="绘本插画">'
}
function edit(field,value,page=s.page,lesson){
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
 queue=queue.then(()=>api('edit',{page,field,value,lesson,characterId})).then(()=>{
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
function studentTask(){
 const n=selectedLesson,lesson=lessons[n-1],submitted=s.lessonSubmissions[n]
 const action=(n===5||n===6)&&!s.innerPages?btn('设置内页','book-length','plain'):
  lesson.action?btn(lesson.action,n>=7?'read':'lesson-work','plain'):''
 const progress=n===5?'<small id="outline-progress">'+outlineProgress(s)+'</small>':
  n===6?'<small>'+(isBodyPage(s,s.page)?'当前提交页 · '+label(s.page):'请在书页列表里选一张正文页')+'</small>':''
 return '<section class="card task-panel"><div class="between wrap"><div><small id="active-lesson">老师正在上第 '+s.activeLesson+' 课</small><h2>我的课堂任务</h2></div>'+lessonButtons(n,'open-lesson')+'</div>'+
 '<div class="task-body"><div><div class="between wrap"><h3>'+lesson.title+'</h3><small id="task-status">'+lessonStatus(s,n)+'</small></div><p>'+lesson.task+'</p>'+progress+
 '<div class="task-actions">'+action+btn(submitting?'正在提交…':submitted?'重新提交':'交给老师','submit-lesson','green')+'</div></div>'+
 entry('lesson-note',n===5?'我的分镜想法（选填）':'我要交的内容',lesson.placeholder,s.lessonDrafts[n]||'',600)+'</div></section>'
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
 await queue
 await api('edit',{page,field:'cast',value:{mode,ids}})
 s.pages[page].cast={mode,ids}
 draft.changed=false
}
function render(){
 if(s.teacher)return dashboard()
 const oldPages=main.querySelector('.pages')
 const scrollTop=oldPages?.scrollTop??0,scrollLeft=oldPages?.scrollLeft??0
 const p=s.page,hero=p===-1,practice=p===practicePage,bookPage=p>=0
 const character=s.characters.find(c=>c.id===s.characterId)
 const page=practice?s.practice:s.pages[p],pic=hero?character.ref:page.pic,description=hero?character.description:page.prompt
 const choices=s.history.map((a,i)=>({a,i})).filter(({a})=>a.page===p&&(!s.live||a.live)&&(!hero||(a.characterId??1)===character.id))
 const story=bookPage?page.text:''
 tools.innerHTML=btn('✎ '+esc(s.name),'name','plain')+'<span class="pill">'+(s.live?'🎨 剩余 '+(s.quota-s.used)+' / '+s.quota+' 张':'示范模式 · 不扣张数')+'</span>'+btn(s.help?'已举手 · 放下':'✋ 请老师帮忙','help',s.help?'orange':'')
 tools.innerHTML+=btn('退出','logout')
 main.innerHTML='<div class="top between"><div class="row"><input class="title" id="title" maxlength="36" aria-label="书名" value="'+esc(s.title)+'"><small id="saved" role="status">'+saveLabel()+'</small></div>'+btn('▤　翻开我的书','read','green')+'</div>'+studentTask()+
 '<div class="layout"><aside class="card side"><div class="between"><h3>我的书页</h3><small>'+count(s)+' / '+s.pageOrder.length+'</small></div>'+bar(s)+
 btn('设置内页 · '+s.innerPages+' 页','book-length','plain full book-length-button')+'<div class="pages">'+s.pageOrder.map(i=>{
  const a=s.pages[i]
  return btn((a.pic?img(a.pic,s.id,'thumb'):'<span class="thumb">'+(i===0?'★':i===backCover?'♡':i>backCover?i-1:i)+'</span>')+label(i)+(a.pic?'<i>✓</i>':''),'page:'+i,i===p?'active':'')
 }).join('')+'</div></aside>'+
 '<section id="workspace" class="card canvas"><div class="between"><h2>'+(hero?esc(characterName(character))+' · 三视图':label(p))+'</h2>'+btn(bookPage?'⛶　放大看':'返回书页',bookPage?'read':'page:'+s.lastBookPage,'plain')+'</div><div class="art">'+(pic?img(pic):'<p>✦<br>这里等着你的画<br><small>写下想法，画好后选一张放在这里</small></p>')+'</div>'+
 (bookPage?'<div class="center">'+btn('‹','page:'+neighboringPage(s,p,-1),'round')+'<span id="caption">'+esc(story||label(p))+'</span>'+btn('›','page:'+neighboringPage(s,p,1),'round')+'</div>':'')+'</section>'+
 '<section class="card">'+characterButton(p)+
 (hero?'<label class="character-name">角色名字<input id="character-name" maxlength="24" value="'+esc(character.name)+'"></label>':'')+
 (bookPage?entry('story','故事文字','写给读者看的故事，可以留白。',story,300,s.live?'生成后会用统一的楷体把原文排进图片。':'示范图是现成的，故事文字显示在图下。'):'')+
 entry('prompt',hero?'角色生图描述':'生图描述',hero?'模样、衣服和特别的地方…':'画面里要有什么？想要怎样的动作、颜色和光线？',description,hero?160:300)+
 '<div class="between draw-options"><small>'+(hero?'正面、侧面和背面':practice?'练习图单独保存':pageCast(p).ids.length?'按本页选好的角色生图':'可以先自由画一画')+'</small><select id="amount" aria-label="图片数量">'+[1,2,4].map(n=>'<option value="'+n+'"'+(s.live&&n>s.quota-s.used?' disabled':'')+'>'+n+' 张</option>').join('')+'</select></div>'+
 (s.live?'<small class="draw-note" id="draw-note">点击后将'+(bookPage?'故事文字、生图描述和本页已选参考图':'生图描述')+'送往云端生成，每成功 1 张扣 1 张课堂额度。</small>':'')+
 btn(drawing||s.pending?'正在画画…':'✦　开始画画','draw','orange full')+
 '<div class="between space"><h3>挑一张喜欢的</h3><small>点击选用</small></div><div class="choices">'+choices.map(({a,i})=>btn(img(a.pic),'pick:'+i,a.pic===pic?'chosen':'')).join('')+'</div>'+
 (!choices.length?'<small>画好的图片会出现在这里</small>':'')+(pic?btn('移除这张图','clear','plain space'):'')+'</section></div><div class="note">'+(s.live?'请用笔名，不要填写住址、电话等个人信息。':'示范模式使用课件插画练习选图，不会按文字生成新图。')+'</div>'
 const drawButton=document.querySelector('[data-act=draw]')
 drawButton.disabled=Boolean(drawing||s.pending||(s.live&&s.used>=s.quota))
 if(s.live)drawButton.setAttribute('aria-describedby','draw-note')
 document.querySelector('[data-act=submit-lesson]').disabled=submitting
 const refreshTask=()=>{
  $('task-status').textContent=lessonStatus(s,selectedLesson)
  if($('outline-progress'))$('outline-progress').textContent=outlineProgress(s)
 }
 if(bookPage)bindEntry('story',t=>{edit('text',t,p);$('caption').textContent=t||label(p);refreshTask()})
 if(hero)$('character-name').oninput=e=>{edit('characterName',e.target.value,p);$('workspace').querySelector('h2').textContent=characterName(character)+' · 三视图'}
 bindEntry('prompt',t=>{edit(hero?'hero':'prompt',t,p);refreshTask()})
 bindEntry('lesson-note',t=>{edit('lessonDraft',t,p,selectedLesson);refreshTask()})
 $('title').oninput=e=>edit('title',e.target.value)
 const pages=main.querySelector('.pages')
 pages.scrollTop=scrollTop
 pages.scrollLeft=scrollLeft
}
function applyBookLayout(latest){
 const previousPages=new Set(s.pageOrder)
 s.pages=latest.pages.map((page,id)=>previousPages.has(id)?s.pages[id]??page:page)
 s.innerPages=latest.innerPages
 s.pageOrder=latest.pageOrder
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
   await queue
   if(failedEdits.size)throw Error('有修改未保存，请先重试保存')
   const result=await api('resize-book',{innerPages:count})
   applyBookLayout(result)
   if(modal.open)modal.close()
   render()
   main.querySelector('.book-length-button').focus({preventScroll:true})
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
function dashboard(){
 const lesson=s.activeLesson
 const current=s.classes.find(room=>room.id===s.classId)
 const submitted=s.students.filter(x=>x.lessonSubmissions[lesson]).length
 const inProgress=s.students.filter(x=>lessonStatus(x,lesson)==='进行中').length
 const focused=document.activeElement?.dataset.act
 sessionStorage[classStorage]=String(s.classId)
 tools.innerHTML='<span class="plain">教师 · '+esc(s.login)+'</span>'+btn('退出','logout')
 main.innerHTML='<div class="between top wrap"><h1>我的绘本小班</h1><span id="sync">每 5 秒同步 · '+s.students.filter(x=>x.online).length+' / '+s.students.length+' 在线</span></div>'+
 '<section class="card task-panel class-panel"><div><label for="class-picker">当前班级</label>'+
 '<select id="class-picker">'+s.classes.map(room=>'<option value="'+room.id+'"'+(room.id===s.classId?' selected':'')+'>'+esc(room.name)+'（'+room.size+' / '+s.classCapacity+' 人）</option>').join('')+'</select></div>'+
 '<div class="task-actions">'+btn('＋ 新建班级','new-class','plain')+btn('＋ 新建学生账号','new','green')+'</div>'+
 (current.size>=s.classCapacity?'<small>本班已满，请切换或新建班级。</small>':'')+'</section>'+
 '<section class="card task-panel"><div class="between wrap"><h2>当堂任务</h2>'+lessonButtons(lesson,'set-lesson')+'</div>'+
 '<div class="lesson-summary"><h3>第 '+lesson+' 课 · '+lessons[lesson-1].title+'</h3><p>'+lessons[lesson-1].task+'</p>'+
 '<div class="lesson-counts"><strong>已提交 '+submitted+' 人</strong><span>进行中 '+inProgress+' 人</span><span>未开始 '+(s.students.length-submitted-inProgress)+' 人</span></div></div></section>'+
 (!s.students.length?'<p class="banner">这个班级还没有学生。点击「新建学生账号」添加。</p>':'')+
 '<div class="dash">'+s.students.map(x=>studentCard(x,lesson)).join('')+'</div>'
 $('class-picker').onchange=switchClass
 document.querySelector('[data-act=new]').disabled=current.size>=s.classCapacity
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
 const status=lessonStatus(x,lesson)
 const outline=lesson===5?' · '+outlineCount(x)+' / '+x.innerPages+' 页正文':''
 return '<section class="card '+(x.help?'alert':'')+'"><div class="between wrap"><h3>'+esc(x.login)+' · '+esc(x.name)+'</h3><small>'+(x.online?'🟢 在线':'离线')+'</small></div>'+
 '<div class="student-progress"><strong>'+status+outline+'</strong>'+(x.help?'<small>✋ 求助中</small>':'')+(x.pending?'<small>正在画画</small>':'')+'</div>'+
 '<div class="row">'+img(x.history[0]?.pic||x.ref||'/rabbitcard.png',x.id)+'<div style="overflow-wrap:anywhere">'+esc(x.title)+'<br><small>'+label(x.page)+' · 余 '+(x.quota-x.used)+' 张</small></div></div>'+
 '<div class="between wrap">'+btn('查看当堂任务','student-lesson:'+x.id,'plain')+btn('查看绘本','book:'+x.id)+'</div>'+
 '<div class="book-progress"><small>绘本已选图 '+count(x)+' / '+x.pageOrder.length+'</small>'+bar(x)+'</div>'+
 '<div class="between wrap">'+btn('额度 '+x.quota+' 张','quota:'+x.id,'plain')+btn('重置密码','reset:'+x.id)+'</div></section>'
}
function showStudentLesson(student){
 const n=s.activeLesson,work=student.lessonSubmissions[n]
 const note=work?work.note:student.lessonDrafts[n]
 const outline=work?.outline??(n===5?bodyPages(student).map(id=>student.pages[id].text):null)
 const detail=(title,text)=>text?'<div class="work-detail"><h3>'+title+'</h3><p>'+esc(text)+'</p></div>':''
 modal.innerHTML='<div class="between"><h2>'+esc(student.name)+' · 第 '+n+' 课</h2>'+btn('×','close','round')+'</div>'+
 '<p>'+lessonStatus(student,n)+(work?' · '+new Date(work.submittedAt).toLocaleString('zh-CN'):'')+'</p>'+
 detail(work?'提交内容':'任务草稿',note)+
 (outline?'<ol class="work-outline">'+outline.map(t=>'<li>'+esc(t||'未填写')+'</li>').join('')+'</ol>':'')+
 (work?.page?detail('所选书页',label(work.page)):'')+detail('故事文字',work?.text)+
 detail('生图描述',work?.prompt)+
 (work?.pic?'<div class="art">'+img(work.pic,student.id)+'</div>':'')
 modal.showModal()
}
let reader
function book(x,i){
 reader=x
 if(!x.pageOrder.includes(i))i=x.pageOrder[0]
 const p=x.pages[i]
 modal.innerHTML='<div class="between"><h2>'+esc(x.title)+'</h2>'+btn('×','close','round')+'</div><div class="art">'+(p.pic?img(p.pic,x.id):'这页还没有画')+'</div><p>'+esc(p.text)+'</p><div class="between">'+btn('‹ 上一页','turn:'+neighboringPage(x,i,-1))+'<b>'+label(i)+'</b>'+btn('下一页 ›','turn:'+neighboringPage(x,i,1))+'</div>'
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
 if(data.key){sessionStorage[storage]=data.key;location.reload();return}
 s=data;dashboard()
 const account=action==='create'?v.login.trim().toLowerCase():s.students.find(x=>x.id===id).login
 const message='芽芽绘本屋\n账号：'+account+'\n密码：'+v.password
 modal.innerHTML='<h2>登录信息已准备好</h2><p>请单独发给家长，关闭后不再显示密码。</p><textarea readonly id="message"></textarea><div class="between">'+btn('复制账号和密码','clipboard','green')+btn('完成','close')+'</div>'
 $('message').value=message
 }catch(e){error.textContent=e.message;submit.disabled=false}
 }
}
modal.onclose=()=>{castDraft=null;modal.replaceChildren()}
function account(id){
 const reset=!!id
 const current=s.classes.find(room=>room.id===s.classId)
 if(!reset&&current.size>=s.classCapacity)return
 modal.innerHTML='<div class="between"><h2>'+(reset?'重置密码 · '+esc(s.students.find(x=>x.id===id).login):'新建学生账号')+'</h2>'+btn('×','close','round')+'</div><form id="auth">'+(reset?'<p>原密码及登录会话将失效，作品和剩余额度保留。</p>':'<p>加入 '+esc(current.name)+' · 剩余 '+(s.classCapacity-current.size)+' 个名额</p><label>学生笔名<input name="name" maxlength="15" placeholder="可选，建议使用昵称"></label>')+fields(true,reset)+'<button class="green full" type="submit">'+(reset?'保存新密码':'创建账号')+'</button></form>'
 modal.showModal();wire(reset?'reset':'create',id)
}
function classForm(){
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
 main.innerHTML='<div class="welcome card"><img src="/cover2.png" alt="小动物和它们的彩虹画"><form id="auth"><h1>'+(setup?'创建教师账号':portal==='teacher'?'教师登录':'小作者登录')+'</h1><p>'+(setup?'首次使用，请先设置自己的教师账号和密码。':portal==='teacher'?'管理学生、作品和生图额度。':'用老师给你的账号和密码，开始创作吧！')+'</p>'+fields(setup)+'<button type="submit" class="green full">'+(setup?'创建并进入教师端':portal==='teacher'?'进入教师工作台　→':'进入我的绘本屋　→')+'</button></form></div>'
 wire(setup?'setup':'login')
}
function voice(id){
 const SR=window.SpeechRecognition||window.webkitSpeechRecognition
 if(!SR)return toast('请用键盘上的语音输入，或请家长帮忙打字')
 const rec=new SR(),el=$(id)
 rec.lang='zh-CN';rec.onresult=e=>{if(!el.isConnected)return;el.value=(el.value+e.results[0][0].transcript).slice(0,el.maxLength);el.oninput()}
 rec.onerror=()=>toast('没听清，请检查麦克风权限，也可以打字')
 rec.start();toast('正在听，请说出你的想法…')
}
document.onclick=async e=>{
 const b=e.target.closest('[data-act]');if(!b)return
 const [a,v]=b.dataset.act.split(':'),n=Number(v)
 try{
 if(changingCharacters)return
 if(a==='logout'){await queue;await api('logout');sessionStorage.removeItem(storage);location.reload();return}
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
 if(a==='reset')return account(n)
 if(a==='clipboard'){try{await navigator.clipboard.writeText($('message').value);b.textContent='已复制'}catch{$('message').select();b.textContent='请手动复制'}return}
 if(a==='close')return modal.close()
 if(a==='book-length')return bookLengthForm()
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
    await queue
    const result=await api('create-character')
    Object.assign(s,{characters:result.characters,characterId:result.characterId,page:result.page})
   }
   if(a==='edit-character')edit('activeCharacter',n,-1)
   if(modal.open)modal.close()
   render()
   if(a==='apply-cast')toast('本页的出场角色已保存')
   else $('character-name').scrollIntoView({block:'nearest'})
  }finally{changingCharacters=false;b.disabled=false}
  return
 }
 if(a==='read')return book(s,s.page)
 if(a==='turn')return book(reader,n)
 if(a==='book'){const student=s.students.find(x=>x.id===n);return book(student,student.page)}
 if(a==='student-lesson')return showStudentLesson(s.students.find(x=>x.id===n))
 if(a==='set-lesson'){
  if(switchingLesson||n===s.activeLesson)return
  switchingLesson=true
  try{s=await api('lesson',{lesson:n});dashboard()}
  finally{switchingLesson=false}
  return
 }
 if(a==='open-lesson'){selectedLesson=n;render();document.querySelector('[data-act="open-lesson:'+n+'"]').focus({preventScroll:true});return}
 if(a==='lesson-work'){
  const lesson=lessons[selectedLesson-1]
  let page=lesson.page
  if(selectedLesson===5){
   page=bodyPages(s).find(id=>!s.pages[id].text.trim())??page
  }
  if(selectedLesson===6&&isBodyPage(s,s.page))page=s.page
  edit('page',page,page);render();$('workspace').scrollIntoView({block:'start'});return
 }
 if(a==='submit-lesson'){
  if(submitting)return
  submitting=true
  const lesson=selectedLesson,page=s.page
  b.disabled=true;b.textContent='正在提交…'
  try{
   await queue
   if(failedEdits.size)throw Error('还有修改未保存，请重试后再提交')
   const result=await api('submit-lesson',{lesson,page,characterId:s.characterId})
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
 if(drawing)return
 const page=s.page,characterId=s.characterId,num=Number($('amount').value)
 drawing=true;b.disabled=true;b.textContent='正在画画…'
 try{await queue;if(failedEdits.size)throw Error('还有修改未保存，请重试后再画');const r=await api('draw',{page,n:num,approved:s.live,characterId});s.history=r.history;s.used=r.used;s.pending=0;toast(label(page)+'画好了 '+r.count+' 张，挑一张吧！')}
 finally{drawing=false;render()}return}
 render()
 }catch(err){toast(err.message)}
}

async function init(){
 if(!key)return login()
 try{s=await api();selectedLesson=s.activeLesson;sessionStorage[storage]=key;render()}catch(e){return login(esc(e.message))}
 setInterval(async()=>{
 try{
 if(s.teacher){
  if(modal.open||switchingLesson||switchingClass)return
  const before=s,latest=await api()
  if(s===before&&!switchingLesson&&!switchingClass&&!modal.open&&JSON.stringify(latest)!==JSON.stringify(s)){s=latest;dashboard()}
 }else if(!drawing&&!submitting&&!resizingBook){
  const r=await api('ping')
  if(drawing||submitting||resizingBook)return
  if(s.activeLesson!==r.activeLesson){
   s.activeLesson=r.activeLesson
   $('active-lesson').textContent='老师正在上第 '+r.activeLesson+' 课'
  }
  if(s.pending!==r.pending||s.quota!==r.quota||s.used!==r.used||s.innerPages!==r.innerPages){
   await queue
   const latest=await api()
   if(drawing||submitting||resizingBook)return
   if(s.innerPages!==latest.innerPages)applyBookLayout(latest)
   Object.assign(s,{history:latest.history,used:latest.used,quota:latest.quota,pending:latest.pending})
   render()
  }
 }
 }catch(e){if($('sync'))$('sync').textContent='同步中断，正在重试';else toast(e.message)}
 },5000)
}
init()






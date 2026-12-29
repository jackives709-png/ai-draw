
'use strict'
const mode=document.body.dataset.mode
const portal=mode==='expo'?'reader':mode==='curriculum'?'teacher':'student'
const ws=document.querySelector('#workspace'),notice=document.querySelector('#notice')
const intro=document.querySelector('#intro')
intro.textContent=({studio:'自由尝试提示词和参考图，生成候选图并整理自己的绘本草稿。课堂作业不受影响。',expo:'看看同班小作者的绘本，听听每一页的录音。',curriculum:'课程与教学素材分开管理，课件仍留在教师自己的素材库。'})[mode]
let session=sessionStorage.getItem(portal+'Session')||'',state,selected='',currentBook='',expoOwner,expoBook,expoIndex=0,objects=[],actionBusy=false
function el(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n}
function add(parent,...children){parent.append(...children);return parent}
function button(label,fn,cls){const b=el('button',label,cls);b.type='button';b.addEventListener('click',()=>perform(fn));return b}
function input(placeholder,value='',type='text'){const n=el('input');n.type=type;n.placeholder=placeholder;n.value=value;return n}
function panel(title){return add(el('section',undefined,'panel'),el('h2',title))}
function message(t='',error=false){notice.textContent=t;notice.className=error?'error':''}
function clear(){for(const url of objects)URL.revokeObjectURL(url);objects=[];ws.replaceChildren()}
async function perform(fn){if(actionBusy)return;actionBusy=true;try{await fn()}catch(e){message(e.message||'操作失败，请重试',true)}finally{actionBusy=false}}
async function request(path,body,asBlob=false){
 const opts={method:body===undefined?'GET':'POST',headers:session?{Authorization:'Bearer '+session}:{}}
 if(body!==undefined){opts.headers['Content-Type']='application/json';opts.body=JSON.stringify(body)}
 const r=await fetch('/'+portal+'/'+path,opts)
 if(asBlob&&r.ok)return r.blob()
 const j=await r.json()
 if(!r.ok||j.error){if(r.status===401){session='';sessionStorage.removeItem(portal+'Session')}throw Error(j.error||'请求失败')}
 return j
}
async function media(path,node){try{const blob=await request(path,undefined,true);if(!node.isConnected)return;const url=URL.createObjectURL(blob);objects.push(url);node.src=url}catch(e){node.replaceWith(el('p','暂时无法加载素材','muted'))}}
function art(path){const img=el('img');img.alt='绘本插画';if(path.startsWith('/art/')||path.startsWith('/material/'))media(path.slice(1),img);else if(/^\/[a-zA-Z0-9-]+\.(png|jpg)$/.test(path))img.src=path;return img}
async function authenticate(){
 const info=await request('info',{})
 if(session){try{await load();return}catch(e){if(session)throw e}}
 if(info.localPreview){const p=await request('local-preview',{});session=p.key;sessionStorage.setItem(portal+'Session',session);await load();return}
 try{await load();return}catch(e){/* no persistent account; offer login */}
 clear();const p=panel('登录后继续')
 const login=input('账号'),password=input('密码','','password')
 login.autocomplete='username';password.autocomplete='current-password'
 add(p,el('p','使用同一个课堂账号，不需要额外注册。','muted'),login,password,button('登录',async()=>{const j=await request('login',{login:login.value,password:password.value});session='';sessionStorage.removeItem(portal+'Session');password.value='';await load()},'primary'))
 ws.append(p)
}
async function load(){if(mode==='studio'){state=await request('studio-state',{});renderStudio()}else if(mode==='expo'){state=await request('expo');renderExpo()}else{state=await request('curriculum',{});renderCurriculum()}}
async function mutate(path,body){state=await request(path,{...body,expectedRevision:state.revision});renderStudio()}
function renderStudio(){
 clear();const cols=el('div',undefined,'columns'),left=panel('自由创作'),right=panel('候选图片 · 最近生成')
 const prompt=el('textarea');prompt.value=state.prompt;prompt.placeholder='描述你希望画出的画面…'
 const refs=[...state.refs];const count=el('select');for(const n of [1,2,4]){const o=el('option',n+' 张');o.value=n;count.append(o)}
 const status=el('div',state.live?'剩余 '+Math.max(0,state.quota-state.used)+' 张 · 真实生成':'演示模式 · 不消耗额度','pill')
 add(left,status,el('p',state.generationOpen?'老师已开放生图。':'老师当前未开放生图；可以整理草稿和参考图。','muted'),prompt)
 const refGrid=el('div',undefined,'grid');for(const p of refs){const c=el('div',undefined,'card');add(c,art(p),button('移除',async()=>{const next=refs.filter(x=>x!==p);await mutate('studio-save',{prompt:prompt.value,refs:next})}));refGrid.append(c)}
 const picker=input('','','file');picker.accept='image/png,image/jpeg,image/webp'
 add(left,el('h3','参考图片'),refGrid,picker,button('上传并保存参考图',async()=>{
  const file=picker.files[0];if(!file)throw Error('请先选择一张图片');if(refs.length>=6)throw Error('最多 6 张参考图');if(file.size>2000000)throw Error('参考图须小于 2 MB')
  const data=await new Promise((ok,no)=>{const fr=new FileReader();fr.onload=()=>ok(String(fr.result).split(',')[1]);fr.onerror=no;fr.readAsDataURL(file)})
  const item=await request('studio-reference',{label:file.name.slice(0,24),data})
  await mutate('studio-save',{prompt:prompt.value,refs:[...refs,item.path]});message('参考图已保存')
 }))
 const gen=button('生成图片',async()=>{const n=Number(count.value);if(state.live&&!window.confirm('本次最多消耗 '+n+' 张额度，确认生成？'))return;message('正在生成，请稍等…');await mutate('studio-generate',{prompt:prompt.value,refs,n,approved:true});message('生成完成')},'primary')
 gen.disabled=!state.generationOpen||!!state.pending
 add(left,add(el('div',undefined,'bar'),count,gen,button('保存草稿',()=>mutate('studio-save',{prompt:prompt.value,refs})),button('刷新状态',()=>load())))
 const grid=el('div',undefined,'grid')
 for(const c of state.history){const card=el('div',undefined,'card');const select=button(selected===c.id?'已选择':'选择',async()=>{selected=c.id;renderStudio()},selected===c.id?'selected':'');add(card,art(c.pic),el('p',c.prompt.slice(0,80)),el('small',c.live?'实际生成':'课堂示例'),select,button('复用提示词',async()=>{await mutate('studio-save',{prompt:c.prompt,refs:c.refs});message('提示词已复用')}));grid.append(card)}
 add(right,state.history.length?grid:el('p','还没有候选图。','muted'))
 add(cols,left,right)
 const shelf=panel('我的独立绘本草稿'),title=input('绘本名称'),text=el('textarea');text.placeholder='为选中的图片写一句故事文字（可留空）'
 const choice=el('select');for(const book of state.books){const o=el('option',book.title+'（'+book.pages.length+' 页）');o.value=book.id;choice.append(o)}
 if(state.books.some(b=>b.id===currentBook))choice.value=currentBook
 currentBook=choice.value;choice.addEventListener('change',()=>{currentBook=choice.value;renderStudio()})
 add(shelf,add(el('div',undefined,'bar'),title,button('新建绘本草稿',async()=>{await mutate('studio-book-create',{title:title.value});currentBook=state.books.at(-1).id;renderStudio()})))
 if(state.books.length){
  add(shelf,choice,text,button('把选中的候选图加入这本绘本',async()=>{if(!selected)throw Error('请先选择候选图片');await mutate('studio-book-add',{bookId:choice.value,candidateId:selected,text:text.value});message('已加入草稿')},'primary'))
  const book=state.books.find(b=>b.id===currentBook)
  if(book)for(const [i,page] of book.pages.entries()){const c=el('div',undefined,'card book-page'),edit=el('textarea');edit.value=page.text;add(c,art(page.pic),add(el('div'),el('h3','第 '+(i+1)+' 页'),edit,button('保存文字',()=>mutate('studio-book-page',{bookId:book.id,pageId:page.id,text:edit.value}))));shelf.append(c)}
 }else add(shelf,el('p','新建一本自己的绘本草稿，和课堂作业分开保存。','muted'))
 add(ws,cols,shelf)
}
function renderExpo(){
 clear();const roster=panel(state.name+' · 班级星球'),grid=el('div',undefined,'grid')
 for(const p of state.planets){const b=button(p.name+' · '+p.title,async()=>{expoOwner=p.id;expoBook=await request('expo/book/'+p.id);expoIndex=0;renderExpo()},'card planet');grid.append(b)}
 add(roster,grid);ws.append(roster)
 if(!expoBook)return
 const card=panel(expoBook.title+' · '+expoBook.name)
 const page=expoBook.pages[expoIndex];if(!page){ws.append(card);return}
 const picture=el('div',undefined,'art-view')
 if(page.template)picture.append(expoTemplate(page))
 else if(page.pic){const img=el('img');img.alt='绘本插画';picture.append(img);media('expo/art/'+expoOwner+'/'+page.page,img)}
 else picture.append(el('p','这一页还没有插画','muted'))
 const labels={cover:'封面',endpaper:'环衬',title:'扉页',inner:'正文',dedication:'寄语',back:'封底'}
 const previous=button('上一页',async()=>{expoIndex--;renderExpo()}),next=button('下一页',async()=>{expoIndex++;renderExpo()})
 previous.disabled=expoIndex===0;next.disabled=expoIndex===expoBook.pages.length-1
 const nav=add(el('div',undefined,'bar'),previous,el('span',(labels[page.kind]||'')+' · '+(expoIndex+1)+' / '+expoBook.pages.length),next)
 add(card,picture)
 if(!page.template&&!page.integrated)add(card,el('p',page.text||'（暂无文字）','expo-story-text'))
 add(card,nav)
 if(page.recorded){const audio=el('audio');audio.controls=true;card.append(audio);media('expo/audio/'+expoOwner+'/'+page.page,audio)}
 else add(card,el('p','这一页还没有录音。','muted'))
 ws.append(card)
}
function expoTemplate(page){
 const t=page.template,node=el('article',undefined,'expo-sheet expo-'+page.kind)
 if(page.kind==='endpaper'){
  if(/^#[a-f0-9]{6}$/i.test(t.color||''))node.style.backgroundColor=t.color
 }else if(page.kind==='title'){
  add(node,el('h3','关于小作者'),el('p',t.penName||'小作者','expo-author'))
  if(t.age)add(node,el('p','年龄：'+t.age+(String(t.age).includes('岁')?'':'岁')))
  if(t.dream)add(node,el('p','梦想：'+t.dream))
  if(t.inspiration)add(node,el('p',t.inspiration,'expo-template-copy'))
 }else if(page.kind==='dedication'){
  add(node,el('h3','小作者寄语'),el('p',t.message||'','expo-template-copy'))
 }else if(page.kind==='back'){
  add(node,el('p',t.synopsis||'','expo-template-copy'))
 }
 const count=Math.min(page.kind==='title'?2:1,Array.isArray(page.templatePics)?page.templatePics.length:Number(!!page.pic))
 if(count){
  const gallery=el('div',undefined,'expo-template-art')
  for(let n=1;n<=count;n++){
   const img=el('img');img.alt=n===1?'绘本插画':'配角插画';gallery.append(img)
   media('expo/art/'+expoOwner+'/'+page.page+(n===2?'/2':''),img)
  }
  node.append(gallery)
 }
 if(page.kind==='back')node.append(el('small','小小星球 · 小作者绘本','expo-brand'))
 return node
}
function renderCurriculum(){
 clear();const p=panel(state.course);add(p,el('p',state.configured?'已配置外部素材目录。':'尚未配置本机课件目录（CLASS_CURRICULUM_ROOT），索引仍可使用。','muted'))
 for(const s of state.lessons){add(p,add(el('div',undefined,'card'),el('strong','第 '+s.id+' 课 · '+s.title),el('p',s.available?'已找到本机课件文件夹':'素材目录待配置或未找到','muted')))}
 ws.append(p)
}
perform(authenticate)

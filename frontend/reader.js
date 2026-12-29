'use strict'

const el=id=>document.getElementById(id)
const bookStage=el('book'),voice=el('narration'),paper=el('paper')
const narrow=matchMedia('(max-width:720px)')
const reducedMotion=matchMedia('(prefers-reduced-motion:reduce)')
const params=new URLSearchParams(location.search),formalReader=params.get('login')==='1'
const sessionName=formalReader?'readerFormalSession':'readerSession'
const freshFormal=formalReader&&params.get('fresh')==='1';if(freshFormal)sessionStorage.removeItem(sessionName)
const mimeTypes=['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus','audio/wav']
const images=new Map(),recordings=new Map(),drafts=new Map(),saving=new Set()
let localPreview=false,readerMode="reading",exporting=false,printUrls=[],printStyle=null
let token=sessionStorage.getItem(sessionName),book,index=0,muted=false,recording,playRevision=0,playingDraft=false,gesture,draggedAt=0

function notice(message){el('reader-status').textContent=message}
const paperRatios={square:1,a4portrait:210/297,a4landscape:297/210,landscape43:4/3,landscape169:16/9}
const pageRatio=()=>paperRatios[book?.bookFormat]||1
const newEdition=()=>book?.bookSchema===16
const specialKinds={cover:'封面',endpaper:'环衬',title:'扉页',dedication:'寄语',back:'封底'}
function pageName(page){
 const special=specialKinds[page.kind]
 if(newEdition())return '第 '+(page.number??(book.pages.indexOf(page)+1))+' 页'+(special?' · '+special:'')
 return special||'第 '+(page.number??book.pages.indexOf(page))+' 页'
}
function isTemplatePage(page){return page&&page.template&&typeof page.template==='object'&&['endpaper','title','dedication','back'].includes(page.kind)}
function pagePictures(page){return [...new Set((isTemplatePage(page)?[...(Array.isArray(page.templatePics)?page.templatePics:[]),page.pic]:[page.pic]).filter(x=>typeof x==='string'&&x))].slice(0,page.kind==='title'?2:1)}
function templateColor(value){return typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value)?value:'#e5eee2'}
function node(tag,name,text){const n=document.createElement(tag);n.className=name;if(text!==undefined)n.textContent=text;return n}
function templateLayout(page,owner){
 const t=page.template||{},kind=page.kind
 const wrap=node('span','template-renderer template-'+kind)
 if(kind!=='endpaper'){
  const lines=kind==='title'?[t.penName||owner.name,t.age,t.dream,t.inspiration].filter(Boolean):[(kind==='dedication'?t.message:t.synopsis)||page.text]
  const chars=lines.reduce((sum,line)=>sum+String(line||'').length,0)
  const density=kind==='title'&&pagePictures(page).length?Math.min(1,Math.sqrt(96/Math.max(96,chars))):Math.min(1,Math.sqrt(170/Math.max(170,chars)))
  const factor=Math.min(1,Math.sqrt(1/(paperRatios[owner.bookFormat]||1)))*density
  wrap.style.setProperty('--template-fs',(3.6*factor).toFixed(2)+'cqw')
  wrap.style.setProperty('--template-heading-fs',(6*factor).toFixed(2)+'cqw')
 }
 let pictures
 if(kind==='endpaper')wrap.style.setProperty('--template-color',templateColor(t.color))
 else {
  const copy=node('span','template-copy')
  const heading=node('span','template-heading',kind==='title'?'关于小作者':kind==='dedication'?'小作者寄语':'关于这本书')
  copy.append(heading)
  if(kind==='title'){
   const name=t.penName||owner.name||''
   const age=String(t.age??'').trim(),dream=String(t.dream??'').trim()
   if(name)copy.append(node('span','template-field','笔名：'+name))
   if(age)copy.append(node('span','template-field','年龄：'+age+(age.endsWith('岁')?'':'岁')))
   if(dream)copy.append(node('span','template-field','梦想：'+dream))
   if(t.inspiration)copy.append(node('span','template-body',String(t.inspiration)))
  }else copy.append(node('span','template-body',String((kind==='dedication'?t.message:t.synopsis)||page.text||'')))
  wrap.append(copy)
 }
 const urls=pagePictures(page)
 if(urls.length){
  pictures=node('span','template-pictures'+(urls.length>1?' pair':''))
  wrap.append(pictures);wrap.classList.add('with-art')
 }
 if(kind==='back')wrap.append(node('small','template-brand','小小星球'))
 return {wrap,pictures,urls}
}
function attachPageImage(target,path,alt=''){
 const picture=document.createElement('img');picture.alt=alt
 function reveal(src){if(!src)return;picture.src=src;target.append(picture)}
 if(path.startsWith('/art/')){
  const entry=cacheMedia(images,path.slice(1))
  if(entry.url)reveal(entry.url)
  else entry.ready.then(src=>{if(target.isConnected)reveal(src)})
 }else reveal(path)
}

const currentPage=()=>book.pages[index]
const playbackActive=()=>!voice.paused&&!voice.ended

async function request(path,{method='POST',body,media=false}={}){
 const headers={}
 if(token)headers.Authorization='Bearer '+token
 if(body instanceof Blob)headers['Content-Type']=body.type
 const payload=method==='GET'?undefined:body instanceof Blob?body:JSON.stringify(body??{})
 const response=await fetch('/reader/'+path,{method,headers,body:payload})
 if(response.status===401&&(token||book))showLogin('请重新登录')
 if(!response.ok){
  const data=await response.json().catch(()=>({}))
  throw Error(data.error||'连接不到绘本，请稍后重试')
 }
 return media?response.blob():response.json()
}

function stopPlayback(){
 playRevision++
 voice.pause()
 voice.removeAttribute('src')
 voice.load()
 playingDraft=false
}

function releaseMedia(){
 for(const map of [images,recordings,drafts]){
  for(const item of map.values())if(item.url)URL.revokeObjectURL(item.url)
  map.clear()
 }
}

function stopMicrophone(){
 if(!recording)return
 const active=recording
 recording=null
 clearTimeout(active.timer)
 if(active.recorder?.state==='recording')active.recorder.stop()
 active.stream?.getTracks().forEach(track=>track.stop())
}

function showLogin(message=''){
 if(el('publication-dialog')?.open)el('publication-dialog').close()
 cleanupPrint()
 readerMode='reading'
 token=null
 book=null
 sessionStorage.removeItem(sessionName)
 stopMicrophone()
 stopPlayback()
 paper.pause()
 releaseMedia()
 saving.clear()
 el('login').reset()
 el('reading-pane').hidden=true
 el('account').hidden=true
 el('login-pane').hidden=false
 el('login-error').textContent=message
 document.title='小小星球 · 有声绘本'
}

function cacheMedia(cache,path){
 if(cache.has(path))return cache.get(path)
 const entry={}
 cache.set(path,entry)
 entry.ready=request(path,{method:'GET',media:true}).then(blob=>{
  if(cache.get(path)===entry)entry.url=URL.createObjectURL(blob)
  return entry.url
 }).catch(()=>{
  if(cache.get(path)===entry)cache.delete(path)
  return undefined
 })
 return entry
}

function trimCache(cache,paths){
 for(const [path,item] of cache){
  if(paths.has(path))continue
  if(item.url)URL.revokeObjectURL(item.url)
  cache.delete(path)
 }
}

function prefetch(){
 const nearby=book.pages.slice(Math.max(0,index-3),index+4)
 const art=new Set(),audio=new Set()
 for(const page of nearby){
  for(const pic of pagePictures(page))if(pic.startsWith('/art/'))art.add(pic.slice(1))
  if(page.recorded)audio.add('audio/'+page.page)
 }
 trimCache(images,art)
 trimCache(recordings,audio)
 for(const path of art)cacheMedia(images,path)
 for(const path of audio)cacheMedia(recordings,path)
}

function spreadAt(position){
 const p=book.pages[position]
 if(!p||narrow.matches)return [position]
 if(newEdition()){
  if(position===0||position===book.pages.length-1)return [position]
  const first=position%2===0?position-1:position
  return first+1<book.pages.length-1?[first,first+1]:[first]
 }
 if(p.kind!=='inner')return [position]
 const first=position%2===0?position-1:position
 return book.pages[first+1]?.kind==='inner'?[first,first+1]:[first]
}
function turnDestination(direction){
 if(!newEdition()||narrow.matches||readerMode==='recording')return index+direction
 const visible=spreadAt(index)
 return direction>0?visible.at(-1)+1:visible[0]-1
}

function makeLeaf(position){
 const page=book.pages[position],leaf=document.createElement('button')
 leaf.type='button'
 leaf.className='leaf'+(position===index?' selected':'')+(page.integrated?' integrated-leaf':'')
 leaf.dataset.position=position
 leaf.setAttribute('aria-label',pageName(page))
 leaf.setAttribute('aria-current',position===index?'page':'false')
 if(isTemplatePage(page)){
  leaf.classList.add('template-leaf')
  const {wrap,pictures,urls}=templateLayout(page,book)
  for(const path of urls)attachPageImage(pictures,path,pageName(page)+'插画')
  leaf.append(wrap)
  leaf.append(node('span','leaf-number',pageName(page)))
  return leaf
 }
 const words=document.createElement('span')
 words.className='leaf-text'
 words.textContent=page.kind==='cover'?book.title:page.text||(page.kind==='back'?'读完啦':'这一页还在创作中')
 if(page.kind==='cover'){
  if(page.text&&page.text!==book.title){const subtitle=document.createElement('small');subtitle.className='cover-subtitle';subtitle.textContent=page.text;words.append(subtitle)}
  const author=document.createElement('small')
  author.textContent=book.name+' · 小作者'
  words.append(author)
 }
 const layout=['bottom','top','pure','cover'].includes(page.layout)?page.layout:null
 let frame,art
 if(layout){
  frame=document.createElement('span');frame.className='leaf-composition layout-'+layout+(page.text.length>160?' very-long':page.text.length>90?' long-text':'')
  art=document.createElement('span');art.className='leaf-art';frame.append(art)
  if(layout!=='pure')frame.append(words)
  leaf.append(frame)
 }else leaf.append(words)
 if(page.pic){
  const picture=document.createElement('img')
  picture.alt=page.text||pageName(page)+'插画'
  const reveal=src=>{
   if(!src)return
   if(!layout)picture.addEventListener('load',()=>{words.hidden=true},{once:true})
   picture.src=src
   if(layout)art.append(picture);else leaf.prepend(picture)
  }
  if(page.pic.startsWith('/art/')){
   const entry=cacheMedia(images,page.pic.slice(1))
   if(entry.url)reveal(entry.url)
   else entry.ready.then(src=>{if(leaf.isConnected)reveal(src)})
  }else reveal(page.pic)
 }
 const number=document.createElement('span')
 number.className='leaf-number'
 number.textContent=pageName(page)
 leaf.append(number)
 return leaf
}

function drawSpread({oldLeaf,forward,single,oldBounds}={}){
 const visible=spreadAt(index),spread=document.createElement('div')
 spread.className='spread '+(visible.length===1?'single':'double')
 spread.style.setProperty('--spread-ratio',String(pageRatio()*visible.length))
 spread.append(...visible.map(makeLeaf))
 bookStage.replaceChildren(spread)
 if(oldLeaf&&!reducedMotion.matches){
  const fold=document.createElement('div')
  fold.className='sheet-turn '+(forward?'forward':'backward')+(single?' single':'')
  fold.setAttribute('aria-hidden','true')
  if(oldBounds){Object.assign(fold.style,{left:oldBounds.left+'px',top:oldBounds.top+'px',width:oldBounds.width+'px',height:oldBounds.height+'px',right:'auto',translate:'none'})}
  oldLeaf.tabIndex=-1
  fold.append(oldLeaf)
  fold.addEventListener('animationend',()=>fold.remove(),{once:true})
  bookStage.append(fold)
 }
}

function drawControls(){
 if(!book)return
 const page=currentPage(),draft=drafts.has(page.page),inRecording=readerMode==='recording'
 el('reading-pane').dataset.mode=readerMode
 el('reading-mode').setAttribute('aria-pressed',String(!inRecording))
 el('recording-mode').setAttribute('aria-pressed',String(inRecording))
 el('recording-mode').dataset.draft=drafts.size?'true':'false'
 el('reading-mode').disabled=Boolean(recording)||saving.size>0||exporting
 el('recording-mode').disabled=Boolean(recording)||saving.size>0||exporting
 el('export-book').disabled=Boolean(recording)||saving.size>0||exporting
 el('export-book').textContent=exporting?'正在准备绘本…':'导出 PDF'
 el('share-book').disabled=Boolean(recording)||saving.size>0||exporting
 el('download-audio-book').disabled=Boolean(recording)||saving.size>0||exporting
 el('logout').disabled=Boolean(recording)||saving.size>0||exporting

 el('page-name').textContent=pageName(page)
 el('page-position').textContent=newEdition()?'全书 '+book.pages.length+' 页 · 正文 '+book.pages.filter(p=>p.kind==='inner').length+' 页':'正文共 '+book.pages.filter(p=>p.kind==='inner').length+' 页'
 el('page-jump').value=String(index)
 el('page-jump').disabled=Boolean(recording)
 el('previous').disabled=turnDestination(-1)<0||Boolean(recording)
 el('next').disabled=turnDestination(1)>=book.pages.length||Boolean(recording)
 el('open-cover').hidden=index!==0
 el('open-cover').disabled=Boolean(recording)
 el('play').hidden=!inRecording&&!page.recorded
 el('play').disabled=!page.recorded||Boolean(recording)
 el('play').textContent=playbackActive()&&!playingDraft?'暂停朗读':'播放朗读'
 el('record').hidden=!inRecording
 el('record').disabled=Boolean(recording&&!recording.recorder)||saving.has(page.page)||exporting
 el('record').textContent=recording?.recorder?'结束录音':recording?'正在打开麦克风…':draft||page.recorded?'重录':'录音'
 el('record').classList.toggle('recording',Boolean(recording?.recorder))
 el('draft-panel').hidden=!inRecording||!draft||Boolean(recording)
 el('preview').textContent=playbackActive()&&playingDraft?'暂停试听':'试听'
 el('save').disabled=saving.has(page.page)
 el('save').textContent=saving.has(page.page)?'正在保存…':'保存录音'
 el('transcript').hidden=isTemplatePage(page)||!page.pic||!page.text||(!inRecording&&(page.integrated||['bottom','top','cover'].includes(page.layout)))
 el('page-text').textContent=page.text
}

function setReaderMode(mode){
 if(!book||recording||saving.size||exporting||readerMode===mode)return
 readerMode=mode
 if(mode==='reading'&&playingDraft)stopPlayback()
 if(mode==='recording'&&!drafts.has(currentPage().page)&&drafts.size){
  const draftId=drafts.keys().next().value,target=book.pages.findIndex(p=>p.page===draftId)
  if(target>=0)navigate(target)
 }
 drawControls()
}

function setMuted(value){
 muted=value
 el('mute').setAttribute('aria-pressed',String(value))
 el('mute').textContent=value?'开启声音':'静音'
 paper.muted=value
 if(value)stopPlayback()
 drawControls()
}

async function playPage({preview=false,automatic=false}={}){
 if(!book||recording||muted&&automatic)return
 const page=currentPage(),draft=drafts.get(page.page)
 if(preview?!draft:!page.recorded)return
 if(muted)setMuted(false)
 stopPlayback()
 const revision=playRevision
 const cached=preview?draft:cacheMedia(recordings,'audio/'+page.page)
 const src=cached.url??await cached.ready
 if(revision!==playRevision||!book||page!==currentPage())return
 if(!src){notice('这一页的录音暂时打不开，请重试。');return}
 playingDraft=preview
 voice.src=src
 try{await voice.play()}
 catch(error){
  if(revision===playRevision)notice(error.name==='NotAllowedError'?'点「播放朗读」听这一页。':'录音暂时无法播放，请重试。')
 }
}

function navigate(destination){
 if(!book||recording||!Number.isInteger(destination)||destination<0||destination>=book.pages.length||destination===index)return
 const forward=destination>index
 const before=spreadAt(index),after=spreadAt(destination)
 const turning=before[0]!==after[0]
 const leaves=bookStage.querySelectorAll('.spread .leaf')
 const original=turning&&leaves.length?leaves[forward?leaves.length-1:0]:null
 const oldLeaf=original?.cloneNode(true)||null
 const parentBounds=bookStage.getBoundingClientRect(),rect=original?.getBoundingClientRect()
 const oldBounds=rect?{left:rect.left-parentBounds.left,top:rect.top-parentBounds.top,width:rect.width,height:rect.height}:null
 index=destination
 stopPlayback()
 notice('')
 el('transcript').open=false
 prefetch()
 drawSpread({oldLeaf,forward,single:before.length===1,oldBounds})
 drawControls()
 if(turning&&!muted){
  paper.currentTime=0
  paper.play().catch(()=>{})
 }
 void playPage({automatic:true})
}

async function beginRecording(){
 if(readerMode!=='recording'||exporting)return
 if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){
  notice('当前浏览器无法录音，请用支持麦克风的浏览器打开。')
  return
 }
 stopPlayback()
 paper.pause()
 const active={page:currentPage().page,stream:null,recorder:null,chunks:[]}
 recording=active
 drawControls()
 notice('请允许浏览器使用麦克风。')
 try{
  active.stream=await navigator.mediaDevices.getUserMedia({audio:true})
  if(recording!==active){active.stream.getTracks().forEach(t=>t.stop());return}
  const mimeType=mimeTypes.find(type=>MediaRecorder.isTypeSupported(type))
  active.recorder=new MediaRecorder(active.stream,mimeType?{mimeType}:undefined)
  active.recorder.ondataavailable=event=>{if(event.data.size)active.chunks.push(event.data)}
  active.recorder.onstop=()=>{
   clearTimeout(active.timer)
   active.stream.getTracks().forEach(track=>track.stop())
   if(recording!==active)return
   recording=null
   const blob=new Blob(active.chunks,{type:active.recorder.mimeType||active.chunks[0]?.type})
   if(blob.size){
    const previous=drafts.get(active.page)
    if(previous)URL.revokeObjectURL(previous.url)
    drafts.set(active.page,{blob,url:URL.createObjectURL(blob)})
    notice('录好了。试听满意后，记得保存。')
   }else notice('没有录到声音，可以再试一次。')
   drawControls()
  }
  active.recorder.onerror=()=>{
   if(recording!==active)return
   stopMicrophone()
   notice('录音中断了，请重新录制。')
   drawControls()
  }
  active.recorder.start()
  active.timer=setTimeout(()=>{if(active.recorder.state==='recording')active.recorder.stop()},5*60*1000)
  notice('正在录音。读完这一页后，点「结束录音」。')
  drawControls()
 }catch(error){
  if(recording!==active)return
  stopMicrophone()
  notice(error.name==='NotAllowedError'?'录音需要麦克风权限。允许后再点「录音」。':'没有打开麦克风，请检查后再试。')
  drawControls()
 }
}

async function saveRecording(){
 const page=currentPage(),id=page.page,draft=drafts.get(id)
 if(!draft||saving.has(id))return
 saving.add(id)
 drawControls()
 try{
  await request('audio/'+id,{body:draft.blob})
  if(!book)return
  page.recorded=true
  if(page===currentPage()&&playingDraft)stopPlayback()
  const path='audio/'+id
  const previous=recordings.get(path)
  if(previous?.url)URL.revokeObjectURL(previous.url)
  recordings.set(path,{url:draft.url})
  drafts.delete(id)
  notice(pageName(page)+'的录音已保存。')
 }catch(error){if(book)notice(error.message)}
 finally{saving.delete(id);drawControls()}
}

function openBook(data,{preserve=false}={}){
 const current=preserve&&book?currentPage()?.page:null,previous=index
 book={...data,pages:data.pages.map(p=>({...p,text:String(p.text??''),pic:typeof p.pic==='string'?p.pic:''}))}
 bookStage.classList.toggle('fixed-edition',newEdition())
 const found=current===null?-1:book.pages.findIndex(p=>p.page===current)
 index=preserve?(found>=0?found:Math.min(previous,book.pages.length-1)):0
 document.title=book.title+' · 小小星球 · 有声绘本'
 el('book-title').textContent=book.title
 el('student-name').textContent=book.name
 el('login-pane').hidden=true
 el('reading-pane').hidden=false
 el('account').hidden=false
 const options=book.pages.map((page,i)=>new Option(pageName(page),String(i)))
 el('page-jump').replaceChildren(...options)
 prefetch()
 drawSpread()
 drawControls()
 if(!preserve)void playPage({automatic:true})
}

// Refresh only while idle; do not interrupt recording, drafts or playback.
let refreshingBook=false
setInterval(async()=>{
 if(!book||refreshingBook||recording||saving.size||drafts.size||playbackActive()||exporting||document.hidden)return
 refreshingBook=true
 try{const before=book,data=await request('state');if(book===before&&!recording&&!saving.size&&!drafts.size&&!playbackActive()&&!exporting&&JSON.stringify(data)!==JSON.stringify(book))openBook(data,{preserve:true})}catch(error){if(book)notice(error.message)}finally{refreshingBook=false}
},5000)

el('login').addEventListener('submit',async event=>{
 event.preventDefault()
 const form=event.currentTarget,submit=form.querySelector('button[type=submit]')
 submit.disabled=true
 el('login-error').textContent=''
 try{
  const response=await request('login',{body:Object.fromEntries(new FormData(form))})
  token=null
  sessionStorage.removeItem(sessionName)
  openBook(await request('state'))
  form.reset()
 }catch(error){el('login-error').textContent=error.message}
 finally{submit.disabled=false}
})

el('logout').addEventListener('click',async()=>{
 if(recording||saving.size||exporting)return
 if(drafts.size&&!confirm('还有未保存的录音，是否退出并放弃？'))return
 if(localPreview){location.assign('/student/');return}
 try{await request('logout')}
 catch(error){if(book)notice(error.message);return}
 showLogin()
})
el('reading-mode').addEventListener('click',()=>setReaderMode('reading'))
el('recording-mode').addEventListener('click',()=>setReaderMode('recording'))
el('export-book').addEventListener('click',()=>void exportBook())
el('previous').addEventListener('click',()=>navigate(turnDestination(-1)))
el('next').addEventListener('click',()=>navigate(turnDestination(1)))
el('open-cover').addEventListener('click',()=>navigate(1))
el('page-jump').addEventListener('change',event=>navigate(Number(event.target.value)))
el('mute').addEventListener('click',()=>setMuted(!muted))
el('play').addEventListener('click',()=>{if(playbackActive()&&!playingDraft)voice.pause();else void playPage()})
el('preview').addEventListener('click',()=>{if(playbackActive()&&playingDraft)voice.pause();else void playPage({preview:true})})
el('record').addEventListener('click',()=>{
 if(recording?.recorder?.state==='recording')recording.recorder.stop()
 else if(!recording)void beginRecording()
})
el('save').addEventListener('click',()=>void saveRecording())
for(const event of ['play','pause','ended'])voice.addEventListener(event,drawControls)
bookStage.addEventListener('click',event=>{
 if(Date.now()-draggedAt<350)return
 const page=event.target.closest('.spread [data-position]')
 if(page)navigate(Number(page.dataset.position))
})
bookStage.addEventListener('pointerdown',event=>{gesture={id:event.pointerId,x:event.clientX,y:event.clientY}})
bookStage.addEventListener('pointercancel',()=>{gesture=null})
bookStage.addEventListener('pointerup',event=>{
 if(gesture?.id!==event.pointerId)return
 const dx=event.clientX-gesture.x,dy=event.clientY-gesture.y
 gesture=null
 if(Math.abs(dx)>48&&Math.abs(dx)>Math.abs(dy)*1.5){draggedAt=Date.now();navigate(turnDestination(dx<0?1:-1))}
})
document.addEventListener('keydown',event=>{
 if(!book||event.target.closest('input,select,textarea')||event.altKey||event.ctrlKey||event.metaKey)return
 if(event.key==='ArrowLeft'||event.key==='ArrowRight'){
  event.preventDefault()
  navigate(turnDestination(event.key==='ArrowLeft'?-1:1))
 }
})
narrow.addEventListener('change',()=>{if(book){drawSpread();drawControls()}})
window.addEventListener('beforeunload',event=>{if(recording||saving.size||drafts.size){event.preventDefault();event.returnValue=''}})
window.addEventListener('pagehide',()=>{stopMicrophone();stopPlayback();cleanupPrint()})
window.addEventListener('afterprint',cleanupPrint)
// Export only the book, never the classroom/account controls or recording files.
const printFormats={square:[210,210],a4portrait:[210,297],a4landscape:[297,210],landscape43:[240,180],landscape169:[256,144]}
function cleanupPrint(){
 for(const url of printUrls)URL.revokeObjectURL(url)
 printUrls=[]
 printStyle?.remove();printStyle=null
 const target=el('print-book')
 target.replaceChildren();target.hidden=true
 document.body.classList.remove('reader-print-ready')
 exporting=false
 drawControls()
}
async function exportPicture(path){
 if(!path.startsWith('/')||path.startsWith('//'))throw Error('插画地址无效。')
 const url=new URL(path,location.origin)
 if(url.origin!==location.origin)throw Error('插画地址无效。')
 const blob=url.pathname.startsWith('/art/')?
  await request(url.pathname.slice(1),{method:'GET',media:true}):
  await fetch(url.href,{credentials:'same-origin'}).then(r=>{if(!r.ok)throw Error('插画暂时无法加载，请重试。');return r.blob()})
 if(!blob.type.startsWith('image/')||!blob.size)throw Error('插画暂时无法加载，请重试。')
 const objectUrl=URL.createObjectURL(blob)
 printUrls.push(objectUrl)
 return objectUrl
}
async function makePrintPage(page,snapshot,asset,position){
 const sheet=document.createElement('article')
 sheet.className='print-sheet'
 sheet.dataset.pageId=String(page.page)
 sheet.dataset.kind=page.kind
 if(isTemplatePage(page)){
  sheet.classList.add('print-template')
  const {wrap,pictures,urls}=templateLayout(page,snapshot)
  for(const path of urls){
   const picture=document.createElement('img')
   picture.alt='';picture.src=await asset.get(path)
   await picture.decode()
   if(!picture.naturalWidth)throw Error('插画暂时无法加载，请重试。')
   pictures.append(picture)
  }
  sheet.append(wrap)
  return sheet
 }
 const layout=['bottom','top','pure','cover'].includes(page.layout)?page.layout:page.pic?'legacy':page.kind==='cover'?'cover':'text-only'
 sheet.classList.add('print-'+layout);if(page.integrated)sheet.classList.add('integrated-print')
 const textElement=document.createElement('div')
 textElement.className='print-words'+(String(page.text||'').length>160?' print-very-long':String(page.text||'').length>90?' print-long':'')
 if(page.kind==='cover'){
  const title=document.createElement('h1');title.textContent=snapshot.title;textElement.append(title)
  if(page.text&&page.text!==snapshot.title){const sub=document.createElement('p');sub.textContent=page.text;textElement.append(sub)}
  const author=document.createElement('p');author.className='print-author';author.textContent=snapshot.name+' · 小作者';textElement.append(author)
 }else{
  const line=document.createElement('p');line.textContent=page.text||(page.kind==='back'?'读完啦':'这一页还在创作中');textElement.append(line)
 }
 if(layout!=='pure'&&layout!=='legacy')sheet.append(textElement)
 if(asset){
  const art=document.createElement('div');art.className='print-art'
  const picture=document.createElement('img');picture.alt='';picture.src=await asset
  await picture.decode()
  if(!picture.naturalWidth)throw Error('插画暂时无法加载，请重试。')
  art.append(picture);sheet.append(art)
 }else if(layout!=='text-only'&&layout!=='pure'){
  const art=document.createElement('div');art.className='print-art';sheet.append(art)
 }
 return sheet
}
async function exportBook(){
 if(!book||exporting||recording||saving.size)return
 cleanupPrint();exporting=true;drawControls()
 const snapshot=structuredClone(book),session=token,format=printFormats[snapshot.bookFormat]||printFormats.square
 notice('正在准备整本绘本，图片加载完成后可打印或保存为 PDF。')
 try{
  const assets=new Map()
  const target=el('print-book')
  for(const page of snapshot.pages){
   for(const pic of pagePictures(page))if(!assets.has(pic))assets.set(pic,exportPicture(pic))
  }
  // Wait for every request, even on partial failure, before releasing object URLs.
  const results=await Promise.allSettled([...assets.values()])
  if(results.some(x=>x.status==='rejected'))throw Error('部分插画暂时无法加载，请重试。')
  if(session!==token||!book||!exporting)throw Error('请重新打开绘本。')
  const pages=[]
  for(const [position,page] of snapshot.pages.entries()){
   try{pages.push(await makePrintPage(page,snapshot,isTemplatePage(page)?assets:assets.get(page.pic),position))}
   catch(error){throw Error(pageName(page)+'的插画无法加载，请重试。')}
  }
  if(session!==token||!book||!exporting)throw Error('请重新打开绘本。')
  printStyle=document.createElement('style')
  printStyle.textContent='@page{size:'+format[0]+'mm '+format[1]+'mm;margin:0} #print-book{--print-w:'+format[0]+'mm;--print-h:'+format[1]+'mm}'
  document.head.append(printStyle)
  target.replaceChildren(...pages);target.hidden=false
  document.body.classList.add('reader-print-ready')
  await document.fonts?.ready
  if(session!==token||!book||!exporting)throw Error('请重新打开绘本。')
  notice('请选择打印或保存为 PDF。')
  window.print()
  // Browsers normally dispatch afterprint when the print dialog closes.
  // Keep prepared images until that event (or a subsequent export/page exit).
 }catch(error){cleanupPrint();if(book)notice(error.message)}
}

/* Explicitly confirmed snapshot sharing and portable HTML; never publish unsaved drafts. */
let publicationMode='',publicationMeta=null,publicationBusy=false
const pubDialog=el('publication-dialog')
function publicationMessage(message){el('publication-message').textContent=message}
function showPublicationMeta(meta){
 publicationMeta=meta
 const local=!meta.publicBase
 el('publication-summary').textContent=meta.title+' · '+meta.pages+' 页（已保存 '+meta.recorded+' 页录音）'+(meta.bytes?' · 约 '+Math.max(1,Math.ceil(meta.bytes/1024/1024))+' MB 原始素材':'')
 const canCreate=meta.ready&&!drafts.size
 el('publication-reason').textContent=drafts.size?'还有未保存录音，请先返回录音模式保存。':meta.ready?(meta.recorded<meta.pages?'部分书页没有录音，仍可手动翻阅。':'全部书页已保存录音。'):meta.reason
 el('publication-consent').disabled=!canCreate
 el('publication-consent').checked=false
 el('publication-confirm').disabled=true
 el('publication-confirm').textContent=publicationMode==='share'?(meta.share?'确认生成新链接':'确认生成链接'):'确认下载 HTML'
 el('publication-copy-wrap').hidden=publicationMode!=='share'||!meta.share
 el('publication-offline-help').hidden=publicationMode!=='download'
 el('publication-online-help').hidden=publicationMode!=='share'
 el('publication-online-help').textContent=local?'当前为本机预览，生成的地址只能在此环境测试。等平台配置正式 HTTPS 网址后才能分享给亲友。':'持链接者无需登录即可阅读和收听。新链接有效期30天，可随时撤销；重新生成会使旧链接失效。'
 el('publication-label').textContent=publicationMode==='share'?'我已获得家长同意，确认将此最终绘本（含作者简介）、笔名与已保存录音分享给持链接的人。':'我已获得家长同意，确认导出含笔名、作者简介、插画和已保存录音的绘本文件。'
 if(publicationMode==='share'&&meta.share){
  const url=new URL(meta.share.path,meta.publicBase||location.origin).href
  el('publication-url').value=url;el('publication-preview-link').href=url
  el('publication-expiry').textContent=(local?'本机测试链接 · ':'有效期至 ')+new Date(meta.share.expiresAt).toLocaleString()
 }else{
  el('publication-url').value='';el('publication-preview-link').removeAttribute('href');el('publication-expiry').textContent=''
 }
}
async function openPublicationDialog(mode){
 if(!book||exporting||recording||saving.size)return
 stopPlayback();exporting=true;publicationMode=mode;publicationMeta=null;publicationBusy=true;drawControls()
 el('publication-heading').textContent=mode==='share'?'分享有声绘本':'下载有声绘本'
 el('publication-summary').textContent='正在检查已保存的绘本和录音…'
 el('publication-reason').textContent='';el('publication-consent').checked=false;el('publication-consent').disabled=true;el('publication-confirm').disabled=true
 el('publication-copy-wrap').hidden=true;el('publication-online-help').hidden=true;el('publication-offline-help').hidden=true
 el('publication-close').disabled=true;publicationMessage('')
 pubDialog.showModal()
 try{const meta=await request('publication-info');if(pubDialog.open&&book)showPublicationMeta(meta)}
 catch(e){if(pubDialog.open)publicationMessage(e.message)}
 finally{publicationBusy=false;el('publication-close').disabled=false}
}
function closePublicationDialog(){
 if(publicationBusy)return
 if(pubDialog.open)pubDialog.close()
 publicationMeta=null;exporting=false;drawControls()
}
function publicationLock(value){
 publicationBusy=value
 el('publication-close').disabled=value
 el('publication-confirm').disabled=value||!publicationMeta?.ready||!el('publication-consent').checked||Boolean(drafts.size)
 el('publication-consent').disabled=value||!publicationMeta?.ready||Boolean(drafts.size)
 el('publication-copy').disabled=value
 el('publication-revoke').disabled=value
}
async function confirmBookPublication(){
 if(publicationBusy||!publicationMeta?.ready||!el('publication-consent').checked||drafts.size||!book)return
 publicationLock(true)
 publicationMessage(publicationMode==='share'?'正在保存固定版本，请稍等…':'正在打包全部插画与录音，请稍等…')
 try{
  const body={confirmed:true,version:publicationMeta.version}
  if(publicationMode==='share'){
   const response=await request('publication-share',{body})
   showPublicationMeta({...publicationMeta,...response})
   publicationMessage(response.publicBase?'分享链接已生成，可以选择复制给亲友。尚未自动发送给任何人。':'本机测试链接已生成。尚未配置外网网址，请勿当作外网分享地址。')
  }else{
   const blob=await request('publication-download',{body,media:true})
   const url=URL.createObjectURL(blob),a=document.createElement('a')
   a.href=url;a.download=(publicationMeta.title||'我的绘本').replace(/[\\/:*?"<>|]/g,'_')+'-有声绘本.html';a.click()
   setTimeout(()=>URL.revokeObjectURL(url),60000)
   el('publication-consent').checked=false
   publicationMessage('下载已开始。将 HTML 文件保存后，用浏览器打开即可离线翻页、收听录音。')
  }
 }catch(e){
  publicationMessage(e.message)
  if(book&&pubDialog.open&&e.message.includes('已更新')){try{showPublicationMeta(await request('publication-info'));publicationMessage('内容已经更新，请再次检查并确认。')}catch(err){publicationMessage(err.message)}}
 }finally{publicationLock(false)}
}
async function revokePublication(){
 if(publicationBusy||!publicationMeta?.share||!book)return
 if(!confirm('撤销后，已分享的旧链接将无法再次打开。已经下载的文件不能被撤回。确认撤销？'))return
 publicationLock(true)
 try{await request('publication-revoke',{body:{path:publicationMeta.share.path}});showPublicationMeta({...publicationMeta,share:null});publicationMessage('分享链接已撤销。')}
 catch(e){publicationMessage(e.message)}
 finally{publicationLock(false)}
}
el('publication-consent').addEventListener('change',()=>{el('publication-confirm').disabled=publicationBusy||!publicationMeta?.ready||!el('publication-consent').checked||Boolean(drafts.size)})
el('publication-close').addEventListener('click',closePublicationDialog)
el('publication-confirm').addEventListener('click',()=>void confirmBookPublication())
el('publication-revoke').addEventListener('click',()=>void revokePublication())
el('publication-copy').addEventListener('click',async()=>{
 if(!publicationMeta?.share||publicationBusy)return
 const input=el('publication-url')
 try{await navigator.clipboard.writeText(input.value);publicationMessage(publicationMeta.publicBase?'链接已复制。':'本机测试链接已复制，暂不可外网访问。')}
 catch{input.focus();input.select();publicationMessage('已选中链接，请按 Ctrl+C 或长按复制。')}
})
pubDialog.addEventListener('cancel',event=>{if(publicationBusy)event.preventDefault()})
pubDialog.addEventListener('close',()=>{if(!pubDialog.open){publicationMeta=null;exporting=false;drawControls()}})
el('share-book').addEventListener('click',()=>void openPublicationDialog('share'))
el('download-audio-book').addEventListener('click',()=>void openPublicationDialog('download'))

async function startReader(){
 try{
  const info=await request('info')
  if(freshFormal){await request('forget-login');params.delete('fresh');history.replaceState(null,'',location.pathname+'?'+params.toString()+location.hash);return showLogin()}
  if(info.localPreview&&!formalReader){
   const preview=await request('local-preview',{body:{studentId:Number(sessionStorage.previewStudentId||localStorage.previewStudentId||0),classId:Number(localStorage.previewClassId||1)}})
   localPreview=true;token=preview.key;sessionStorage[sessionName]=token
   el('logout').textContent='返回创作端'
  }
  openBook(await request('state'))
 }catch(error){showLogin(error.message)}
}
startReader()

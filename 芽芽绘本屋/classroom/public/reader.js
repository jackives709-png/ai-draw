'use strict'

const el=id=>document.getElementById(id)
const bookStage=el('book'),voice=el('narration'),paper=el('paper')
const narrow=matchMedia('(max-width:720px)')
const reducedMotion=matchMedia('(prefers-reduced-motion:reduce)')
const sessionName='readerSession'
const mimeTypes=['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus','audio/wav']
const images=new Map(),recordings=new Map(),drafts=new Map(),saving=new Set()
let token=sessionStorage.getItem(sessionName),book,index=0,muted=false,recording,playRevision=0,playingDraft=false,gesture,draggedAt=0

function notice(message){el('reader-status').textContent=message}
function pageName(page){return page.kind==='cover'?'封面':page.kind==='back'?'封底':'第 '+(page.page>11?page.page-1:page.page)+' 页'}
const currentPage=()=>book.pages[index]
const playbackActive=()=>!voice.paused&&!voice.ended

async function request(path,{method='POST',body,media=false}={}){
 const headers={}
 if(token)headers.Authorization='Bearer '+token
 if(body instanceof Blob)headers['Content-Type']=body.type
 const payload=method==='GET'?undefined:body instanceof Blob?body:JSON.stringify(body??{})
 const response=await fetch('/reader/'+path,{method,headers,body:payload})
 if(response.status===401&&token)showLogin('请重新登录')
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
 document.title='芽芽有声绘本'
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
  if(page.pic.startsWith('/art/'))art.add(page.pic.slice(1))
  if(page.recorded)audio.add('audio/'+page.page)
 }
 trimCache(images,art)
 trimCache(recordings,audio)
 for(const path of art)cacheMedia(images,path)
 for(const path of audio)cacheMedia(recordings,path)
}

function spreadAt(position){
 if(narrow.matches||book.pages[position].kind!=='inner')return [position]
 const first=position%2===0?position-1:position
 return book.pages[first+1]?.kind==='inner'?[first,first+1]:[first]
}

function makeLeaf(position){
 const page=book.pages[position],leaf=document.createElement('button')
 leaf.type='button'
 leaf.className='leaf'+(position===index?' selected':'')
 leaf.dataset.position=position
 leaf.setAttribute('aria-label',pageName(page))
 leaf.setAttribute('aria-current',position===index?'page':'false')
 const words=document.createElement('span')
 words.className='leaf-text'
 words.textContent=page.text||(page.kind==='cover'?book.title:page.kind==='back'?'读完啦':'这一页还在创作中')
 if(page.kind==='cover'){
  const author=document.createElement('small')
  author.textContent=book.name+' · 小作者'
  words.append(author)
 }
 leaf.append(words)
 if(page.pic){
  const picture=document.createElement('img')
  picture.alt=page.text||pageName(page)+'插画'
  const reveal=src=>{
   if(!src)return
   picture.addEventListener('load',()=>{words.hidden=true},{once:true})
   picture.src=src
   leaf.prepend(picture)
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

function drawSpread({oldLeaf,forward,single}={}){
 const visible=spreadAt(index),spread=document.createElement('div')
 spread.className='spread '+(visible.length===1?'single':'double')
 spread.append(...visible.map(makeLeaf))
 bookStage.replaceChildren(spread)
 if(oldLeaf&&!reducedMotion.matches){
  const fold=document.createElement('div')
  fold.className='sheet-turn '+(forward?'forward':'backward')+(single?' single':'')
  fold.setAttribute('aria-hidden','true')
  oldLeaf.tabIndex=-1
  fold.append(oldLeaf)
  fold.addEventListener('animationend',()=>fold.remove(),{once:true})
  bookStage.append(fold)
 }
}

function drawControls(){
 if(!book)return
 const page=currentPage(),draft=drafts.has(page.page)
 el('page-name').textContent=pageName(page)
 el('page-position').textContent=(index+1)+' / '+book.pages.length
 el('page-jump').value=String(index)
 el('page-jump').disabled=Boolean(recording)
 el('previous').disabled=index===0||Boolean(recording)
 el('next').disabled=index===book.pages.length-1||Boolean(recording)
 el('open-cover').hidden=index!==0
 el('open-cover').disabled=Boolean(recording)
 el('play').disabled=!page.recorded||Boolean(recording)
 el('play').textContent=playbackActive()&&!playingDraft?'暂停朗读':'播放朗读'
 el('record').disabled=Boolean(recording&&!recording.recorder)||saving.has(page.page)
 el('record').textContent=recording?.recorder?'结束录音':recording?'正在打开麦克风…':draft||page.recorded?'重录':'录音'
 el('record').classList.toggle('recording',Boolean(recording?.recorder))
 el('draft-panel').hidden=!draft||Boolean(recording)
 el('preview').textContent=playbackActive()&&playingDraft?'暂停试听':'试听'
 el('save').disabled=saving.has(page.page)
 el('save').textContent=saving.has(page.page)?'正在保存…':'保存录音'
 el('transcript').hidden=!page.pic||!page.text
 el('page-text').textContent=page.text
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
 const oldLeaf=turning&&leaves.length?leaves[forward?leaves.length-1:0].cloneNode(true):null
 index=destination
 stopPlayback()
 notice('')
 el('transcript').open=false
 prefetch()
 drawSpread({oldLeaf,forward,single:before.length===1})
 drawControls()
 if(turning&&!muted){
  paper.currentTime=0
  paper.play().catch(()=>{})
 }
 void playPage({automatic:true})
}

async function beginRecording(){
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

function openBook(data){
 book=data
 index=0
 document.title=book.title+' · 芽芽有声绘本'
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
 void playPage({automatic:true})
}

el('login').addEventListener('submit',async event=>{
 event.preventDefault()
 const form=event.currentTarget,submit=form.querySelector('button[type=submit]')
 submit.disabled=true
 el('login-error').textContent=''
 try{
  const response=await request('login',{body:Object.fromEntries(new FormData(form))})
  token=response.key
  sessionStorage.setItem(sessionName,token)
  openBook(await request('state'))
  form.reset()
 }catch(error){el('login-error').textContent=error.message}
 finally{submit.disabled=false}
})

el('logout').addEventListener('click',async()=>{
 try{await request('logout')}
 catch(error){if(book)notice(error.message);return}
 showLogin()
})
el('previous').addEventListener('click',()=>navigate(index-1))
el('next').addEventListener('click',()=>navigate(index+1))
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
 if(Math.abs(dx)>48&&Math.abs(dx)>Math.abs(dy)*1.5){draggedAt=Date.now();navigate(index+(dx<0?1:-1))}
})
document.addEventListener('keydown',event=>{
 if(!book||event.target.closest('input,select,textarea')||event.altKey||event.ctrlKey||event.metaKey)return
 if(event.key==='ArrowLeft'||event.key==='ArrowRight'){
  event.preventDefault()
  navigate(index+(event.key==='ArrowLeft'?-1:1))
 }
})
narrow.addEventListener('change',()=>{if(book)drawSpread()})
window.addEventListener('pagehide',()=>{stopMicrophone();stopPlayback()})
if(token)request('state').then(openBook).catch(error=>showLogin(error.message))

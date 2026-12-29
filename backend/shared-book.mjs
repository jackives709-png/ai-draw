/**
 * Render an isolated picture-book snapshot. No cookies, account data, remote libraries or tracker.
 * Offline/default: media must be embedded base64 data URLs. Shared: a scoped same-origin path is allowed.
 */
const ratios = {square:1,a4portrait:210/297,a4landscape:297/210,landscape43:4/3,landscape169:16/9}
const layouts = new Set(['cover','top','bottom','pure','legacy'])
const dataImage = /^data:image\/(?:png|jpeg|jpg|webp|gif|avif);base64,[A-Za-z0-9+/]+={0,2}$/i
const dataAudio = /^data:audio\/(?:webm|ogg|opus|mp4|mpeg|mp3|wav|x-wav|aac|flac)(?:;codecs=[A-Za-z0-9.,_-]+)?;base64,[A-Za-z0-9+/]+={0,2}$/i
// Do not accept absolute, protocol-relative, encoded traversal, query or fragment URLs.
const scopedMedia = /^\/share\/[a-f0-9]{48}\/asset\/(?:0|[1-9]\d*)\/(image|image2|audio)$/
const media = (value, type, shared) => {
 if(typeof value!=='string')return ''
 if((type==='image'?dataImage:dataAudio).test(value))return value
 if(shared&&scopedMedia.test(value)&&(value.endsWith('/'+type)||type==='image'&&value.endsWith('/image2')))return value
 return ''
}
const jsonForHtml = value => JSON.stringify(value).replace(/[<>&\u2028\u2029]/g,c=>({
 '<':'\\u003c','>':'\\u003e','&':'\\u0026','\u2028':'\\u2028','\u2029':'\\u2029'
})[c])
const safeText = value => typeof value==='string'?value:''
const specialTemplateKinds=new Set(['endpaper','title','dedication','back'])
function normalizedTemplate(page,kind){
 if(!specialTemplateKinds.has(kind)||!page?.template||typeof page.template!=='object')return null
 const t=page.template
 if(kind==='endpaper')return {color:typeof t.color==='string'&&/^#[0-9a-f]{6}$/i.test(t.color)?t.color:'#e5eee2'}
 if(kind==='title')return {penName:safeText(t.penName),age:safeText(t.age)|| (Number.isSafeInteger(t.age)&&t.age>0&&t.age<=99?String(t.age):''),dream:safeText(t.dream),inspiration:safeText(t.inspiration)}
 if(kind==='dedication')return {message:safeText(t.message)}
 return {synopsis:safeText(t.synopsis)}
}
function normalizedBook(snapshot,shared){
 const format=Object.hasOwn(ratios,snapshot?.bookFormat)?snapshot.bookFormat:'square'
 const fixed=snapshot?.bookSchema===16
 let number=0
 return {title:safeText(snapshot?.title)||'我的有声绘本',name:safeText(snapshot?.name),ratio:ratios[format],bookSchema:fixed?16:0,pages:(Array.isArray(snapshot?.pages)?snapshot.pages:[]).map((page,index)=>{
  const kind=page?.kind==='cover'||page?.kind==='back'||fixed&&specialTemplateKinds.has(page?.kind)?page.kind:'inner'
  const template=fixed?normalizedTemplate(page,kind):null
  const pic=media(page?.pic,'image',shared)
  const layout=layouts.has(page?.layout)?page.layout:(kind==='cover'?'cover':pic?'legacy':'bottom')
  const templatePics=template?(Array.isArray(page.templatePics)?page.templatePics:[]).map(x=>media(x,'image',shared)).filter(Boolean).slice(0,kind==='title'?2:1):[]
  if(template&&pic&&templatePics.length<(kind==='title'?2:1)&&!templatePics.includes(pic))templatePics.push(pic)
  return {kind,number:fixed?index+1:kind==='inner'?++number:0,text:safeText(page?.text),integrated:page?.integrated===true,layout,pic,template,templatePics,audio:media(page?.audio,'audio',shared)}
 })}
}

const css = `
:root{color-scheme:light;--ink:#213b59;--soft:#5f7389;--blue:#0a4f8b;--line:#dce5ed;--paper:#fffaf0;--ratio:1;font:16px/1.5 "Microsoft YaHei UI","PingFang SC","Noto Sans CJK SC",system-ui,sans-serif;color:var(--ink);background:#edf3f9}
*{box-sizing:border-box}[hidden]{display:none!important}body{margin:0;min-height:100vh;background:radial-gradient(#b6cbdf55 .8px,transparent .8px) 0 0/18px 18px}
button,select{font:inherit;color:inherit;cursor:pointer}button{min-height:44px;border-radius:10px;padding:8px 16px;border:1px solid var(--line);background:#fff;font-weight:700}button:focus-visible,select:focus-visible{outline:3px solid #efb236;outline-offset:3px}button:disabled{opacity:.43;cursor:default}button.primary{background:var(--blue);border-color:var(--blue);color:#fff}.quiet{background:#f7faff}.topbar{background:var(--blue);color:white}.topbar-inner{width:min(94%,1100px);min-height:58px;margin:auto;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 0}.brand{display:flex;align-items:center;gap:10px;font-size:clamp(15px,3.5vw,20px)}.brand svg{flex:none}.edition{font-size:12px;opacity:.85;white-space:nowrap}
main{width:min(96%,1100px);margin:clamp(12px,2vw,24px) auto 20px}.book-heading{width:min(100%,960px);margin:0 auto 10px;display:flex;gap:12px;align-items:flex-end;justify-content:space-between}.book-heading h1{font:700 clamp(21px,4.5vw,36px)/1.3 KaiTi,STKaiti,"Microsoft YaHei UI",serif;color:var(--ink);margin:0;overflow-wrap:anywhere}.byline{font-size:14px;color:var(--soft);margin:4px 0 0}.jump{display:flex;align-items:center;gap:6px;color:var(--soft);font-size:14px;white-space:nowrap}.jump select{background:white;border:1px solid var(--line);border-radius:8px;padding:8px;max-width:100%;min-height:40px}
.stage{display:flex;justify-content:center;align-items:center;gap:10px;width:100%}.arrow{flex:none;border-radius:50%;width:44px;height:44px;padding:0;font-size:27px;line-height:1;display:grid;place-items:center;box-shadow:0 3px 12px #0a4f8b13}.surface{aspect-ratio:var(--ratio);width:min(calc(100% - 108px),960px);max-width:calc(min(64vh,620px)*var(--ratio));max-width:calc(min(64dvh,620px)*var(--ratio));margin:0;position:relative;isolation:isolate;overflow:hidden;background:var(--paper);border:1px solid #d9e2e9;border-radius:14px;box-shadow:0 12px 30px #314a6924;touch-action:pan-y;display:flex;flex-direction:column;container-type:inline-size}
.art{position:relative;overflow:hidden;flex:1;min-height:0;background:var(--paper);display:grid;place-items:center}.art img{display:block;width:100%;height:100%;max-width:100%;max-height:100%;object-fit:contain}.surface.layout-top .words{order:-1}.surface.layout-cover .words{order:-1}.surface.layout-cover .art{background:#fff4d6}
.words{flex:none;max-height:45%;overflow:auto;padding:clamp(10px,2.5cqw,22px) clamp(11px,4cqw,30px);color:#55432b;text-align:center;white-space:pre-wrap;overflow-wrap:anywhere;font:clamp(14px,3.3cqw,28px)/1.55 KaiTi,STKaiti,"Microsoft YaHei UI",serif;background:var(--paper)}.words h2{margin:0 0 4px;font-size:clamp(16px,4.5cqw,32px);line-height:1.2}.words .author{display:block;font-size:.7em;opacity:.8;margin:6px 0 0}.words p{margin:0}
.surface.integrated .words,.surface.layout-pure .words,.surface.layout-legacy .words{display:none}.surface.text-only .art{display:none}.surface.text-only .words{display:grid;align-content:center;flex:1;max-height:100%;padding:7%;font-size:clamp(16px,4.6cqw,32px)}
.surface.turning{animation:turn-in .24s ease-out}@keyframes turn-in{from{opacity:.62;transform:translateX(6px)}to{opacity:1;transform:none}}
.controls{width:min(100%,960px);margin:12px auto 0;text-align:center;display:grid;gap:8px}.pagination{font-weight:700;color:var(--soft);font-size:14px}.buttons{display:flex;justify-content:center;align-items:center;gap:8px;flex-wrap:wrap}.status{margin:0;color:var(--soft);font-size:13px;min-height:1.5em}.timebar{display:flex;align-items:center;justify-content:center;gap:8px;font-size:12px;color:var(--soft)}progress{width:min(45%,240px);height:8px;accent-color:var(--blue)}footer{text-align:center;color:var(--soft);font-size:12px;margin:18px auto 0}.screen-reader{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
@media (max-width:640px){.topbar-inner{min-height:49px}.brand svg{width:28px;height:28px}.edition{font-size:10px}.book-heading{align-items:center;gap:6px}.jump{font-size:12px}.jump select{padding:6px}.stage{gap:0;position:relative}.surface{width:100%;max-width:calc(min(66vh,650px)*var(--ratio));max-width:calc(min(66dvh,650px)*var(--ratio));border-radius:9px}.arrow{position:absolute;z-index:1;width:40px;height:44px;border-radius:10px;background:#ffffffeb;box-shadow:0 2px 4px #0002}.arrow:first-child{left:4px}.arrow:last-child{right:4px}.buttons button{padding:8px 10px;font-size:14px;min-height:44px}.controls{gap:6px;margin-top:9px}.words{font-size:clamp(14px,3.5cqw,22px)}}
@media(prefers-reduced-motion:reduce){.surface.turning{animation:none}}
.spread-shell{--spread-count:1;width:min(calc(100% - 108px),960px);max-width:calc(min(64vh,620px)*var(--ratio)*var(--spread-count));max-width:calc(min(64dvh,620px)*var(--ratio)*var(--spread-count));display:grid;grid-template-columns:repeat(var(--spread-count),minmax(0,1fr));isolation:isolate;border-radius:14px;overflow:hidden;box-shadow:0 12px 30px #314a6924}
.spread-shell .surface{width:100%;max-width:none;margin:0;aspect-ratio:var(--ratio);border-radius:0;box-shadow:none;min-width:0}
.spread-shell.double .surface{cursor:pointer}
.spread-shell.double .surface[aria-current=page]{box-shadow:inset 0 0 0 2px #87a5bf80}
.spread-shell.double .surface+.surface{border-left:1px solid #aab6c1}
.spread-shell .template-page{background:#fff9eb;justify-content:center;align-items:center}
.template-page .words,.template-page .art{display:none}
.template-page .template-body{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3%;overflow:hidden;background:#fff9eb;color:#4d4738;padding:6%;text-align:center;font:clamp(10px,3.65cqw,24px)/1.4 KaiTi,STKaiti,"Microsoft YaHei UI",serif;white-space:pre-wrap;overflow-wrap:anywhere}
.template-page .template-body.endpaper{padding:0;background:var(--template-color,#e5eee2)}
.template-copy{display:flex;flex-direction:column;gap:3px;justify-content:center;align-items:center;min-height:0;width:100%;max-height:95%;overflow:hidden}
.template-heading{font-weight:700;color:#365e73;font-size:clamp(12px,var(--template-heading-fs,6cqw),35px);margin-bottom:2%;line-height:1.25}
.template-field,.template-content{font-size:clamp(8px,var(--template-fs,3.6cqw),21px);line-height:1.4;max-width:94%;overflow-wrap:anywhere}
.template-body.with-art:not(.endpaper) .template-copy{flex:0 1 auto;max-height:72%}
.template-pictures{display:grid;grid-template-columns:minmax(0,1fr);width:90%;height:40%;min-height:0;flex:1;gap:8px;max-width:100%;overflow:hidden}
.template-pictures.pair{grid-template-columns:repeat(2,minmax(0,1fr))}
.template-body.endpaper .template-pictures{width:100%;height:100%;min-height:0;flex:1}
.template-pictures img{display:block;width:100%;height:100%;min-width:0;min-height:0;object-fit:contain}
.template-body.endpaper .template-pictures img{object-fit:cover}
.template-brand{font:clamp(9px,2.5cqw,16px)/1.25 "Microsoft YaHei UI",sans-serif;color:#687c84;margin-top:1%}
@media(max-width:720px){.spread-shell{width:min(calc(100% - 108px),960px)}}
@media(max-width:640px){.spread-shell{width:100%;max-width:calc(min(66vh,650px)*var(--ratio));max-width:calc(min(66dvh,650px)*var(--ratio));border-radius:9px}}
`

const script = `
'use strict'
const book=JSON.parse(document.getElementById('storybook-data').textContent)
const $=id=>document.getElementById(id)
const surface=$('page'),art=$('art'),words=$('words'),shell=$('spread-shell'),voice=$('narration'),status=$('reading-status')
const narrow=matchMedia('(max-width:720px)')
const prev=$('previous-page'),next=$('next-page'),jump=$('page-jump'),play=$('play-page'),whole=$('play-all')
let index=0,playingAll=false,wholePaused=false,timer=null,revision=0,down=null
const say=message=>{status.textContent=message}
const current=()=>book.pages[index]
const pageNames={cover:'封面',endpaper:'环衬',title:'扉页',dedication:'寄语',back:'封底'}
const label=p=>!p?'暂无书页':book.bookSchema===16?'第 '+p.number+' 页'+(pageNames[p.kind]?' · '+pageNames[p.kind]:''):pageNames[p.kind]||'第 '+p.number+' 页'
function spreadAt(position){
 const count=book.pages.length
 if(book.bookSchema!==16||narrow.matches||position===0||position===count-1)return [position]
 const first=position%2===0?position-1:position
 return first+1<count-1?[first,first+1]:[first]
}
function turnTarget(direction){const visible=spreadAt(index);return direction>0?visible.at(-1)+1:visible[0]-1}
const makeNode=(tag,cls,text)=>{const n=document.createElement(tag);n.className=cls;if(text!==undefined)n.textContent=text;return n}
function templateContent(p){
 const t=p.template,kind=p.kind
 const wrap=makeNode('div','template-body '+kind)
 if(kind!=='endpaper'){
  const lines=kind==='title'?[t.penName||book.name,t.age,t.dream,t.inspiration].filter(Boolean):[(kind==='dedication'?t.message:t.synopsis)||p.text]
  const chars=lines.reduce((sum,line)=>sum+String(line||'').length,0)
  const density=kind==='title'&&p.templatePics?.length?Math.min(1,Math.sqrt(96/Math.max(96,chars))):Math.min(1,Math.sqrt(170/Math.max(170,chars)))
  const factor=Math.min(1,Math.sqrt(1/book.ratio))*density
  wrap.style.setProperty('--template-fs',(3.6*factor).toFixed(2)+'cqw')
  wrap.style.setProperty('--template-heading-fs',(6*factor).toFixed(2)+'cqw')
 }
 if(kind==='endpaper')wrap.style.setProperty('--template-color',t.color)
 else {
  const copy=makeNode('div','template-copy')
  copy.append(makeNode('div','template-heading',kind==='title'?'关于小作者':kind==='dedication'?'小作者寄语':'关于这本书'))
  if(kind==='title'){
   const name=t.penName||book.name
   if(name)copy.append(makeNode('div','template-field','笔名：'+name))
   if(t.age)copy.append(makeNode('div','template-field','年龄：'+t.age+(t.age.endsWith('岁')?'':'岁')))
   if(t.dream)copy.append(makeNode('div','template-field','梦想：'+t.dream))
   if(t.inspiration)copy.append(makeNode('div','template-content',t.inspiration))
  }else copy.append(makeNode('p','template-content',(kind==='dedication'?t.message:t.synopsis)||p.text))
  wrap.append(copy)
 }
 if(p.templatePics?.length){
  wrap.classList.add('with-art')
  const pictures=makeNode('div','template-pictures'+(p.templatePics.length>1?' pair':''))
  for(const src of p.templatePics){const img=document.createElement('img');img.alt=label(p)+'插画';img.src=src;pictures.append(img)}
  wrap.append(pictures)
 }
 if(kind==='back')wrap.append(makeNode('small','template-brand','小小星球'))
 return wrap
}
const currentTimeLabel=seconds=>Number.isFinite(seconds)?Math.floor(seconds/60)+':'+String(Math.floor(seconds)%60).padStart(2,'0'):'0:00'
function updateControls(){
 const p=current()
 prev.disabled=turnTarget(-1)<0||!p; next.disabled=!p||turnTarget(1)>=book.pages.length
 jump.disabled=!p;jump.value=String(index)
 play.disabled=!p?.audio
 play.textContent=!voice.paused&&!voice.ended?'暂停本页':'播放本页'
 play.setAttribute('aria-pressed',String(!voice.paused&&!voice.ended))
 whole.disabled=!book.pages.some(x=>x.audio)
 whole.textContent=playingAll?'暂停整本':wholePaused?'继续播放':'播放整本'
 whole.setAttribute('aria-pressed',String(playingAll))
 $('page-number').textContent=p?label(p)+' · '+(index+1)+' / '+book.pages.length:'暂无书页'
}
function updateTime(){
 $('timebar').hidden=!current()?.audio
 $('audio-progress').max=Number.isFinite(voice.duration)&&voice.duration>0?voice.duration:1
 $('audio-progress').value=Number.isFinite(voice.currentTime)?voice.currentTime:0
 $('time').textContent=currentTimeLabel(voice.currentTime)+' / '+currentTimeLabel(voice.duration)
}
function clearTimer(){if(timer!==null){clearTimeout(timer);timer=null}}
function resetAudio(){
 revision++;clearTimer()
 voice.onended=voice.onpause=voice.onplay=voice.onerror=voice.ontimeupdate=voice.onloadedmetadata=null
 voice.pause();voice.removeAttribute('src');voice.load();updateTime()
}
function stopWhole(){playingAll=false;wholePaused=false;clearTimer()}
function appendWords(p,target){
 target.replaceChildren()
 if(p.kind==='cover'){
  const heading=document.createElement('h2');heading.textContent=book.title;target.append(heading)
  if(book.name){const name=document.createElement('small');name.className='author';name.textContent=book.name+' · 著';target.append(name)}
 }
 if(p.text){const text=document.createElement('p');text.textContent=p.text;target.append(text)}
 if(!target.childElementCount){const nothing=document.createElement('p');nothing.textContent=label(p);target.append(nothing)}
}
function renderSurface(target,targetArt,targetWords,p,position,animate=false){
 targetArt.replaceChildren();targetWords.replaceChildren()
 target.querySelector('.template-body')?.remove()
 target.className='surface'
 target.dataset.position=String(position)
 target.setAttribute('aria-current',String(position===index?'page':'false'))
 target.setAttribute('aria-label',label(p))
 if(!p){target.classList.add('text-only');targetWords.textContent='这本绘本没有可阅读的书页。';return}
 if(p.template){
  target.classList.add('template-page');target.append(templateContent(p))
 }else{
  target.classList.add('layout-'+p.layout)
  if(p.integrated&&p.pic)target.classList.add('integrated')
  if(!p.pic)target.classList.add('text-only')
  appendWords(p,targetWords)
  if(p.pic){
   const img=document.createElement('img');img.alt=p.text||(p.kind==='cover'?book.title:label(p));img.src=p.pic
   img.addEventListener('error',()=>{if(img.isConnected){targetArt.replaceChildren();target.className='surface text-only';if(position===index)say('本页图画暂时无法打开，仍可阅读文字或收听录音。')}},{once:true})
   targetArt.append(img)
  }
 }
 if(animate)target.classList.add('turning')
}
function drawSpread(animate=false){
 const visible=spreadAt(index)
 shell.style.setProperty('--spread-count',String(visible.length))
 shell.classList.toggle('double',visible.length===2)
 renderSurface(surface,art,words,current(),index,animate)
 if(visible.length===1){shell.replaceChildren(surface);return}
 const other=visible.find(x=>x!==index),otherSurface=document.createElement('article'),otherArt=makeNode('div','art'),otherWords=makeNode('div','words')
 otherSurface.append(otherArt,otherWords);renderSurface(otherSurface,otherArt,otherWords,book.pages[other],other,animate)
 shell.replaceChildren(...(other<index?[otherSurface,surface]:[surface,otherSurface]))
}
function displayPage(animate){
 resetAudio()
 const p=current()
 drawSpread(animate)
 if(!p){updateControls();say('');return}
 const rev=revision
 if(p.audio){
  voice.src=p.audio
  voice.onended=()=>{if(revision!==rev||!voice.ended)return;if(playingAll)advanceWhole();else{updateControls();say('本页录音播放完毕。')}}
  voice.onplay=()=>{if(revision===rev){updateControls();say(playingAll?'正在播放整本绘本…':'正在播放本页录音…')}}
  voice.onpause=()=>{if(revision===rev)updateControls()}
  voice.ontimeupdate=voice.onloadedmetadata=()=>{if(revision===rev)updateTime()}
  voice.onerror=()=>{if(revision!==rev)return;stopWhole();updateControls();say('本页录音暂时无法播放，可以手动翻到下一页。')}
 }
 updateControls();updateTime()
 say(p.audio?'点击播放，听小作者讲故事。':'本页没有录音，可以直接阅读或翻页。')
}
function go(position,{automatic=false,animate=true}={}){
 if(position<0||position>=book.pages.length||!Number.isInteger(position))return
 if(!automatic)stopWhole()
 index=position;displayPage(animate)
 if(automatic&&playingAll)playWholePage()
}
function playAudio(){
 const rev=revision
 if(!current()?.audio)return
 if(voice.ended)voice.currentTime=0
 // The first call occurs in the click handler; if the device blocks continued autoplay, offer a tap to resume.
 try{
  const result=voice.play()
  if(result&&typeof result.catch==='function')result.catch(()=>{
   if(revision!==rev)return
   if(playingAll){playingAll=false;wholePaused=true}
   updateControls();say('请轻点播放按钮继续收听。')
  })
 }catch{if(revision===rev){playingAll=false;updateControls();say('请轻点播放按钮继续收听。')}}
}
function advanceWhole(){
 if(!playingAll)return
 if(index>=book.pages.length-1){stopWhole();updateControls();say('故事读完啦！');return}
 go(index+1,{automatic:true})
}
function playWholePage(){
 if(!playingAll||!current())return
 if(current().audio){playAudio();return}
 const rev=revision
 say('本页没有录音，稍后自动翻页，也可以直接翻页。')
 timer=setTimeout(()=>{timer=null;if(revision===rev&&playingAll)advanceWhole()},3200)
}
prev.addEventListener('click',()=>go(turnTarget(-1)));next.addEventListener('click',()=>go(turnTarget(1)))
jump.addEventListener('change',()=>go(Number(jump.value)))
play.addEventListener('click',()=>{
 if(!current()?.audio)return
 const wasPlaying=!voice.paused&&!voice.ended
 stopWhole()
 if(wasPlaying){voice.pause();say('已暂停。')}else playAudio()
 updateControls()
})
whole.addEventListener('click',()=>{
 if(playingAll){playingAll=false;wholePaused=true;clearTimer();voice.pause();updateControls();say('整本播放已暂停。');return}
 const resume=wholePaused
 playingAll=true;wholePaused=false
 if(!resume)go(0,{automatic:true,animate:index!==0});else playWholePage()
 updateControls()
})
document.addEventListener('keydown',event=>{
 if(event.defaultPrevented||event.altKey||event.ctrlKey||event.metaKey||['INPUT','TEXTAREA','SELECT'].includes(event.target?.tagName)||event.target?.isContentEditable)return
 if(event.key==='ArrowLeft'){event.preventDefault();go(turnTarget(-1))}
 if(event.key==='ArrowRight'){event.preventDefault();go(turnTarget(1))}
 if(event.key==='Home'){event.preventDefault();go(0)}
 if(event.key==='End'){event.preventDefault();go(book.pages.length-1)}
})
shell.addEventListener('pointerdown',event=>{if(event.pointerType==='touch'||event.pointerType==='pen')down={x:event.clientX,y:event.clientY}})
shell.addEventListener('pointercancel',()=>{down=null})
shell.addEventListener('pointerup',event=>{if(!down)return;const dx=event.clientX-down.x,dy=event.clientY-down.y;down=null;if(Math.abs(dx)>56&&Math.abs(dx)>Math.abs(dy)*1.5)go(turnTarget(dx<0?1:-1))})
shell.addEventListener('click',event=>{const page=event.target.closest('[data-position]');if(page&&Number(page.dataset.position)!==index)go(Number(page.dataset.position))})
narrow.addEventListener('change',()=>{drawSpread(false);updateControls()})
window.addEventListener('pagehide',()=>{clearTimer();voice.pause()})
document.title=book.title+' · 小小星球'
$('book-title').textContent=book.title
$('byline').textContent=book.name?book.name+' · 小作者':'小小星球 · 小作者'
shell.style.setProperty('--ratio',String(book.ratio))
for(const [i,p] of book.pages.entries()){const option=document.createElement('option');option.value=String(i);option.textContent=label(p);jump.append(option)}
displayPage(false)
`

export function renderSharedBook(snapshot,options={}){
 const shared=options?.shared===true||options?.mode==='shared'
 const data=jsonForHtml(normalizedBook(snapshot,shared))
 const mediaPolicy=shared?"'self' data:":"data:"
 const edition=shared?'有声绘本 · 私密分享':'有声绘本 · 离线收藏'
 return '<!doctype html>\n'+
 '<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'+
 '<meta name="referrer" content="no-referrer"><meta name="robots" content="noindex,nofollow,noarchive"><meta name="theme-color" content="#0a4f8b">'+
 '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src '+mediaPolicy+'; media-src '+mediaPolicy+'; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'; connect-src \'none\'">'+
 '<title>小小星球 · 有声绘本</title><style>'+css+'</style></head><body>'+
 '<header class="topbar"><div class="topbar-inner"><strong class="brand"><svg width="34" height="34" viewBox="0 0 48 48" fill="none" aria-hidden="true"><circle cx="22" cy="24" r="13" stroke="white" stroke-width="3"/><ellipse cx="22" cy="24" rx="21" ry="7.6" transform="rotate(-32 22 24)" stroke="white" stroke-width="3.2" stroke-linecap="round"/><path d="M40 3l1.8 4.5 4.7.3-3.6 3.2 1 4.6-4-2.5-4 2.5 1.1-4.6-3.6-3.2 4.7-.3L40 3Z" fill="#EEB43B"/></svg>小小星球</strong><span class="edition">'+edition+'</span></div></header>'+
 '<main><div class="book-heading"><div><h1 id="book-title">有声绘本</h1><p id="byline" class="byline"></p></div><label class="jump">跳到 <select id="page-jump" aria-label="跳到书页"></select></label></div>'+
 '<section class="stage" aria-label="绘本书页"><button class="arrow" id="previous-page" type="button" aria-label="上一页">‹</button><div id="spread-shell" class="spread-shell"><article id="page" class="surface" aria-label="当前书页"><div id="art" class="art"></div><div id="words" class="words"></div></article></div><button class="arrow" id="next-page" type="button" aria-label="下一页">›</button></section>'+
 '<section class="controls" aria-label="翻页和录音播放"><div id="page-number" class="pagination" aria-live="polite"></div><div class="buttons"><button class="quiet" id="play-page" type="button" aria-pressed="false">播放本页</button><button class="primary" id="play-all" type="button" aria-pressed="false">播放整本</button></div><div id="timebar" class="timebar" hidden><progress id="audio-progress" max="1" value="0" aria-label="录音播放进度"></progress><span id="time">0:00 / 0:00</span></div><p class="status" id="reading-status" role="status" aria-live="polite"></p><audio id="narration" preload="none" hidden></audio></section>'+
 '<footer>轻点按钮、左右滑动，或使用键盘方向键翻页 · 小小星球</footer><noscript>请使用支持 JavaScript 的浏览器阅读有声绘本。</noscript></main>'+
 '<script type="application/json" id="storybook-data">'+data+'</script><script>'+script+'</script></body></html>'
}

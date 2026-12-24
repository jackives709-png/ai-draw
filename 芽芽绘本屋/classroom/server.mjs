import {createServer} from 'node:http'
import {readFileSync,existsSync,mkdirSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {randomBytes,scryptSync,timingSafeEqual} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {join} from 'node:path'
import {setTimeout as sleep} from 'node:timers/promises'
import {placeStoryText,planStoryLayout,prepareStoryRenderer} from './story-layout.mjs'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const dir=process.env.CLASS_DATA||'data', port=Number(process.env.PORT||8790)
mkdirSync(dir,{recursive:true})
const db=new DatabaseSync(join(dir,'accounts.db'))
db.exec('CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,login TEXT UNIQUE,salt TEXT,digest BLOB,state TEXT)')
const classCapacity=8
db.exec('BEGIN IMMEDIATE')
try{
 db.exec(`CREATE TABLE IF NOT EXISTS classes(
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL COLLATE NOCASE UNIQUE,
  active_lesson INTEGER NOT NULL DEFAULT 1 CHECK(active_lesson BETWEEN 1 AND 8)
 )`)
 if(!db.prepare('PRAGMA table_info(users)').all().some(column=>column.name==='class_id')){
  db.exec('ALTER TABLE users ADD COLUMN class_id INTEGER REFERENCES classes(id)')
 }
 db.exec(`INSERT OR IGNORE INTO classes(id,name,active_lesson)
  VALUES(1,'原有班级',COALESCE((SELECT json_extract(state,'$.activeLesson') FROM users WHERE id=-1),1));
  UPDATE users SET class_id=1 WHERE id>0 AND class_id IS NULL;
  CREATE INDEX IF NOT EXISTS users_by_class ON users(class_id);
  COMMIT`)
}catch(error){
 db.exec('ROLLBACK')
 throw error
}
const token=()=>randomBytes(20).toString('hex')
const demo=['break3','preview3','rabbitcard','cover2','ending2','cover3','threerview'].map(x=>'/'+x+'.png')
const practicePage=-2
const backCover=11,defaultInnerPages=10,maxInnerPages=1000
const blankPage=()=>({text:'',pic:'',prompt:''})
const fresh=(id,name)=>({id,name,title:'我的第一本书',hero:'',ref:'',page:0,used:0,help:false,history:[],pages:Array.from({length:defaultInnerPages+2},blankPage)})
const sessions=new Map(), attempts=new Map()
function credentials(v){
 const login=limit(v.login,24).trim().toLowerCase()
 check(/^[a-z0-9_\u4e00-\u9fa5-]{2,24}$/.test(login),'账号需为 2–24 个汉字、字母、数字、横线或下划线')
 return login
}
function password(v){
 const pw=limit(v.password,128)
 check(pw.trim().length>=8,'密码至少 8 位')
 const salt=token()
 return [salt,scryptSync(pw,salt,64)]
}
function create(v,teacher=false,classId=null){
 const login=credentials(v)
 check(!db.prepare('SELECT id FROM users WHERE login=?').get(login),'这个账号已被使用')
 const id=teacher?-1:Math.max(1,db.prepare('SELECT max(id) AS n FROM users').get().n+1)
 const name=teacher?'老师':limit(v.name||login,24).trim()||login
 const result=db.prepare(`INSERT INTO users(id,login,salt,digest,state,class_id)
  SELECT ?,?,?,?,?,? WHERE ? IS NULL OR (SELECT count(*) FROM users WHERE class_id=?) < ?`)
  .run(id,login,...password(v),JSON.stringify(fresh(id,name)),classId,classId,classId,classCapacity)
 check(result.changes===1,'这个班级已满 8 人，请选择其他班级')
}
const user=id=>db.prepare('SELECT * FROM users WHERE id=?').get(id)
function read(id){
 const s=JSON.parse(user(id).state)
 s.practice??={prompt:'',pic:''}
 s.lessonDrafts??={}
 s.lessonSubmissions??={}
 s.characters??=[{id:1,name:'主角',description:s.hero||'',ref:s.ref||''}]
 s.characterId??=1
 s.innerPages??=defaultInnerPages
 s.lastBookPage??=s.page>=0?s.page:1
 for(const page of s.pages)page.prompt??=''
 return s
}
const save=s=>db.prepare('UPDATE users SET state=? WHERE id=?').run(JSON.stringify(s),s.id)
db.exec('CREATE TABLE IF NOT EXISTS quotas(id INTEGER PRIMARY KEY, total INTEGER NOT NULL)')
db.exec(`CREATE TABLE IF NOT EXISTS page_recordings(
 student_id INTEGER NOT NULL REFERENCES users(id),
 page INTEGER NOT NULL,
 mime TEXT NOT NULL,
 audio BLOB NOT NULL,
 PRIMARY KEY(student_id,page)
)`)
const quota=id=>db.prepare('SELECT total FROM quotas WHERE id=?').get(id)?.total??100
if(process.env.CLASS_USE_LESSON_KEY==='1')process.env.IMAGE_KEY_FILE=join('..','..','绘本','绘本创作课第3课课堂投屏','.key')
const key=process.env.IMAGE_API_KEY|| (process.env.IMAGE_KEY_FILE&&existsSync(process.env.IMAGE_KEY_FILE)?readFileSync(process.env.IMAGE_KEY_FILE,'utf8').trim():'')
const busy=new Map,seen=new Map
const mode=id=>!!(id>0&&key)
function status(id){
 const s=read(id)
 return {...s,pageOrder:[0,...bodyPageIds(s),backCover],quota:quota(id),live:mode(id),pending:busy.get(id)||0,online:Date.now()-(seen.get(id)||0)<18000}
}
const check=(ok,msg='请检查输入')=>{if(!ok)throw Error(msg)}
const limit=(s,n)=>{check(typeof s==='string'&&s.length<=n);return s}
// Keep the original back cover ID so its art and generation history stay attached.
const bodyPageId=number=>number>=backCover?number+1:number
const bodyPageIds=s=>Array.from({length:s.innerPages},(_,i)=>bodyPageId(i+1))
function isBodyPage(s,page){
 return Number.isInteger(page)&&page>0&&page!==backCover&&(page>backCover?page-1:page)<=s.innerPages
}
const isBookPage=(s,page)=>page===0||page===backCover||isBodyPage(s,page)
const isWorkPage=(s,page)=>page===practicePage||page===-1||isBookPage(s,page)
function resizeBook(s,count){
 check(Number.isSafeInteger(count)&&count>=0&&count<=maxInnerPages,'请填写 0 到 '+maxInnerPages+' 的整数')
 s.innerPages=count
 const lastPageId=bodyPageId(count)
 while(s.pages.length<=lastPageId)s.pages.push(blankPage())
 if(!isBookPage(s,s.lastBookPage))s.lastBookPage=lastPageId
 if(!isWorkPage(s,s.page))s.page=lastPageId
}
function characterById(s,id){
 const character=s.characters.find(c=>c.id===id)
 check(character,'找不到这个角色')
 return character
}
function pageCharacters(s,page){
 const primary=s.characters[0]
 const ids=s.pages[page].cast?.ids??(primary.description.trim()||primary.ref?[primary.id]:[])
 return ids.map(id=>characterById(s,id))
}
function saveCast(s,page,value){
 const {mode,ids}=value??{}
 check(['single','multiple'].includes(mode)&&Array.isArray(ids)&&new Set(ids).size===ids.length)
 check(mode==='multiple'||ids.length<=1)
 for(const id of ids)characterById(s,id)
 s.pages[page].cast={mode,ids}
}
const validLesson=n=>Number.isInteger(n)&&n>=1&&n<=8
const classroom=id=>db.prepare('SELECT * FROM classes WHERE id=?').get(id)
const activeLesson=id=>classroom(user(id).class_id).active_lesson
function teacherState(id,classId){
 const current=classroom(classId)
 const classes=db.prepare(`SELECT c.id,c.name,count(u.id) AS size
  FROM classes AS c LEFT JOIN users AS u ON u.class_id=c.id GROUP BY c.id ORDER BY c.id`).all()
 const students=db.prepare('SELECT id,login FROM users WHERE class_id=? ORDER BY id').all(classId)
 return {teacher:true,login:user(id).login,classId,classes,classCapacity,activeLesson:current.active_lesson,
  students:students.map(x=>({...status(x.id),login:x.login}))}
}
function submitLesson(s,lesson,page,characterId){
 check(validLesson(lesson))
 const note=(s.lessonDrafts[lesson]||'').trim()
 const work={note,submittedAt:Date.now()}
 if(lesson===2){
  work.prompt=s.practice.prompt
  work.pic=s.practice.pic
 }
 if(lesson===3){
  const character=page===-1?characterById(s,characterId??s.characterId):s.characters.find(c=>c.ref)
  check(character?.ref,'先为要交的角色选一张三视图')
  work.pic=character.ref
  work.prompt=character.description
 }
 if(lesson===5){
  work.outline=bodyPageIds(s).map(id=>s.pages[id].text.trim())
  check(work.outline.length,'请先在「设置内页」中添加一页')
  check(work.outline.every(Boolean),'请先为每页正文各写几个词')
 }
 if(lesson===6){
  check(isBodyPage(s,page),'请打开你想交的正文页')
  const {text,pic,prompt}=s.pages[page]
  check(pic,'请先为这页选一张图')
  Object.assign(work,{page,text,pic,prompt})
 }
 if(lesson!==5)check(note,'先写下或说出这节课要交的内容')
 s.lessonSubmissions[lesson]=work
}
const mime=b=>b.subarray(0,8).toString('hex')==='89504e470d0a1a0a'?'image/png':b[0]===255&&b[1]===216?'image/jpeg':b.toString('ascii',8,12)==='WEBP'?'image/webp':''
const storyRenderError='图片已生成，但本机楷体排版失败。未扣课堂额度'
function picture(id,path){
 if(demo.includes(path))return readFileSync('public'+path)
 check(/^\/art\/[a-f0-9]{40}$/.test(path))
 return readFileSync(join(dir,id+'-'+path.slice(5)))
}
async function draw(id,prompt,images,storyLayout){
 const body={model:process.env.IMAGE_MODEL||'gpt-image-2.5-flare',size:'1024x1024',prompt}
 if(images.length)body.images=images
 const r=await fetch('https://api.yunduanzaoxiang.com/v1/images/generations',{method:'POST',redirect:'error',signal:AbortSignal.timeout(240000),headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(body)})
 check(r.ok)
 const j=await r.json(),d=j.data?.[0]
 let b
 if(d?.b64_json)b=Buffer.from(d.b64_json,'base64')
 else{
 const u=new URL(d?.url||('https://img.yunduanzaoxiang.com/'+encodeURIComponent(j.task_id)+'-0.png'))
 check((d?.url||j.task_id)&&u.protocol==='https:'&&['img.yunduanzaoxiang.com','api.yunduanzaoxiang.com'].includes(u.hostname))
 for(let i=0;i<30;i++){
 const img=await fetch(u,{signal:AbortSignal.timeout(20000),redirect:'error'})
 if(img.ok){b=Buffer.from(await img.arrayBuffer());break}
 if(d?.url)break
 await sleep(3000)
 }}
 check(b&&b.length<16000000&&mime(b))
 if(storyLayout){
  try{b=await placeStoryText(b,storyLayout)}
  catch{throw Error(storyRenderError)}
  check(mime(b)==='image/png',storyRenderError)
 }
 const name=token()
 writeFileSync(join(dir,id+'-'+name),b)
 return '/art/'+name
}
async function generate(id,{page,n,approved,characterId}){
 const s=read(id),live=mode(id)
 check(!busy.has(id),'上一幅还在画，请稍等')
 check(isWorkPage(s,page)&&[1,2,4].includes(n),'请打开要画的页面并选择张数')
 check(!live||approved===true,'请确认真实生图张数')
 check(!live||s.used+n<=quota(id),'剩余张数不够，换个数量吧')
 const hero=page===-1,practice=page===practicePage
 const editedCharacter=hero?characterById(s,characterId??s.characterId):null
 const line=(hero?editedCharacter.description:practice?s.practice.prompt:s.pages[page].prompt).trim()
 check(line,'先写下生图描述吧')
 const story=page>=0?s.pages[page].text.trim():''
 const references=[]
 const cast=page>=0?pageCharacters(s,page):[]
 const roles=cast.map(c=>{
  const appearance=c.description.trim()
  const reference=c.ref?'（参考图 '+references.push(c.ref)+'）':''
  return (c.name||'角色 '+c.id)+reference+(appearance?'：'+appearance:'')
 })
 const context=hero?'单一原创角色三视图，正面、侧面、背面，白底全身。\n':
  roles.length?'本页出场角色：\n'+roles.join('\n')+'\n按编号参考对应角色的外观，把所选角色画在同一个故事场景里。每个角色只出现一次，不要把三视图排版带到书页里。\n':''
 check(!/色情|裸体|血腥|虐杀|自杀|1[3-9]\d{9}/.test([line,editedCharacter?.name,...roles,story].join('\n')),'请用适合小朋友的故事和画面描述，不要填写联系方式')
 const artDirection=context+'画面内容：'+line+'。适合儿童，温暖水彩绘本。全图禁止对话气泡、思考气泡、漫画对话框、文字框、标签和文字底板，包括空白气泡。'
 const storyLayout=story?planStoryLayout(story):null
 const typography=storyLayout
  ? '将以下故事原文作为理解情节的背景。图片上方约 '+storyLayout.reserve+'% 的区域需要保留自然、浅色、细节简洁的背景，留给后续排版。把人物和关键动作安排在留白区下方。整张插画不要生成任何文字、标点或占位文字，也不要为文字画出面板或边框。\n【故事原文】\n'+story+'\n【原文结束】'
  : '画面中不要出现文字。'
 const prompt=artDirection+'\n'+typography
 busy.set(id,n)
 try{
 if(live&&storyLayout)await prepareStoryRenderer()
 const images=live?references.map(path=>{
  const b=picture(id,path)
  return 'data:'+mime(b)+';base64,'+b.toString('base64')
 }):[]
 const results=await Promise.allSettled(Array.from({length:n},async(_,i)=>live?draw(id,prompt,images,storyLayout):(await sleep(500),demo[hero?[6,1,2,5][i]:(Math.max(0,page)+i+Math.floor(s.history.length/2))%6])))
 const latest=read(id),good=results.filter(x=>x.status==='fulfilled')
 for(const x of good)latest.history.unshift({page,pic:x.value,line,at:Date.now(),live,...(hero?{characterId:editedCharacter.id}:{})})
 if(live)latest.used+=good.length
 else latest.history=latest.history.filter((x,i)=>x.live||i<100)
 save(latest)
 const layoutFailed=results.some(x=>x.status==='rejected'&&x.reason?.message===storyRenderError)
 check(good.length,layoutFailed?storyRenderError:'这次没画出来，请老师检查模型、密钥或网络。未扣课堂额度')
 return good.length
 }finally{busy.delete(id)}
}
const recordingLimit=12*1024*1024
function readingBook(id){
 const s=read(id)
 const recordings=new Set(db.prepare('SELECT page FROM page_recordings WHERE student_id=?').all(id).map(row=>row.page))
 return {title:s.title,name:s.name,pages:[0,...bodyPageIds(s),backCover].map(page=>({
  page,text:s.pages[page].text,pic:s.pages[page].pic,recorded:recordings.has(page),kind:page===0?'cover':page===backCover?'back':'inner'
 }))}
}
function recordingType(b){
 if(b.subarray(0,4).toString('hex')==='1a45dfa3')return 'audio/webm'
 if(b.toString('ascii',0,4)==='OggS')return 'audio/ogg'
 if(b.toString('ascii',4,8)==='ftyp')return 'audio/mp4'
 if(b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WAVE')return 'audio/wav'
 return ''
}
async function readRecording(req){
 const chunks=[]
 let size=0,tooLarge=false
 for await(const chunk of req){
  size+=chunk.length
  if(size>recordingLimit)tooLarge=true
  if(!tooLarge)chunks.push(chunk)
 }
 check(!tooLarge,'这段录音太长，请录短一点再保存')
 const audio=Buffer.concat(chunks)
 const audioType=recordingType(audio)
 const declared=req.headers['content-type']?.split(';')[0].trim()
 check(audio.length>48&&audioType&&audioType===declared,'没有收到可播放的录音，请重录')
 return {audio,audioType}
}
const types={html:'text/html; charset=utf-8',css:'text/css',js:'text/javascript',png:'image/png',mp3:'audio/mpeg'}
const server=createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 res.setHeader('Referrer-Policy','no-referrer')
 res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' blob:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'")
 res.setHeader('X-Content-Type-Options','nosniff')
 const send=(obj,code=200)=>{res.writeHead(code,{'Content-Type':'application/json'});res.end(JSON.stringify(obj))}
 try{
 const url=new URL(req.url,'http://localhost').pathname
 if(url==='/reader'){res.writeHead(302,{Location:'/reader/'});return res.end()}
 if(['/', '/teacher','/student','/index.html'].includes(url)){res.writeHead(302,{Location:url==='/teacher'?'/teacher/':'/student/'});return res.end()}
 const portal=url.split('/')[1],teacher=portal==='teacher',reader=portal==='reader'
 if(url==='/teacher/'||url==='/student/'||url==='/reader/'){
 res.setHeader('Content-Type',types.html);return res.end(readFileSync('public/'+portal+'.html'))}
 if(['/app.js','/style.css','/reader.js','/reader.css','/page-turn.mp3',...demo].includes(url)){
 res.setHeader('Content-Type',types[url.split('.').pop()]);return res.end(readFileSync('public'+url))}
 if(!teacher&&!reader&&portal!=='student')return send({error:'请打开对应入口'},404)
 const path=url.slice(portal.length+1)
 const audioPage=reader?path.match(/^\/audio\/([0-9]+)$/):null
 let v={}
 if(req.method==='POST'&&!audioPage){
 let raw=''
 req.setEncoding('utf8')
 for await(const chunk of req){raw+=chunk;check(raw.length<8000)}
 v=JSON.parse(raw)
 const local=['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)&&!req.headers['x-forwarded-for']&&/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host)
 if(path==='/info')return send({setup:teacher&&!user(-1)&&local,portal,version:10,configured:!!key})
 if(path==='/setup'||path==='/login'){
 const ip=req.socket.remoteAddress,now=Date.now(),list=(attempts.get(ip)||[]).filter(t=>now-t<60000)
 check(list.length<12,'尝试过多，请稍后再试')
 list.push(now);attempts.set(ip,list)
 if(path==='/setup'){check(teacher&&local&&!user(-1),'教师端已初始化或不在本机');create(v,true)}
 const u=db.prepare('SELECT * FROM users WHERE login=?').get(credentials(v))
 const hash=scryptSync(limit(v.password,128),u?.salt||'unused',64)
 check(u&&timingSafeEqual(hash,u.digest),'账号或密码不正确')
 check(teacher===(u.id===-1),teacher?'请使用教师账号登录管理端':'请使用学生账号登录创作端')
 attempts.delete(ip)
 const k=token()
 sessions.set(k,{id:u.id,portal,expires:now+12*3600000})
 return send({key:k})
 }}
 const k=req.headers.authorization?.slice(7),session=sessions.get(k)
 if(!session||session.expires<Date.now()){sessions.delete(k);return send({error:'请重新登录'},401)}
 const id=session.id
 if(session.portal!==portal||teacher!==(id===-1))return send({error:"账号不属于此入口"},403)
 if(path==='/logout'){sessions.delete(k);if(!reader)seen.delete(id);return send({})}
 if(path.startsWith('/art/')){
 const owner=id===-1?Number(req.headers['x-student']):id
 check(Number.isInteger(owner)&&owner>0)
 const b=picture(owner,path);res.setHeader('Content-Type',mime(b));return res.end(b)}
 if(reader){
  if(path==='/state'&&req.method==='POST')return send(readingBook(id))
  if(!audioPage)return send({error:'此操作不属于绘本阅读页'},404)
  const page=Number(audioPage[1])
  check(isBookPage(read(id),page),'这页不在当前绘本里')
  if(req.method==='GET'){
   const rec=db.prepare('SELECT mime,audio FROM page_recordings WHERE student_id=? AND page=?').get(id,page)
   if(!rec)return send({error:'这页还没有录音'},404)
   res.setHeader('Content-Type',rec.mime)
   return res.end(rec.audio)
  }
  if(req.method!=='POST')return send({error:'请使用阅读页操作'},405)
  const {audio,audioType}=await readRecording(req)
  if(sessions.get(k)!==session||session.expires<Date.now())return send({error:'请重新登录'},401)
  check(isBookPage(read(id),page),'这页已收起，恢复页数后再保存录音')
  db.prepare(`INSERT INTO page_recordings VALUES(?,?,?,?)
   ON CONFLICT(student_id,page) DO UPDATE SET mime=excluded.mime,audio=excluded.audio`).run(id,page,audioType,audio)
  return send({recorded:true})
 }
 check(req.method==='POST')
 if(id===-1){
 if(path==='/create-class'){
  const name=limit(v.name,32).trim()
  check(name,'请填写班级名称')
  const result=db.prepare('INSERT INTO classes(name) VALUES(?) ON CONFLICT(name) DO NOTHING').run(name)
  check(result.changes===1,'这个班级名称已被使用')
  return send(teacherState(id,Number(result.lastInsertRowid)))
 }
 const classId=v.classId??1
 check(Number.isSafeInteger(classId)&&classroom(classId),'找不到这个班级')
 if(path==='/create')create(v,false,classId)
 else if(path==='/lesson'){
  check(validLesson(v.lesson))
  db.prepare('UPDATE classes SET active_lesson=? WHERE id=?').run(v.lesson,classId)
 }
 else if(path==='/quota'){
 check(Number.isInteger(v.id)&&user(v.id)?.class_id===classId&&!busy.has(v.id),'学生不在当前班级或仍在画画')
 check(Number.isInteger(v.total)&&v.total>=read(v.id).used&&v.total<=10000,'总额度需为整数且不能低于已用张数')
 db.prepare('INSERT OR REPLACE INTO quotas VALUES(?,?)').run(v.id,v.total)
 }else if(path==='/reset'){
 check(Number.isInteger(v.id)&&user(v.id)?.class_id===classId,'学生不在当前班级')
 db.prepare('UPDATE users SET salt=?,digest=? WHERE id=?').run(...password(v),v.id)
 for(const [key,item] of sessions)if(item.id===v.id)sessions.delete(key)
 seen.delete(v.id)
 }else check(path==='/state')
 return send(teacherState(id,classId))}
 seen.set(id,Date.now())
 if(path==='/ping'){
  const s=read(id)
  return send({pending:busy.get(id)||0,quota:quota(id),used:s.used,innerPages:s.innerPages,activeLesson:activeLesson(id)})
 }
 if(path==='/draw'){const count=await generate(id,v);return send({count,...status(id)})}
 const s=read(id)
 if(path==='/edit'){
 const {page,field,value}=v
 check(isWorkPage(s,page),'请打开要编辑的书页')
 if(field==='page'){
  s.page=page
  if(page>=0)s.lastBookPage=page
 }
 else if(field==='activeCharacter'){
  s.characterId=characterById(s,value).id
  s.page=-1
 }
 else if(field==='help')s.help=!!value
 else if(['name','title'].includes(field))s[field]=limit(value,{name:15,title:36}[field])
 else if(field==='hero'||field==='characterName'){
  const character=characterById(s,v.characterId??s.characterId)
  if(field==='characterName')character.name=limit(value,24)
  else{
   character.description=limit(value,160)
   if(character.id===1)s.hero=value
  }
 }
 else if(field==='cast'&&page>=0)saveCast(s,page,value)
 else if(field==='text'&&page>=0)s.pages[page].text=limit(value,300)
 else if(field==='prompt'&&page>=0)s.pages[page].prompt=limit(value,300)
 else if(field==='prompt'&&page===practicePage)s.practice.prompt=limit(value,300)
 else if(field==='lessonDraft'){
  check(validLesson(v.lesson))
  s.lessonDrafts[v.lesson]=limit(value,600)
 }
 else if(field==='pic'){
 const character=page===-1?characterById(s,v.characterId??s.characterId):null
 check(!value||s.history.some(h=>h.pic===value&&h.page===page&&(!mode(id)||h.live)&&(!character||(h.characterId??1)===character.id)))
 if(character){
  character.ref=value
  if(character.id===1)s.ref=value
 }
 else if(page===practicePage)s.practice.pic=value
 else s.pages[page].pic=value
 }else check(false)
 save(s)
 }else if(path==='/resize-book'){
  resizeBook(s,v.innerPages)
  save(s)
 }else if(path==='/create-character'){
  const characterId=s.characters.at(-1).id+1
  s.characters.push({id:characterId,name:'角色 '+characterId,description:'',ref:''})
  s.characterId=characterId
  s.page=-1
  save(s)
 }else if(path==='/submit-lesson'){
  submitLesson(s,v.lesson,v.page,v.characterId)
  save(s)
 }else check(path==='/state')
 send({...status(id),activeLesson:activeLesson(id)})
 }catch(e){send({error:/^[\u4e00-\u9fff]/.test(e.message)?e.message:'操作失败，请检查连接并重试'},400)}
})
server.listen(port,process.env.CLASS_HOST||'127.0.0.1',()=>{
 const base='http://127.0.0.1:'+server.address().port+'/'
 console.log(base)
 if(process.env.OPEN_CLASS==='1')import('node:child_process').then(({spawn})=>spawn('explorer.exe',[base],{windowsHide:true}))
})






import {createServer} from 'node:http'
import {renderSharedBook} from './shared-book.mjs'
import {readFileSync,existsSync,mkdirSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {randomBytes,randomInt,scryptSync,timingSafeEqual,createHash} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {join,resolve} from 'node:path'
import {setTimeout as sleep} from 'node:timers/promises'
import {placeStoryText,planStoryLayout,prepareStoryRenderer} from './story-layout.mjs'
import {characterDirection,bookImageRequest,bookStyleDirection,bookStyleReferenceLabel,bookBodyFontReferenceLabel,rolePriorityDirection,heroReferenceLabel} from './image-prompts.mjs'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const frontendDir=fileURLToPath(new URL('../frontend/',import.meta.url))
const publicPath=path=>join(frontendDir,path.replace(/^\/+/,''))
const dir=resolve(process.env.CLASS_DATA||'../data'), port=Number(process.env.PORT||8790)
const classHost=process.env.CLASS_HOST||'127.0.0.1'
const localPreviewEnabled=process.env.CLASS_LOCAL_PREVIEW==='1'&&classHost==='127.0.0.1'
function localRequest(req){
 return ['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)&&!req.headers['x-forwarded-for']&&!req.headers['x-forwarded-host']&&!req.headers.forwarded&&!req.headers['x-real-ip']&&/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host||'')
}
function previewRequest(req){
 return localPreviewEnabled&&localRequest(req)&&(!req.headers.origin||req.headers.origin==='http://'+req.headers.host)&&(!req.headers['sec-fetch-site']||['same-origin','none'].includes(req.headers['sec-fetch-site']))
}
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
 for(const [name,definition] of [['active_step','INTEGER NOT NULL DEFAULT 1'],['practice_open','INTEGER NOT NULL DEFAULT 0'],['generation_open','INTEGER NOT NULL DEFAULT 0'],['task_override',"TEXT NOT NULL DEFAULT ''"],['example_text',"TEXT NOT NULL DEFAULT ''"],['book_format',"TEXT NOT NULL DEFAULT 'square'"]]){
  if(!db.prepare('PRAGMA table_info(classes)').all().some(c=>c.name===name))db.exec('ALTER TABLE classes ADD COLUMN '+name+' '+definition)
 }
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
db.exec(`CREATE TABLE IF NOT EXISTS lesson_steps(
 class_id INTEGER NOT NULL,lesson INTEGER NOT NULL,step INTEGER NOT NULL,content TEXT NOT NULL,
 PRIMARY KEY(class_id,lesson,step)
);
CREATE TABLE IF NOT EXISTS classroom_materials(
 id TEXT PRIMARY KEY,class_id INTEGER NOT NULL,owner INTEGER NOT NULL,label TEXT NOT NULL,mime TEXT NOT NULL,bytes BLOB NOT NULL
)`)
const token=()=>randomBytes(20).toString('hex')
const demo=['break3','preview3','rabbitcard','cover2','ending2','cover3','threerview'].map(x=>'/'+x+'.png')
// Curated samples are separate from legacy demo assets, so a character reference never becomes a story page.
const curatedDemo={hero:'/demo-hero.jpg',scenes:['/demo-scene-1.jpg','/demo-scene-2.jpg']}
const curatedPaths=[curatedDemo.hero,...curatedDemo.scenes]
const sampleArt=(name,fallback)=>existsSync(publicPath(name))?name:fallback
const practicePage=-2
const backCover=11,defaultInnerPages=10,maxInnerPages=1000,maxClassBookPages=24
const bookFormats={square:[1,1],a4portrait:[210,297],a4landscape:[297,210],landscape43:[4,3],landscape169:[16,9]}
const normalizedBookFormat=value=>Object.hasOwn(bookFormats,value)?value:'square'
const blankPage=()=>({text:'',pic:'',prompt:''})
const fixedStoryPages=11
const fixedBook=s=>s.bookSchema===16
const specialKinds=['endpaper','title','dedication','back']
const fresh=(id,name)=>{
 const s={id,name,title:'我的第一本书',hero:'',ref:'',page:0,used:0,help:false,history:[],innerPages:6,bodyOrder:[1,2,3,4,5,6],pages:Array.from({length:defaultInnerPages+2},blankPage)}
 return id>0?initializeFixedBook(s):s
}
// Stable body IDs retain the historical back cover ID (11); append the special page IDs.
function initializeFixedBook(s){
 s.bookSchema=16;s.storyIdea='';s.innerPages=fixedStoryPages
 s.bodyOrder=Array.from({length:fixedStoryPages},(_,i)=>bodyPageId(i+1))
 while(s.pages.length<=Math.max(...s.bodyOrder))s.pages.push(blankPage())
 const specialPageIds={}
 for(const k of ['endpaper','title','dedication']){specialPageIds[k]=s.pages.length;s.pages.push(blankPage())}
 s.specialPageIds=specialPageIds;s.pageKinds={0:'cover',[backCover]:'back'}
 for(const i of s.bodyOrder){s.pageKinds[i]='inner';s.pages[i].outline={text:'',prompt:'',shot:''};s.pages[i].shot=''}
 for(const [k,i] of Object.entries(specialPageIds))s.pageKinds[i]=k
 for(const [i,k] of Object.entries(s.pageKinds)){
  const p=s.pages[i];p.kind=k
  if(specialKinds.includes(k)){
   p.template=k==='endpaper'?{color:'#F7F1DF'}:k==='title'?{penName:s.name,age:'',dream:'',inspiration:''}:k==='dedication'?{message:''}:{synopsis:''}
   p.templatePics=[];p.templatePic='';p.layout='pure'
  }
 }
 s.archivedPageIds=[];s.lastBookPage=0
 if(s.page>=0)s.page=0
 return s
}
function blankLegacyBook(s){
 // Never migrate a manually edited structure, any old book media or submission/recording/share.
 if(s.id<=0||s.bookSchema!==undefined||s.title!=='我的第一本书'||s.bookStyle||s.storyIdea)return false
 if(s.innerPages!==6||JSON.stringify(s.bodyOrder)!=='[1,2,3,4,5,6]'||s.pages.length!==defaultInnerPages+2||JSON.stringify(s.archivedPageIds)!=='[7,8,9,10]')return false
 if(s.pages.some(p=>Object.entries(p).some(([key,value])=>!['text','pic','prompt'].includes(key)||!!value)))return false
 if(s.history?.some(h=>h.page>=0)||[5,6,7].some(i=>s.lessonSubmissions?.[i])||Object.values(s.stepWork||{}).some(w=>w?.submitted?.book))return false
 if(db.prepare('SELECT 1 FROM page_recordings WHERE student_id=? LIMIT 1').get(s.id))return false
 if(db.prepare('SELECT 1 FROM shared_books WHERE student_id=? LIMIT 1').get(s.id))return false
 return true
}
// Preview sessions are ephemeral; formal sessions persist only a token hash.
const sessions=new Map(), attempts=new Map(), passwordAttempts=new Map()
db.exec('CREATE TABLE IF NOT EXISTS auth_sessions(token_hash TEXT PRIMARY KEY,user_id INTEGER NOT NULL,portal TEXT NOT NULL,expires INTEGER NOT NULL); CREATE INDEX IF NOT EXISTS auth_sessions_user ON auth_sessions(user_id); CREATE INDEX IF NOT EXISTS auth_sessions_expiry ON auth_sessions(expires)')
const sessionHash=k=>createHash('sha256').update(k).digest('hex')
const validSessionKey=k=>typeof k==='string'&&/^[a-f0-9]{40}$/.test(k)
const cookieName=portal=>'aidriver_'+portal+'_session'
const cookieKey=(req,portal)=>{const name=cookieName(portal);for(const part of String(req.headers.cookie||'').split(';')){const [key,value]=part.trim().split('=');if(key===name&&validSessionKey(value))return value}return null}
const requestKey=(req,portal)=>{const match=/^Bearer ([a-f0-9]{40})$/.exec(req.headers.authorization||'');return match?match[1]:cookieKey(req,portal)}
function setSessionCookie(req,res,portal,k,seconds){
 const secure=!localRequest(req)||process.env.CLASS_COOKIE_SECURE==='1'
 res.setHeader('Set-Cookie',cookieName(portal)+'='+k+'; Path=/'+portal+'/; Max-Age='+seconds+'; HttpOnly; SameSite=Strict'+(secure?'; Secure':''))
}
function getSession(k){
 if(!validSessionKey(k))return null
 const preview=sessions.get(k);if(preview){if(preview.expires<=Date.now()){sessions.delete(k);return null}return preview}
 const row=db.prepare('SELECT user_id AS id,portal,expires FROM auth_sessions WHERE token_hash=?').get(sessionHash(k))
 if(!row)return null
 if(row.expires<=Date.now()){db.prepare('DELETE FROM auth_sessions WHERE token_hash=?').run(sessionHash(k));return null}
 return row
}
function revokeSession(k){if(validSessionKey(k)){sessions.delete(k);db.prepare('DELETE FROM auth_sessions WHERE token_hash=?').run(sessionHash(k))}}
function revokeUserSessions(id){
 db.prepare('DELETE FROM auth_sessions WHERE user_id=?').run(id)
 for(const [k,s] of sessions)if(s.id===id)sessions.delete(k)
 seen.delete(id)
}
function makeFormalSession(req,res,id,portal){
 const old=cookieKey(req,portal);if(old)revokeSession(old)
 db.prepare('DELETE FROM auth_sessions WHERE expires<=?').run(Date.now())
 const seconds=(portal==='teacher'?7:30)*86400,k=token(),expires=Date.now()+seconds*1000
 db.prepare('INSERT INTO auth_sessions(token_hash,user_id,portal,expires) VALUES(?,?,?,?)').run(sessionHash(k),id,portal,expires)
 setSessionCookie(req,res,portal,k,seconds)
 return {key:k,expires}
}
function sameOriginPost(req){
 if(req.method!=='POST')return true
 const site=req.headers['sec-fetch-site'];if(site&&!['same-origin','none'].includes(site))return false
 const origin=req.headers.origin;if(!origin)return true
 try{const u=new URL(origin);return ['http:','https:'].includes(u.protocol)&&u.host===req.headers.host}catch{return false}
}
function shortStudentLogin(){
 for(let attempt=0;attempt<50;attempt++){
  const login=String(randomInt(100000,1000000))
  if(!db.prepare('SELECT id FROM users WHERE login=?').get(login))return login
 }
 throw Error('暂时无法分配账号，请重试')
}
function generatedPassword(){const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';return Array.from({length:12},()=>alphabet[randomInt(alphabet.length)]).join('')}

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
 return id
}
const user=id=>db.prepare('SELECT * FROM users WHERE id=?').get(id)
function read(id){
 const s=JSON.parse(user(id).state)
 s.practice??={prompt:'',pic:''}
 s.lessonDrafts??={}
 s.lessonSubmissions??={}
 s.stepWork??={}
 s.characters??=[{id:1,name:'主角',description:s.hero||'',ref:s.ref||''}]
 s.characterId??=1
 s.innerPages??=defaultInnerPages
 s.bookStyle??=''
 // Migrate old positional books without changing any original page ID, image or recording.
 s.bodyOrder??=Array.from({length:s.innerPages},(_,i)=>bodyPageId(i+1))
 for(const page of s.bodyOrder)while(s.pages.length<=page)s.pages.push(blankPage())
 s.archivedPageIds??=s.pages.map((_,i)=>i).filter(i=>i>0&&i!==backCover&&!s.bodyOrder.includes(i))
 s.innerPages=s.bodyOrder.length
 s.lastBookPage??=s.page>=0?s.page:1
 for(const page of s.pages)page.prompt??=''
 if(blankLegacyBook(s)){initializeFixedBook(s);save(s)}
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
db.exec(`CREATE TABLE IF NOT EXISTS teacher_feedback(
 student_id INTEGER NOT NULL REFERENCES users(id),
 class_id INTEGER NOT NULL REFERENCES classes(id),
 lesson INTEGER NOT NULL,
 step_id INTEGER NOT NULL,
 page INTEGER,
 text TEXT NOT NULL,
 at INTEGER NOT NULL,
 PRIMARY KEY(student_id,class_id,lesson,step_id)
)`)
// Certificates are independent of autosaved student drafts, and survive login and server restarts.
db.exec('CREATE TABLE IF NOT EXISTS student_certificates(student_id INTEGER NOT NULL REFERENCES users(id), class_id INTEGER NOT NULL REFERENCES classes(id), name TEXT NOT NULL, issued_at INTEGER NOT NULL, PRIMARY KEY(student_id,class_id))')
function certificateFor(id){
 const c=user(id)
 if(!c||id<=0)return null
 return db.prepare('SELECT name,issued_at AS issuedAt FROM student_certificates WHERE student_id=? AND class_id=?').get(id,c.class_id)||null
}
const quota=id=>db.prepare('SELECT total FROM quotas WHERE id=?').get(id)?.total??100
// Credentials are configured explicitly via IMAGE_API_KEY or IMAGE_KEY_FILE.
const key=process.env.IMAGE_API_KEY|| (process.env.IMAGE_KEY_FILE&&existsSync(process.env.IMAGE_KEY_FILE)?readFileSync(process.env.IMAGE_KEY_FILE,'utf8').trim():'')
const busy=new Map,seen=new Map,bookBusy=new Map
let bookJobRevision=0
const slotBusy=new Map
const pendingSlots=id=>[...(slotBusy.get(id)||[])]
function slotJobStart(id,k){const jobs=slotBusy.get(id)||new Set;jobs.add(k);slotBusy.set(id,jobs);busy.set(id,jobs.size);bookJobRevision++}
function slotJobEnd(id,k){const jobs=slotBusy.get(id);if(!jobs)return;jobs.delete(k);if(jobs.size)busy.set(id,jobs.size);else{slotBusy.delete(id);busy.delete(id)}bookJobRevision++}

const pendingPages=id=>[...(bookBusy.get(id)||[])]
const pendingBookPage=(id,page)=>!!bookBusy.get(id)?.has(page)
function startBookJob(id,page){const pages=bookBusy.get(id)||new Set();pages.add(page);bookBusy.set(id,pages);busy.set(id,pages.size);bookJobRevision++}
function endBookJob(id,page){const pages=bookBusy.get(id);if(!pages)return;pages.delete(page);if(pages.size)busy.set(id,pages.size);else{bookBusy.delete(id);busy.delete(id)}bookJobRevision++}
const styleRefPath='' // student chooses artwork style; typography remains fixed
const styleRefBytes=styleRefPath?readFileSync(resolve(styleRefPath)):null
if(styleRefBytes&&(!styleRefBytes.length||styleRefBytes.length>8000000||!['89504e470d0a1a0a','ffd8'].some(sig=>styleRefBytes.subarray(0,8).toString('hex').startsWith(sig))&&styleRefBytes.toString('ascii',8,12)!=='WEBP'))throw Error('固定绘本画风参考图无效')
const bodyFontRefPath=process.env.BOOK_BODY_FONT_REFERENCE||fileURLToPath(new URL('./assets/book-body-font-reference.png',import.meta.url))
const bodyFontRefBytes=bodyFontRefPath?readFileSync(resolve(bodyFontRefPath)):null
if(bodyFontRefBytes&&(!bodyFontRefBytes.length||bodyFontRefBytes.length>8000000||!['89504e470d0a1a0a','ffd8'].some(sig=>bodyFontRefBytes.subarray(0,8).toString('hex').startsWith(sig))&&bodyFontRefBytes.toString('ascii',8,12)!=='WEBP'))throw Error('固定绘本内页字体参考图无效')
const classImageRefLimit=6
const bodyReferenceLimit=classImageRefLimit-Number(!!bodyFontRefBytes)
const bodyBookPage=page=>page!==0&&page!==backCover
const bookReferenceLimit=page=>bodyBookPage(page)?bodyReferenceLimit:classImageRefLimit
function addBookStyle(rows,heroFirst=false){if(styleRefBytes)rows.splice(heroFirst?1:0,0,{mime:mime(styleRefBytes),bytes:styleRefBytes,label:bookStyleReferenceLabel});return rows}
const mode=id=>!!(id>0&&key)
function status(id){
 const s=read(id)
 if(id>0&&bookKinds.includes(activeStep(classroom(user(id).class_id)).kind))for(const i of bodyPageIds(s))inheritBookDescription(s,i)
 return {...s,certificate:certificateFor(id),login:user(id).login,...assignmentStatus(s),pageOrder:bookPageIds(s),outlineProgress:bookProgress(s,'outline'),bookProgress:bookProgress(s,'book'),bookFormat:normalizedBookFormat(classroom(user(id).class_id)?.book_format),recordedPageIds:db.prepare('SELECT page FROM page_recordings WHERE student_id=?').all(id).map(r=>r.page),quota:quota(id),live:mode(id),pending:busy.get(id)||0,pendingPages:pendingPages(id),pendingSlots:pendingSlots(id),bookJobRevision,styleLocked:!!styleRefBytes,referenceLimit:classImageRefLimit,bodyFontLocked:!!bodyFontRefBytes,bodyReferenceLimit,online:Date.now()-(seen.get(id)||0)<18000}
}
const check=(ok,msg='请检查输入')=>{if(!ok)throw Error(msg)}
const limit=(s,n)=>{check(typeof s==='string'&&s.length<=n);return s}
// Optional compare-and-set baseline for autosaves: only explicitly provided editable fields participate.
function assertExpected(v,current,fields){
 if(v.expected===undefined)return
 check(v.expected&&typeof v.expected==='object'&&!Array.isArray(v.expected),'保存校验失败，请刷新后重试')
 for(const field of Object.keys(v.expected)){
  check(fields.includes(field),'保存校验失败，请刷新后重试')
  check(JSON.stringify(v.expected[field])===JSON.stringify(current[field]),'其他窗口的修改已保存，请刷新后重试')
 }
}
// Guarded partial saves must not replace unrelated fields with stale client values.
function mergeExpected(v,current,fields){
 assertExpected(v,current,fields)
 if(v.expected===undefined)return v
 const merged={...v}
 for(const field of fields)if(!Object.hasOwn(v.expected,field))merged[field]=current[field]
 return merged
}
// Keep the original back cover ID so its art and generation history stay attached.
const bodyPageId=number=>number>=backCover?number+1:number
const bodyPageIds=s=>s.bodyOrder??Array.from({length:s.innerPages},(_,i)=>bodyPageId(i+1))
function isBodyPage(s,page){return Number.isSafeInteger(page)&&bodyPageIds(s).includes(page)}
const isBookPage=(s,page)=>Number.isSafeInteger(page)&&bookPageIds(s).includes(page)
const isWorkPage=(s,page)=>page===practicePage||page===-1||isBookPage(s,page)
function nextBodyPage(s){
 // IDs are never recycled: recording/media references remain bound to their original page.
 const id=Math.max(backCover+1,s.pages.length)
 while(s.pages.length<=id)s.pages.push(blankPage())
 return id
}
function stabilizeBook(s,preferred){
 s.innerPages=s.bodyOrder.length
 const fallback=isBookPage(s,preferred)?preferred:s.bodyOrder.at(-1)??0
 if(!isBookPage(s,s.lastBookPage))s.lastBookPage=fallback
 if(!isWorkPage(s,s.page))s.page=fallback
}
function resizeBook(s,count){
 if(fixedBook(s)){check(count===fixedStoryPages,'16页绘本的11页正文已固定，不能修改页数');return}
 check(Number.isSafeInteger(count)&&count>=0&&count<=maxInnerPages,'请填写 0 到 '+maxInnerPages+' 的整数')
 if(count<s.bodyOrder.length){const removed=s.bodyOrder.splice(count);s.archivedPageIds=[...removed,...s.archivedPageIds]}
 while(s.bodyOrder.length<count)s.bodyOrder.push(s.archivedPageIds.length?s.archivedPageIds.shift():nextBodyPage(s))
 stabilizeBook(s)
}
function editBookStructure(s,v){
 check(!fixedBook(s),'16页绘本的书页结构已固定，不能调整页序')
 const list=s.bodyOrder,op=v.operation
 check(['add','remove','move','restore'].includes(op),'无效的书页操作')
 if(op==='add'||op==='restore'){
  check(list.length<maxClassBookPages,'当前最多支持 24 页正文')
  check(isBookPage(s,v.after),'找不到插入位置')
  const index=v.after===0?0:v.after===backCover?list.length:list.indexOf(v.after)+1
  let page
  if(op==='restore'){
   const archiveIndex=s.archivedPageIds.indexOf(v.page)
   check(archiveIndex>=0,'找不到收起的书页')
   page=s.archivedPageIds.splice(archiveIndex,1)[0]
  }else page=nextBodyPage(s)
  list.splice(index,0,page);stabilizeBook(s,page);s.page=page;s.lastBookPage=page;return
 }
 const index=list.indexOf(v.page)
 check(index>=0,'封面和封底必须保留，只能编辑正文')
 if(op==='remove'){
  check(list.length>1,'至少保留 1 页正文')
  list.splice(index,1);s.archivedPageIds.unshift(v.page)
  const next=list[index]??list.at(-1)??0
  stabilizeBook(s,next);s.page=next;s.lastBookPage=next;return
 }
 check(v.direction===-1||v.direction===1,'无效的排序方向')
 const destination=index+v.direction
 check(destination>=0&&destination<list.length,'已经在最前或最后一页')
 ;[list[index],list[destination]]=[list[destination],list[index]]
 stabilizeBook(s,v.page);s.page=v.page;s.lastBookPage=v.page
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
const drawKinds=['image','character','book']
const bookKinds=['outline','book']
const lessonKinds=['character','image','image','image','image','outline','book','read']
const lessonTemplates=JSON.parse(readFileSync(fileURLToPath(new URL('../curriculum/lesson-templates.json',import.meta.url)),'utf8')).lessons
const templateStep=lesson=>structuredClone(lessonTemplates.find(l=>l.id===lesson)?.steps[0]||{id:1,title:'课堂任务',kind:lessonKinds[lesson-1],task:'',example:'',examples:[],refs:[],slots:[],teaching:[]})
const slotsOf=step=>Array.isArray(step.slots)&&['image','character'].includes(step.kind)?step.slots:[]
const slotKey=(lesson,step,slot)=>workKey(lesson,step)+(slot?':slot:'+slot:'')
function slotOf(step,v){const slots=slotsOf(step);if(!slots.length)return null;const sl=slots.find(x=>x.id===(v.slot??slots[0].id));check(sl,'找不到这个创作位');return sl}
const slotMode=(step,slot)=>step.kind==='character'&&slot?.id===2?'image':step.kind
function validSlots(slots){check(Array.isArray(slots)&&slots.length<=8,'创作位最多8个');return slots.map((s,i)=>{check(Number.isInteger(s.id)&&s.id>0&&slots.findIndex(x=>x.id===s.id)===i,'创作位编号无效');return {id:s.id,label:limit(s.label,40).trim()||'作品 '+(i+1),hint:limit(s.hint||'',400)}})}
function validTeaching(rows){check(Array.isArray(rows)&&rows.length<=40,'课件最多40个教学条目');return rows.map((r,i)=>({page:i+1,title:limit(r.title||'',120),time:limit(r.time||'',60),content:limit(r.content||'',4000),notes:limit(r.notes||'',5000)}))}

const defaultStep=(c,lesson)=>templateStep(lesson)
function lessonSteps(c,lesson=c.active_lesson){
 const rows=db.prepare('SELECT step,content FROM lesson_steps WHERE class_id=? AND lesson=? ORDER BY step').all(c.id,lesson)
 if(!rows.length)return [defaultStep(c,lesson)]
 return rows.map(r=>{
  const saved=JSON.parse(r.content)
  if(lesson===1&&r.step===1&&saved.title==='课堂任务'&&saved.task==='给星球起个名字，说说它长什么样，哪里最特别。')return defaultStep(c,lesson)
  return {...saved,id:r.step,slots:saved.slots??[],teaching:saved.teaching??[]}
 })
}
const activeStep=c=>lessonSteps(c).find(x=>x.id===c.active_step)??lessonSteps(c)[0]
const classroomFields=c=>({bookFormat:normalizedBookFormat(c.book_format),activeLesson:c.active_lesson,practiceOpen:!!c.practice_open,generationOpen:!!c.practice_open&&drawKinds.includes(activeStep(c).kind),taskOverride:c.task_override,exampleText:c.example_text,step:stepView(c)})
const workKey=(lesson,step)=>lesson+':'+step
function material(path,id,classId){
 check(typeof path==='string'&&/^\/material\/[a-f0-9]{40}$/.test(path),'参考图无效')
 const row=db.prepare('SELECT * FROM classroom_materials WHERE id=?').get(path.slice(10))
 check(row&&row.class_id===classId&&(row.owner===-1||row.owner===id||id===-1),'无权访问这张参考图')
 return row
}
function referenceRow(path,id,classId){
 if(id>0&&typeof path==='string'&&/^\/art\/[a-f0-9]{40}$/.test(path)){const b=picture(id,path);return {owner:id,mime:mime(b),bytes:b,label:'学生自己的已保存作品，仅参考本次描述需要的内容'}}
 return material(path,id,classId)
}
function validateRefs(paths,id,classId,max=6){
 check(Array.isArray(paths)&&paths.length<=max&&new Set(paths).size===paths.length,'参考图数量不正确')
 for(const path of paths)referenceRow(path,id,classId)
 return paths
}
function putMaterial(id,classId,v){
 const label=limit(v.label??'参考图',24).trim()||'参考图'
 check(typeof v.data==='string'&&v.data.length<=2800000&&/^[A-Za-z0-9+/]+={0,2}$/.test(v.data),'请上传 JPG、PNG 或 WebP 图片')
 const b=Buffer.from(v.data,'base64'),type=mime(b)
 check(b.length>32&&b.length<=2000000&&type,'图片无效或超过 2 MB')
 const asset=token()
 db.prepare('INSERT INTO classroom_materials VALUES(?,?,?,?,?,?)').run(asset,classId,id,label,type,b)
 return {path:'/material/'+asset,label}
}
function materialLabel(path){return db.prepare('SELECT label FROM classroom_materials WHERE id=?').get(path.slice(10))?.label||'参考图'}
function stepView(c){
 const step=activeStep(c)
 const {teaching,...visible}=step;return {...visible,referenceLabels:Object.fromEntries(step.refs.map(p=>[p,materialLabel(p)]))}
}
function getStepWork(s,room,v=null){
 const sl=v?slotOf(room.step,v):null,k=slotKey(room.activeLesson,room.step.id,sl?.id)
 const useHero=!!s.characters[0].ref&&slotMode(room.step,sl)==='image'
 return s.stepWork[k]??={prompt:'',refs:[...room.step.refs],useHero,history:[],selected:'',submitted:null}
}
function updateStepWork(s,room,v){
 check(v.lesson===room.activeLesson&&v.stepId===room.step.id,'课堂环节已切换，请完成当前任务')
 const sl=slotOf(room.step,v),w=getStepWork(s,room,v)
 w.refs??=[...room.step.refs];w.useHero??=false;w.selected??='';w.history??=[];w.prompt??=''
 v=mergeExpected(v,w,['prompt','refs','useHero','selected'])
 w.prompt=limit(v.prompt,600)
 w.refs=validateRefs(v.refs,s.id,user(s.id).class_id)
 w.useHero=slotMode(room.step,sl)==='image'&&!!v.useHero&&!!s.characters[0].ref
 check(w.refs.length+Number(w.useHero)<=6,'主角和其他参考图合计最多 6 张')
 if(v.selected!==undefined){check(!v.selected||w.history.some(x=>x.id===v.selected),'请选择本环节生成的图片');w.selected=v.selected}
 return w
}
async function generateStep(id,room,v){
 check(['image','character'].includes(room.step.kind)&&room.generationOpen,'老师还没有开放生图')
 const sl=slotOf(room.step,v),k=slotKey(room.activeLesson,room.step.id,sl?.id),kind=slotMode(room.step,sl)
 check((!busy.has(id)||slotBusy.has(id))&&!pendingSlots(id).includes(k),'这张作品正在生成，请稍等')
 const s=read(id),w=updateStepWork(s,room,v),line=w.prompt.trim(),live=mode(id)
 if(room.step.kind==='character'&&sl?.id===2)check(w.useHero&&s.characters[0].ref,'请先完成三视图并设为主角')
 check(line,'先写下你想画什么')
 check(!/色情|裸体|血腥|虐杀|自杀|1[3-9]\d{9}/.test(line),'请描述适合小朋友的画面，不要填写联系方式')
 check(!live||v.approved===true,'请确认真实生图')
 check(!live||s.used+(busy.get(id)||0)<quota(id),'剩余额度已被进行中的任务占用')
 w.lastError='';save(s)
 const classId=user(id).class_id,refRows=w.refs.map(p=>referenceRow(p,id,classId))
 if(w.useHero){const b=picture(id,s.characters[0].ref);refRows.unshift({mime:mime(b),bytes:b,label:heroReferenceLabel(s.characters[0].description)})}
 check(refRows.length<=classImageRefLimit,'固定画风已占用一个参考位，请移除一张额外参考图')
 addBookStyle(refRows,w.useHero)
 const guidance=refRows.map((r,i)=>'参考图 '+(i+1)+'：'+r.label).join('\n')
 slotJobStart(id,k)
 try{
  const images=live?refRows.map(r=>'data:'+r.mime+';base64,'+Buffer.from(r.bytes).toString('base64')):[]
  const direction=kind==='character'?characterDirection:room.step.kind==='character'&&sl?.id===2?'正方形专属角色头像，半身或头肩近景，保留主角的物种和标志。':room.activeLesson===2?'原创儿童聊天表情包，角色表情和动作辨识清楚、主体完整、背景简洁；只有学生明确指定短语时才绘制该短语。':room.activeLesson===3?'同一参考角色的全身换装设定，保留身份与记忆点，只改变学生指定衣服，避免裁切。':room.activeLesson===4?'儿童原创角色之家插画，按学生描述决定家庭成员、房间功能或房屋外观，不强行加入角色。':'适合儿童的原创绘本插画，保持参考角色外观、场景特征，画面不要有文字。'
  const pic=live?await draw(id,direction+'\n'+rolePriorityDirection+'\n'+bookStyleDirection+'\n'+guidance+'\n画面：'+line,images,null,kind==='character'?'1536x1024':undefined):(await sleep(500),kind==='character'?sampleArt(curatedDemo.hero,'/threerview.png'):sampleArt(curatedDemo.scenes[w.history.length%curatedDemo.scenes.length],['/break3.png','/preview3.png'][w.history.length%2]))
  const latest=read(id),work=latest.stepWork[k],result={id:token(),pic,prompt:line,refs:[...w.refs],useHero:w.useHero,heroRef:w.useHero?s.characters[0].ref:'',at:Date.now(),live}
  work.history.unshift(result)
  work.selected=result.id
  if(live)latest.used++
  save(latest)
  return 1
 }catch(error){const latest=read(id);if(latest.stepWork[k]){latest.stepWork[k].lastError='生成未完成，可再次生成';save(latest)}throw error}finally{slotJobEnd(id,k)}
}

const validLayout=x=>['bottom','top','pure','cover'].includes(x)
const bookPageIds=s=>fixedBook(s)?[0,s.specialPageIds.endpaper,s.specialPageIds.title,...bodyPageIds(s),s.specialPageIds.dedication,backCover]:[0,...bodyPageIds(s),backCover]
const pageKind=(s,page)=>fixedBook(s)?s.pageKinds[page]:page===0?'cover':page===backCover?'back':'inner'
const templatePage=(s,page)=>fixedBook(s)&&specialKinds.includes(pageKind(s,page))
const validShot=shot=>{check(['','远景','中景','近景'].includes(shot),'请选择远景、中景或近景');return shot}
function outlineDraft(s,page){
 const p=s.pages[page]
 return fixedBook(s)?p.outline??={text:'',prompt:'',shot:''}:p
}
function templateText(value,max){const t=limit(value??'',max);check(!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]|1[3-9]\d{9}/.test(t),'请勿填写联系方式或无效文字');return t}
function normalizedTemplate(kind,data,current){
 check(data&&typeof data==='object'&&!Array.isArray(data),'请输入有效的书页内容')
 const v={...current,...data}
 if(kind==='endpaper'){check(typeof v.color==='string'&&/^#[a-fA-F0-9]{6}$/.test(v.color),'请选择正确的主题色');return {color:v.color}}
 if(kind==='title'){
  const age=templateText(typeof v.age==='number'?String(v.age):v.age,8)
  check(!age.trim()||/^([1-9]|1[0-9])岁?$/.test(age.trim()),'年龄可不填，或填写1到19岁')
  return {penName:templateText(v.penName,24),age,dream:templateText(v.dream,60),inspiration:templateText(v.inspiration,120)}
 }
 if(kind==='dedication')return {message:templateText(v.message,160)}
 return {synopsis:templateText(v.synopsis,160)}
}
function ownedTemplatePic(s,path){
 check(typeof path==='string'&&path.length<=100,'参考图无效')
 if(!path)return ''
 if(path.startsWith('/material/')){
  const row=material(path,s.id,user(s.id).class_id),bytes=Buffer.from(row.bytes),type=mime(bytes);check(type,'模板插画无效')
  const name=token();writeFileSync(join(dir,s.id+'-'+name),bytes);return '/art/'+name
 }
 const bytes=picture(s.id,path);check(!!mime(bytes),'模板插画无效')
 return path
}
function updateTemplatePage(s,v,p){
 assertExpected(v,p,['template','templatePic','templatePics'])
 if(v.template!==undefined&&(v.expected===undefined||Object.hasOwn(v.expected,'template')))p.template=normalizedTemplate(p.kind,v.template,p.template)
 const explicitPics=v.expected===undefined||Object.hasOwn(v.expected,'templatePics')||Object.hasOwn(v.expected,'templatePic')
 if(explicitPics&&(v.templatePics!==undefined||v.templatePic!==undefined)){
  const paths=v.templatePics??(v.templatePic?[v.templatePic]:[]),max=p.kind==='title'?2:1
  check(Array.isArray(paths)&&paths.length<=max&&new Set(paths).size===paths.length,'模板插画数量不正确')
  p.templatePics=paths.map(path=>ownedTemplatePic(s,path)).filter(Boolean)
 }
 p.templatePic=p.templatePics[0]||'';p.pic=p.templatePic;p.rawPic=p.pic
 p.layout='pure';p.integrated=false
 p.text=p.kind==='dedication'?p.template.message:p.kind==='back'?p.template.synopsis:''
 return p
}
function fixedPageDone(s,page){
 const p=s.pages[page],kind=pageKind(s,page)
 if(kind==='endpaper')return !!p.template?.color
 if(kind==='title')return !!(p.template?.penName?.trim()&&(p.template?.dream?.trim()||p.template?.inspiration?.trim()))
 if(kind==='dedication')return !!p.template?.message?.trim()
 if(kind==='back')return !!p.template?.synopsis?.trim()
 if(kind==='cover')return !!p.pic
 return !!(p.pic&&p.text.trim())
}
function assertBookContext(room,v){
 check(bookKinds.includes(room.step.kind)&&v.lesson===room.activeLesson&&v.stepId===room.step.id,'只可以编辑当前绘本课堂')
}
// Only the modern book workflow inherits text; do not change the legacy /draw semantics.
function inheritBookDescription(s,page){
 if(!isBodyPage(s,page))return
 const p=s.pages[page]
 if(fixedBook(s)){
  const draft=outlineDraft(s,page)
  if(!p.bookOwn){p.text=draft.text;p.prompt=draft.prompt;p.shot=draft.shot}
  return
 }
 p.promptSource??=(p.prompt.trim()||p.pic||p.results?.length)?'manual':'story'
 if(p.promptSource==='story')p.prompt=p.text||''
}
function bookPageWork(s,room,page){
 check(isBookPage(s,page),'找不到这个书页')
 if(fixedBook(s)&&room.step.kind==='outline')check(isBodyPage(s,page),'故事分镜只填写11页正文')
 inheritBookDescription(s,page)
 const p=s.pages[page]
 if(templatePage(s,page))return p
 if(fixedBook(s))p.shot??=''
 if(room.step.kind==='book'){
  p.refs??=[...room.step.refs]
  p.results??=[]
  p.selected??=''
  p.useHero??=!!s.characters[0].ref&&p.refs.length<bookReferenceLimit(page)
 }
 p.layout??=page===0?'cover':page===backCover?'pure':'bottom'
 return p
}
function updateBookPage(s,room,v){
 assertBookContext(room,v)
 const p=bookPageWork(s,room,v.page)
 if(fixedBook(s)&&room.step.kind==='outline'){
  const draft=outlineDraft(s,v.page)
  const merged=mergeExpected(v,draft,['text','prompt','shot'])
  draft.text=limit(merged.text??draft.text,300)
  draft.prompt=limit(merged.prompt??draft.prompt,600)
  draft.shot=validShot(merged.shot??draft.shot)
  inheritBookDescription(s,v.page);s.page=v.page;s.lastBookPage=v.page
  return p
 }
 if(templatePage(s,v.page)){
  check(room.step.kind==='book','只能在绘本创作课修改书页模板')
  updateTemplatePage(s,v,p);s.page=v.page;s.lastBookPage=v.page
  return p
 }
 if(fixedBook(s)&&room.step.kind==='book'){
  const fields=['text','prompt','refs','useHero','layout','selected','shot']
  const merged=mergeExpected(v,p,fields)
  const before={text:p.text,prompt:p.prompt,shot:p.shot||''}
  p.text=limit(merged.text??p.text,300);p.prompt=limit(merged.prompt??p.prompt,600);p.shot=validShot(merged.shot??p.shot??'')
  if(isBodyPage(s,v.page)&&fields.slice(0,2).concat('shot').some(f=>p[f]!==before[f]))p.bookOwn=true
  p.refs=validateRefs(merged.refs??p.refs,s.id,user(s.id).class_id)
  p.useHero=!!merged.useHero&&!!s.characters[0].ref
  check(p.refs.length+Number(p.useHero)<=6,'主角和其他参考图合计最多 6 张')
  const layout=merged.layout??p.layout
  check(validLayout(layout),'请选择正确的版式')
  p.layout=v.page===0?'cover':layout==='cover'?'bottom':layout
  if(merged.selected!==undefined&&merged.selected!==p.selected){
   const r=p.results.find(x=>x.id===merged.selected)
   check(r,'请选择这一页的插画')
   p.selected=r.id;p.pic=r.pic;p.rawPic=r.pic;p.integrated=!!r.integrated
   if(isBodyPage(s,v.page))p.bookOwn=true
  }
  s.page=v.page;s.lastBookPage=v.page
  return p
 }
 v=mergeExpected(v,p,room.step.kind==='outline'?['text','prompt']:['text','prompt','refs','useHero','layout','selected'])
 const oldText=p.text,oldPrompt=p.prompt
 p.text=limit(v.text,300)
 if(room.step.kind==='outline'&&isBodyPage(s,v.page)){
  if(v.prompt!==undefined){p.prompt=limit(v.prompt,600);p.promptSource='manual'}
  else if(p.promptSource==='story')p.prompt=p.text
 }
 if(room.step.kind==='book'){
  p.prompt=limit(v.prompt,600)
  if(isBodyPage(s,v.page)&&(p.prompt!==oldPrompt||p.text!==oldText||p.promptSource!=='story'))p.promptSource='manual'
  p.refs=validateRefs(v.refs,s.id,user(s.id).class_id)
  p.useHero=!!v.useHero&&!!s.characters[0].ref
  check(p.refs.length+Number(p.useHero)<=6,'主角和其他参考图合计最多 6 张')
  check(validLayout(v.layout),'请选择正确的版式')
  p.layout=v.page===0?'cover':v.layout==='cover'?'bottom':v.layout
  if(v.selected!==undefined&&v.selected!==p.selected){
   const r=p.results.find(x=>x.id===v.selected)
   check(r,'请选择这一页的插画')
   p.selected=r.id;p.pic=r.pic;p.rawPic=r.pic;p.integrated=!!r.integrated
  }
 }
 s.page=v.page;s.lastBookPage=v.page
 return p
}
function progressPages(s,kind){return kind==='outline'||!fixedBook(s)?bodyPageIds(s):bookPageIds(s)}
function progressDone(s,id,kind){
 if(fixedBook(s)){
  if(kind==='outline'){const p=outlineDraft(s,id);return !!(p.text.trim()&&p.prompt.trim())}
  return fixedPageDone(s,id)
 }
 const p=s.pages[id]
 return kind==='outline'?!!p.text.trim():!!(p.pic&&(p.text.trim()||p.layout==='pure'))
}
function bookProgress(s,kind){
 const pages=progressPages(s,kind)
 const done=pages.filter(id=>progressDone(s,id,kind)).length
 return {done,total:pages.length}
}
async function generateBookPage(id,room,v){
 check(room.step.kind==='book'&&room.generationOpen,'老师还没有开放绘本练习')
 check(!busy.has(id)||bookBusy.has(id),'上一项任务还在画，请稍等')
 check(!pendingBookPage(id,v.page),'这一页正在画，请稍等')
 const s=read(id)
 check(!templatePage(s,v.page),'这张书页使用模板排版，不需要生图')
 const p=updateBookPage(s,room,v),line=p.prompt.trim(),live=mode(id)
 if(fixedBook(s)&&isBodyPage(s,v.page)){check(p.text.trim(),'请先填写每页的故事文字');p.bookOwn=true}
 check(line,'先写下这一页的画面描述')
 check(!/色情|裸体|血腥|虐杀|自杀|1[3-9]\d{9}/.test(line+'\n'+p.text),'请描述适合小朋友的故事，不要填写联系方式')
 check(!live||v.approved===true,'请确认真实生图')
 check(!live||s.used+(busy.get(id)||0)<quota(id),'剩余生图额度已被进行中的任务占用')
 const refRows=p.refs.map(path=>referenceRow(path,id,user(id).class_id))
 if(p.useHero){const b=picture(id,s.characters[0].ref);refRows.unshift({mime:mime(b),bytes:b,label:heroReferenceLabel(s.characters[0].description)})}
 check(refRows.length<=bookReferenceLimit(v.page),'固定画风或字体参考已占用参考位，请移除额外参考图')
 addBookStyle(refRows,p.useHero)
 if(bodyFontRefBytes&&bodyBookPage(v.page)&&p.text.trim())refRows.splice(Number(p.useHero)+Number(!!styleRefBytes),0,{mime:mime(bodyFontRefBytes),bytes:bodyFontRefBytes,label:bookBodyFontReferenceLabel})
 save(s)
 const guidance=refRows.map((r,i)=>'参考图 '+(i+1)+'：'+r.label).join('\n')
 startBookJob(id,v.page)
 try{
  const images=live?refRows.map(r=>'data:'+r.mime+';base64,'+Buffer.from(r.bytes).toString('base64')):[]
  const generatedAuthor=fixedBook(s)&&v.page===0?(s.pages[s.specialPageIds.title].template.penName.trim()||'小作者'):''
  const request=bookImageRequest({format:normalizedBookFormat(classroom(user(id).class_id)?.book_format),page:v.page,backCover,title:s.title,text:p.text,prompt:line+(fixedBook(s)&&p.shot?'。景别：'+p.shot:''),guidance,style:s.bookStyle,author:generatedAuthor})
   const pic=live?await draw(id,request.prompt,images,null,request.size):(await sleep(500),sampleArt(curatedDemo.scenes[(Math.max(0,v.page-1)+p.results.length)%curatedDemo.scenes.length],['/break3.png','/preview3.png'][(Math.max(0,v.page-1)+p.results.length)%2]))
  const latest=read(id),page=latest.pages[v.page],result={id:token(),pic,prompt:line,refs:[...p.refs],useHero:p.useHero,heroRef:p.useHero?s.characters[0].ref:'',live,at:Date.now(),integrated:live,generatedText:p.text,generatedTitle:s.title,...(fixedBook(s)&&v.page===0?{generatedAuthor}:{})}
  page.results??=[];page.results.unshift(result);page.selected=result.id;page.pic=pic;page.rawPic=pic;page.integrated=result.integrated
  if(live)latest.used++
  save(latest);return 1
 }finally{endBookJob(id,v.page)}
}
function pageSnapshot(s,id,position,outline=false){
 const p=s.pages[id]
 if(fixedBook(s)&&outline){
  const draft=outlineDraft(s,id)
  return {id,number:position+4,kind:'inner',text:draft.text,prompt:draft.prompt,shot:draft.shot,pic:''}
 }
 return {id,number:fixedBook(s)?position+1:id===0||id===backCover?null:position,kind:pageKind(s,id),
  text:p.text,pic:p.pic,integrated:!!p.integrated,layout:!p.integrated&&(p.rawPic||!p.pic)?p.layout:undefined,
  ...(fixedBook(s)&&isBodyPage(s,id)?{prompt:p.prompt,shot:p.shot||''}:{}),
  ...(templatePage(s,id)?{template:structuredClone(p.template),templatePics:[...p.templatePics]}:{})}
}
function bookSnapshot(s,kind='book'){
 const outline=fixedBook(s)&&kind==='outline'
 return {title:s.title,bookStyle:s.bookStyle||'',bookFormat:normalizedBookFormat(classroom(user(s.id).class_id)?.book_format),innerPages:s.innerPages,...(fixedBook(s)?{bookSchema:16}:{}),...(outline?{storyIdea:s.storyIdea}:{}),
  pages:(outline?bodyPageIds(s):bookPageIds(s)).map((id,position)=>pageSnapshot(s,id,position,outline))}
}
function submissionChanged(s,room){
 const w=s.stepWork[workKey(room.activeLesson,room.step.id)],submitted=w?.submitted
 const slots=slotsOf(room.step)
 if(slots.length)return slots.some(sl=>{const q=s.stepWork[slotKey(room.activeLesson,room.step.id,sl.id)],d=q?.submitted?.draft;return !!d&&JSON.stringify(d)!==JSON.stringify({prompt:q.prompt,refs:q.refs,useHero:!!q.useHero,selected:q.selected||''})})
 if(!submitted)return false
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
 if(bookKinds.includes(room.step.kind)){
  if(!submitted.book)return true
  const projection=b=>({
   ...(b.bookSchema===16&&room.step.kind==='outline'?{storyIdea:b.storyIdea||''}:{title:b.title,bookStyle:b.bookStyle||'',bookFormat:b.bookFormat||'square'}),
   pages:b.pages.map(p=>room.step.kind==='outline'?{id:p.id,text:p.text,...(b.bookSchema===16?{prompt:p.prompt,shot:p.shot}:{} )}:{id:p.id,text:p.text,pic:p.pic||'',layout:p.pic?p.layout||null:null,...(p.template?{template:p.template,templatePics:p.templatePics||[]}:{}),...(b.bookSchema===16&&p.kind==='inner'?{prompt:p.prompt,shot:p.shot}:{} )})
  })
  return !same(projection(submitted.book),projection(bookSnapshot(s,room.step.kind)))
 }
 // Recent submissions capture exact editing fields independent of the selected image's original prompt.
 const baseline={prompt:w.prompt,refs:w.refs,useHero:!!w.useHero,selected:w.selected||''}
 if(submitted.draft)return !same(submitted.draft,baseline)
 const selected=w.history?.find(r=>r.id===w.selected)
 return !same({prompt:submitted.prompt,refs:submitted.refs??[],pic:submitted.pic||'',heroRef:submitted.heroRef||''},{prompt:w.prompt,refs:w.refs,pic:selected?.pic||'',heroRef:selected?.heroRef||''})
}
function assignmentStatus(s){
 const classId=user(s.id).class_id,room=studentClass(s.id)
 const fb=db.prepare('SELECT lesson,step_id AS stepId,page,text,at FROM teacher_feedback WHERE student_id=? AND class_id=? AND lesson=? AND step_id=?').get(s.id,classId,room.activeLesson,room.step.id)
 let completion=null
 const slots=slotsOf(room.step)
 if(slots.length){const rows=slots.map(sl=>{const w=s.stepWork[slotKey(room.activeLesson,room.step.id,sl.id)];return {id:sl.id,label:sl.label,done:!!w?.submitted,selected:!!w?.selected,failed:!!w?.lastError,pending:pendingSlots(s.id).includes(slotKey(room.activeLesson,room.step.id,sl.id))}});completion={done:rows.filter(x=>x.done).length,total:rows.length,slots:rows}}
 if([...bookKinds,'read'].includes(room.step.kind)){
  const kind=room.step.kind==='outline'?'outline':'book',progress=bookProgress(s,kind)
  const missingPages=progressPages(s,kind).filter(id=>!progressDone(s,id,kind))
  const coverDone=!!s.pages[0].pic,backCoverDone=fixedBook(s)?fixedPageDone(s,backCover):!!s.pages[backCover].pic,final=bookProgress(s,'book')
  completion={...progress,missingPages,coverDone,backCoverDone,completeBook:coverDone&&backCoverDone&&final.total>0&&final.done===final.total}
 }
 return {classId,feedback:fb||null,submissionChanged:submissionChanged(s,room),completion}
}

const studentClass=id=>classroomFields(classroom(user(id).class_id))
function teacherState(id,classId){
 const current=classroom(classId)
 const classes=db.prepare(`SELECT c.id,c.name,count(u.id) AS size
  FROM classes AS c LEFT JOIN users AS u ON u.class_id=c.id GROUP BY c.id ORDER BY c.id`).all()
 const students=db.prepare('SELECT id,login FROM users WHERE class_id=? ORDER BY id').all(classId)
 return {teacher:true,login:user(id).login,classId,classes,classCapacity,configured:!!key,...classroomFields(current),steps:lessonSteps(current).map(step=>({...step,referenceLabels:Object.fromEntries(step.refs.map(p=>[p,materialLabel(p)]))})),
  students:students.map(x=>{const st=status(x.id);return {...st,login:x.login,courseProgress:lessonTemplates.map(l=>{
    const steps=lessonSteps(current,l.id);
    const done=steps.filter(step=>{const sl=slotsOf(step);return sl.length?sl.every(v=>st.stepWork[slotKey(l.id,step.id,v.id)]?.submitted):!!st.stepWork[workKey(l.id,step.id)]?.submitted}).length
    return {lesson:l.id,done,total:steps.length,complete:done===steps.length}
   })}})}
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
function portfolioZip(s){
 const entries=[],seen=new Set()
 const add=(name,path)=>{if(!path||seen.has(name))return;try{const bytes=picture(s.id,path),type=mime(bytes);if(!type)return;seen.add(name);entries.push([name+(type==='image/png'?'.png':type==='image/webp'?'.webp':'.jpg'),bytes])}catch{}}
 for(let lesson=1;lesson<=5;lesson++){
  const step=templateStep(lesson)
  for(const sl of slotsOf(step)){
   const w=s.stepWork[slotKey(lesson,step.id,sl.id)],r=w?.history?.find(x=>x.id===w.selected)
   add('第'+lesson+'课/'+sl.label,w?.submitted?.pic||r?.pic)
  }
 }
 for(const [position,i] of bookPageIds(s).entries()){
  const p=s.pages[i],kind=pageKind(s,i)
  const label=fixedBook(s)?String(position+1).padStart(2,'0')+'-'+({cover:'封面',endpaper:'环衬',title:'扉页',inner:'正文',dedication:'寄语',back:'封底'}[kind]):i===0?'00-封面':i===backCover?'99-封底':String(bodyPageIds(s).indexOf(i)+1).padStart(2,'0')+'-正文'
  add('我的绘本/'+label,p.pic)
  if(templatePage(s,i)){
   if(p.templatePics[1])add('我的绘本/'+label+'-配角',p.templatePics[1])
   entries.push(['我的绘本/'+label+'.txt',Buffer.from(Object.entries(p.template).map(([k,v])=>({color:'主题色',penName:'笔名',age:'年龄',dream:'梦想',inspiration:'创作灵感',message:'寄语',synopsis:'简介'}[k]||k)+'：'+v).join('\r\n'),'utf8')])
  }
 }
 const story=[s.title,'作者：'+(fixedBook(s)?s.pages[s.specialPageIds.title].template.penName:s.name),...bodyPageIds(s).map((i,j)=>'第'+(fixedBook(s)?j+4:j+1)+'页：'+(s.pages[i].text||''))].join('\r\n')
 entries.push(['我的绘本/故事文字.txt',Buffer.from(story,'utf8')],['阅读说明.txt',Buffer.from('小小星球 · 我的创作合集\r\n包含已经选择的角色、表情包、服装、家庭、探险作品以及当前绘本书页。\r\n电子绘本可在阅读端独立打印为PDF。','utf8')])
 const table=Array.from({length:256},(_,n)=>{let c=n;for(let i=0;i<8;i++)c=(c&1)?(0xedb88320^(c>>>1)):(c>>>1);return c>>>0})
 const crc=b=>{let c=0xffffffff;for(const x of b)c=table[(c^x)&255]^(c>>>8);return (c^0xffffffff)>>>0}
 const chunks=[],central=[];let offset=0
 for(const [name,b] of entries){
  const nm=Buffer.from(name,'utf8'),sum=crc(b),local=Buffer.alloc(30),head=Buffer.alloc(46)
  local.writeUInt32LE(0x04034b50);local.writeUInt16LE(20,4);local.writeUInt16LE(0x800,6);local.writeUInt32LE(sum,14);local.writeUInt32LE(b.length,18);local.writeUInt32LE(b.length,22);local.writeUInt16LE(nm.length,26)
  head.writeUInt32LE(0x02014b50);head.writeUInt16LE(20,4);head.writeUInt16LE(20,6);head.writeUInt16LE(0x800,8);head.writeUInt32LE(sum,16);head.writeUInt32LE(b.length,20);head.writeUInt32LE(b.length,24);head.writeUInt16LE(nm.length,28);head.writeUInt32LE(offset,42)
  chunks.push(local,nm,b);central.push(head,nm);offset+=local.length+nm.length+b.length
 }
 const directory=Buffer.concat(central),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(entries.length,8);end.writeUInt16LE(entries.length,10);end.writeUInt32LE(directory.length,12);end.writeUInt32LE(offset,16)
 return Buffer.concat([...chunks,directory,end])
}
function picture(id,path){
 if(demo.includes(path)||curatedPaths.includes(path)){const fallback=path===curatedDemo.hero?'/threerview.png':path===curatedDemo.scenes[0]?'/break3.png':'/preview3.png';return readFileSync(publicPath(curatedPaths.includes(path)?sampleArt(path,fallback):path))}
 check(/^\/art\/[a-f0-9]{40}$/.test(path))
 return readFileSync(join(dir,id+'-'+path.slice(5)))
}
async function draw(id,prompt,images,storyLayout,size='1024x1024'){
 const body={model:process.env.IMAGE_MODEL||'gpt-image-2.5-flare',size,prompt}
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
 const context=hero?characterDirection+'\n':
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
 const results=await Promise.allSettled(Array.from({length:n},async(_,i)=>live?draw(id,prompt,images,storyLayout,hero?'1536x1024':undefined):(await sleep(500),demo[hero?[6,1,2,5][i]:(Math.max(0,page)+i+Math.floor(s.history.length/2))%6])))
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
 return {title:s.title,name:fixedBook(s)?s.pages[s.specialPageIds.title].template.penName.trim()||'小作者':s.name,bookFormat:normalizedBookFormat(classroom(user(id).class_id)?.book_format),...(fixedBook(s)?{bookSchema:16}:{}),pages:bookPageIds(s).map((page,position)=>{
  const {id:ignored,prompt,shot,...snapshot}=pageSnapshot(s,page,position)
  return {...snapshot,page,recorded:recordings.has(page)}
 })}
}

// A book publication is immutable: only explicitly confirmed saved pages and recordings.
const shareLifetime=30*24*60*60*1000
const publicationLimit=120*1024*1024
const configuredShareBase=(()=>{
 try{
  const u=new URL(process.env.CLASS_PUBLIC_BASE_URL||'')
  if(u.protocol==='https:'&&!u.username&&!u.password&&!u.search&&!u.hash&&u.pathname==='/'
     &&!['localhost','127.0.0.1','[::1]'].includes(u.hostname))return u.origin
 }catch{}
 return ''
})()
db.exec('CREATE TABLE IF NOT EXISTS shared_books(token TEXT PRIMARY KEY, student_id INTEGER NOT NULL UNIQUE REFERENCES users(id), snapshot TEXT NOT NULL, version TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL)')
db.exec('CREATE TABLE IF NOT EXISTS shared_book_assets(token TEXT NOT NULL REFERENCES shared_books(token) ON DELETE CASCADE, page_index INTEGER NOT NULL, kind TEXT NOT NULL, mime TEXT NOT NULL, bytes BLOB NOT NULL, PRIMARY KEY(token,page_index,kind))')
function removeBookShare(token){
 db.prepare('DELETE FROM shared_book_assets WHERE token=?').run(token)
 db.prepare('DELETE FROM shared_books WHERE token=?').run(token)
}
function shareFor(id){
 const row=db.prepare('SELECT token,version,created_at AS createdAt,expires_at AS expiresAt FROM shared_books WHERE student_id=?').get(id)
 if(!row)return null
 if(row.expiresAt<=Date.now()){db.exec('BEGIN IMMEDIATE');try{removeBookShare(row.token);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e};return null}
 return {path:'/share/'+row.token,version:row.version,createdAt:row.createdAt,expiresAt:row.expiresAt}
}
function publicationDraft(id,includeAssets){
 const book=readingBook(id)
 const summary={title:book.title,name:book.name,pages:book.pages.length,recorded:book.pages.filter(p=>p.recorded).length,ready:false,version:null,bytes:0,reason:''}
 const fail=reason=>({summary:{...summary,reason},snapshot:null,assets:[]})
 if(busy.has(id))return fail('还有图片正在生成，请等待完成后再导出。')
 const progress=bookProgress(read(id),'book')
 if(book.pages.length<3||progress.total===0||progress.done!==progress.total||book.pages.some(p=>!p.pic&&!p.template))
  return fail(book.bookSchema===16?'请先完成整本16页绘本（正文、封面和各书页模板）。':'请先完成封面、正文和封底，保存每页故事文字与插画。')
 const snapshot={title:book.title,name:book.name,bookFormat:book.bookFormat,...(book.bookSchema===16?{bookSchema:16}:{}),pages:[]},assets=[]
 const hash=createHash('sha256');hash.update(JSON.stringify(book))
 let total=0
 for(const [i,p] of book.pages.entries()){
  const pictures=p.template?p.templatePics||[]:p.pic?[p.pic]:[]
  for(const [index,source] of pictures.entries()){
   let bytes,contentType
   try{bytes=Buffer.from(picture(id,source));contentType=mime(bytes)}catch{return fail('部分插画无法加载，请回到创作端检查。')}
   if(!contentType)return fail('部分插画格式无法读取，请重新选择。')
   total+=bytes.length;if(total>publicationLimit)return fail('绘本超过120MB，请减少大图片或缩短录音后重试。')
   hash.update(contentType);hash.update(bytes)
   if(includeAssets)assets.push({i,kind:index===0?'image':'image2',mime:contentType,bytes})
  }
  const page={id:p.page,kind:p.kind,...(book.bookSchema===16?{number:p.number}:{}),text:p.text||'',integrated:!!p.integrated||!p.layout,layout:p.layout||'pure',pic:'',audio:'',...(p.template?{template:p.template,templatePics:[]}:{})}
  const rec=db.prepare('SELECT mime,audio FROM page_recordings WHERE student_id=? AND page=?').get(id,p.page)
  if(rec){
   const audio=Buffer.from(rec.audio),audioType=recordingType(audio)
   if(!audioType||audioType!==rec.mime)return fail('部分录音无法读取，请重新录制或保存。')
   total+=audio.length;if(total>publicationLimit)return fail('绘本超过120MB，请缩短录音后重试。')
   hash.update(audioType);hash.update(audio)
   if(includeAssets)assets.push({i,kind:'audio',mime:audioType,bytes:audio})
  }
  snapshot.pages.push(page)
 }
 return {summary:{...summary,ready:true,version:hash.digest('hex'),bytes:total},snapshot,assets}
}
function publicationInfo(id){
 return {...publicationDraft(id,false).summary,publicBase:configuredShareBase,share:shareFor(id)}
}
function confirmedPublication(id,v){
 check(v.confirmed===true,'请先确认已获得家长同意，并确认当前保存的绘本和录音可供他人阅读。')
 const pub=publicationDraft(id,true)
 check(pub.summary.ready,pub.summary.reason)
 check(typeof v.version==='string'&&v.version===pub.summary.version,'绘本或录音已更新，请重新检查后再确认。')
 return pub
}
function attachSharedAsset(page,kind,path){
 if(kind==='audio'){page.audio=path;return}
 if(kind==='image')page.pic=path
 if(page.template)page.templatePics[kind==='image2'?1:0]=path
}
function makeOfflineBook(id,v){
 const pub=confirmedPublication(id,v)
 for(const a of pub.assets)attachSharedAsset(pub.snapshot.pages[a.i],a.kind,'data:'+a.mime+';base64,'+a.bytes.toString('base64'))
 return renderSharedBook(pub.snapshot)
}
function makeBookShare(id,v){
 const pub=confirmedPublication(id,v)
 const token=randomBytes(24).toString('hex'),now=Date.now()
 for(const a of pub.assets)attachSharedAsset(pub.snapshot.pages[a.i],a.kind,'/share/'+token+'/asset/'+a.i+'/'+a.kind)
 // Build the page before replacing the old share; renderer failures cannot revoke a previous valid link.
 renderSharedBook(pub.snapshot,{shared:true})
 db.exec('BEGIN IMMEDIATE')
 try{
  const old=db.prepare('SELECT token FROM shared_books WHERE student_id=?').get(id)
  if(old)removeBookShare(old.token)
  db.prepare('INSERT INTO shared_books(token,student_id,snapshot,version,created_at,expires_at) VALUES(?,?,?,?,?,?)').run(token,id,JSON.stringify(pub.snapshot),pub.summary.version,now,now+shareLifetime)
  const insert=db.prepare('INSERT INTO shared_book_assets(token,page_index,kind,mime,bytes) VALUES(?,?,?,?,?)')
  for(const a of pub.assets)insert.run(token,a.i,a.kind,a.mime,a.bytes)
  db.exec('COMMIT')
 }catch(e){db.exec('ROLLBACK');throw e}
 return {share:shareFor(id),publicBase:configuredShareBase}
}
function revokeBookShare(id,v){
 const row=db.prepare('SELECT token FROM shared_books WHERE student_id=?').get(id)
 if(row){
  check(v.path==='/share/'+row.token,'分享链接已更换，请刷新后再撤销。')
  db.exec('BEGIN IMMEDIATE')
  try{removeBookShare(row.token);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}
 }
 return {share:null}
}
function serveBookShare(req,res,url,send){
 if(!url.startsWith('/share/'))return false
 const match=/^\/share\/([a-f0-9]{48})(?:\/asset\/(\d{1,2})\/(image2?|audio))?$/.exec(url)
 res.setHeader('X-Robots-Tag','noindex, nofollow, noarchive')
 if(!match||!['GET','HEAD'].includes(req.method)){send({error:'分享链接无效或已撤销'},404);return true}
 const [,token,index,kind]=match
 const row=db.prepare('SELECT snapshot FROM shared_books WHERE token=? AND expires_at>?').get(token,Date.now())
 if(!row){res.statusCode=404;res.setHeader('Content-Type','text/plain; charset=utf-8');res.end('绘本分享链接不存在、已撤销或已过期。');return true}
 if(index===undefined){
  const html=renderSharedBook(JSON.parse(row.snapshot),{shared:true})
  res.setHeader('Content-Security-Policy',"default-src 'none'; img-src 'self' data:; media-src 'self' data: blob:; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'none'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
  res.setHeader('Content-Type','text/html; charset=utf-8')
  res.setHeader('Content-Length',Buffer.byteLength(html))
  res.end(req.method==='HEAD'?undefined:html);return true
 }
 const asset=db.prepare('SELECT mime,bytes FROM shared_book_assets WHERE token=? AND page_index=? AND kind=?').get(token,Number(index),kind)
 if(!asset){send({error:'这个分享素材不存在'},404);return true}
 const bytes=Buffer.from(asset.bytes),size=bytes.length
 res.setHeader('Content-Type',asset.mime);res.setHeader('Accept-Ranges','bytes')
 let start=0,end=size-1
 if(req.headers.range){
  const r=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range)
  if(!r||(!r[1]&&!r[2])){res.writeHead(416,{'Content-Range':'bytes */'+size});res.end();return true}
  if(r[1]){start=Number(r[1]);end=r[2]?Math.min(Number(r[2]),size-1):size-1}
  else{const suffix=Number(r[2]);start=Math.max(0,size-suffix)}
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>=size||end<start){res.writeHead(416,{'Content-Range':'bytes */'+size});res.end();return true}
  res.statusCode=206;res.setHeader('Content-Range','bytes '+start+'-'+end+'/'+size)
 }
 res.setHeader('Content-Length',end-start+1);res.end(req.method==='HEAD'?undefined:bytes.subarray(start,end+1));return true
}

function recordingType(b){
 if(b.subarray(0,4).toString('hex')==='1a45dfa3')return 'audio/webm'
 if(b.toString('ascii',0,4)==='OggS')return 'audio/ogg'
 if(b.toString('ascii',4,8)==='ftyp')return 'audio/mp4'
 if(b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WAVE')return 'audio/wav'
 if(b.toString('ascii',0,3)==='ID3'||b[0]===255&&(b[1]&224)===224&&(b[1]&6)===2)return 'audio/mpeg'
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

function studioData(s){return s.studio??={revision:0,prompt:'',refs:[],history:[],books:[]}}
function studioView(id,s=read(id)){
 const room=studentClass(id)
 return {...studioData(s),quota:quota(id),used:s.used,live:mode(id),generationOpen:room.generationOpen,pending:busy.get(id)||0}
}
function studioExpected(work,v){check(Number.isSafeInteger(v.expectedRevision)&&v.expectedRevision===work.revision,'工作台已更新，请刷新后再修改')}
function studioWrite(s,work){work.revision++;save(s);return studioView(s.id,s)}
async function studioGenerate(id,v){
 const s=read(id),work=studioData(s),live=mode(id),room=studentClass(id)
 studioExpected(work,v)
 check(room.generationOpen,'老师还没有开放生图')
 check(!busy.has(id),'上一幅还在画，请稍等')
 const prompt=limit(v.prompt,800).trim()
 check(prompt&&!/色情|裸体|血腥|虐杀|自杀|1[3-9]\d{9}/.test(prompt),'请填写适合小朋友的内容，不要填写联系方式')
 check([1,2,4].includes(v.n),'请选择生成张数')
 check(!live||v.approved===true,'请确认真实生图张数')
 check(!live||s.used+v.n<=quota(id),'剩余张数不够')
 const refs=validateRefs(v.refs??[],id,user(id).class_id)
 const images=live?refs.map(path=>{const row=material(path,id,user(id).class_id);return 'data:'+row.mime+';base64,'+Buffer.from(row.bytes).toString('base64')}):[]
 work.prompt=prompt;work.refs=refs;studioWrite(s,work)
 busy.set(id,v.n)
 try{
  const results=await Promise.allSettled(Array.from({length:v.n},(_,i)=>live?draw(id,prompt,images):(sleep(200).then(()=>demo[i%demo.length]))))
  const latest=read(id),w=studioData(latest)
  const good=results.filter(x=>x.status==='fulfilled')
  for(const x of good)w.history.unshift({id:token(),pic:x.value,prompt,refs:[...refs],live,at:Date.now()})
  if(live)latest.used+=good.length
  w.history=w.history.slice(0,100)
  const result=studioWrite(latest,w)
  check(good.length,'没有生成成功的图片，未扣课堂额度')
  return {...result,pending:0,count:good.length}
 }finally{busy.delete(id)}
}
function studioMutate(id,path,v){
 const s=read(id),work=studioData(s)
 studioExpected(work,v)
 check(!busy.has(id),'图片还在生成，请稍等')
 if(path==='/studio-save'){
  work.prompt=limit(v.prompt,800);work.refs=validateRefs(v.refs??[],id,user(id).class_id)
 } else if(path==='/studio-book-create'){
  check(work.books.length<20,'最多保留 20 本草稿')
  work.books.push({id:token(),title:limit(v.title,36).trim()||'我的绘本草稿',pages:[]})
 } else if(path==='/studio-book-add'){
  const book=work.books.find(b=>b.id===v.bookId),candidate=work.history.find(h=>h.id===v.candidateId)
  check(book&&candidate,'找不到本人的绘本或候选图')
  check(book.pages.length<24,'草稿最多 24 页')
  book.pages.push({id:token(),pic:candidate.pic,text:limit(v.text??'',300),prompt:candidate.prompt})
 } else if(path==='/studio-book-page'){
  const book=work.books.find(b=>b.id===v.bookId),page=book?.pages.find(p=>p.id===v.pageId)
  check(page,'找不到这一页');page.text=limit(v.text??'',300)
 } else check(false)
 return studioWrite(s,work)
}
function sendRecording(res,id,page,send){
 const rec=db.prepare('SELECT mime,audio FROM page_recordings WHERE student_id=? AND page=?').get(id,page)
 if(!rec)return send({error:'这页还没有录音'},404)
 res.setHeader('Content-Type',rec.mime);return res.end(rec.audio)
}
const curriculumCatalog=JSON.parse(readFileSync(fileURLToPath(new URL('../curriculum/catalog.json',import.meta.url)),'utf8'))
function curriculumView(){
 const base=process.env.CLASS_CURRICULUM_ROOT?resolve(process.env.CLASS_CURRICULUM_ROOT):null
 return {course:curriculumCatalog.defaultCourse,configured:!!base,lessons:curriculumCatalog.lessons.map(lesson=>({id:lesson.id,title:lesson.title,available:!!base&&existsSync(join(base,lesson.folder))}))}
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
 if(serveBookShare(req,res,url,send))return
 if(url==='/expo'||url==='/studio'||url==='/curriculum'){res.writeHead(302,{Location:url+'/'});return res.end()}
 if(['/expo/','/studio/','/curriculum/'].includes(url)&&req.method==='GET'){res.setHeader('Content-Type',types.html);return res.end(readFileSync(publicPath(url.slice(1,-1)+'.html')))}
 if(url==='/reader'){res.writeHead(302,{Location:'/reader/'});return res.end()}
 if(['/', '/teacher','/student','/index.html'].includes(url)){res.writeHead(302,{Location:url==='/teacher'?'/teacher/':'/student/'});return res.end()}
 const portal=url.split('/')[1],teacher=portal==='teacher',reader=portal==='reader'
 if(url==='/teacher/'||url==='/student/'||url==='/reader/'){
 res.setHeader('Content-Type',types.html);return res.end(readFileSync(publicPath(portal+'.html')))}
 if(['/app.js','/style.css','/brand.css','/student-enhancements.css','/teacher-enhancements.css','/brand-classroom.png','/award.png','/reader.js','/reader.css','/page-turn.mp3','/driver.css','/driver.js',...demo,...curatedPaths].includes(url)){
 const b=curatedPaths.includes(url)?picture(-1,url):readFileSync(publicPath(url));res.setHeader('Content-Type',curatedPaths.includes(url)?mime(b):types[url.split('.').pop()]);return res.end(b)}
 if(!teacher&&!reader&&portal!=='student')return send({error:'请打开对应入口'},404)
 const path=url.slice(portal.length+1)
 if(!sameOriginPost(req))return send({error:'请求来源不被允许'},403)
 const audioPage=reader?path.match(/^\/audio\/([0-9]+)$/):null
 let v={}
 if(req.method==='POST'&&!audioPage){
 let raw=''
 req.setEncoding('utf8')
 for await(const chunk of req){raw+=chunk;check(raw.length<(['/upload-material','/studio-reference'].includes(path)?3000000:path==='/step-save'&&teacher?450000:16000),'上传内容过大')}
 v=JSON.parse(raw)
 const local=localRequest(req)
 if(path==='/info')return send({setup:teacher&&!user(-1)&&local,portal,version:23,product:'AI Driver',integration:1,revision:17,styleLocked:!!styleRefBytes,bodyFontLocked:!!bodyFontRefBytes,configured:!!key,localPreview:previewRequest(req)&&!!user(-1)})
 if(path==='/forget-login'&&req.method==='POST'){
  const old=cookieKey(req,portal);if(old)revokeSession(old)
  setSessionCookie(req,res,portal,'',0);return send({})
 }
 if(path==='/local-preview'){
  if(!previewRequest(req)||!user(-1))return send({error:'免登录仅限已初始化的本机联调'},403)
  let id=-1,students=[]
  if(!teacher){
   students=db.prepare("SELECT u.id,u.class_id AS classId,json_extract(u.state,'$.name') AS name,c.name AS className FROM users u JOIN classes c ON c.id=u.class_id WHERE u.id>0 ORDER BY u.class_id,u.id").all()
   if(!students.length){
    const login='preview_'+token().slice(0,12)
    create({login,password:token(),name:'体验学生'},false,1)
    students=db.prepare("SELECT u.id,u.class_id AS classId,json_extract(u.state,'$.name') AS name,c.name AS className FROM users u JOIN classes c ON c.id=u.class_id WHERE u.id>0 ORDER BY u.id").all()
   }
   id=(students.find(x=>x.id===v.studentId)||students.find(x=>x.classId===v.classId)||students[0]).id
  }
  const old=req.headers.authorization?.slice(7)
  if(sessions.get(old)?.preview&&sessions.get(old).portal===portal)sessions.delete(old)
  const now=Date.now()
  for(const [k,v] of sessions)if(v.expires<=now)sessions.delete(k)
  const k=token()
  sessions.set(k,{id,portal,expires:now+12*3600000,preview:true})
  return send({key:k,id,students})
 }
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
 return send(makeFormalSession(req,res,u.id,portal))
 }}
 const k=requestKey(req,portal),session=getSession(k)
 if(!session){if(!req.headers.authorization||k===cookieKey(req,portal))setSessionCookie(req,res,portal,'',0);return send({error:'请重新登录'},401)}
 if(session.preview&&!previewRequest(req))return send({error:'联调会话仅限本机'},403)
 const id=session.id
 if(session.portal!==portal||teacher!==(id===-1))return send({error:"账号不属于此入口"},403)
 if(path==='/logout'){
  check(req.method==='POST','请使用退出登录操作')
  revokeSession(k)
  if(!session.preview){
   const ck=cookieKey(req,portal);if(ck&&ck!==k&&getSession(ck)?.id===id)revokeSession(ck)
   if(!ck||ck===k||!getSession(ck))setSessionCookie(req,res,portal,'',0)
  }
  if(!reader)seen.delete(id);return send({})
 }
 if(['/change-credentials','/change-login','/change-password'].includes(path)&&req.method==='POST'){
  check(portal==='student'&&id>0&&!session.preview,'请使用正式学生账号登录后修改账号与密码')
  const now=Date.now(),recent=(passwordAttempts.get(id)||[]).filter(x=>now-x<60000)
  check(recent.length<5,'尝试过多，请稍后再试');recent.push(now);passwordAttempts.set(id,recent)
  const current=limit(v.currentPassword,128),u=user(id)
  check(timingSafeEqual(scryptSync(current,u.salt,64),u.digest),'原密码不正确')
  const login=path==='/change-password'?u.login:credentials({login:v.login})
  const newPass=path==='/change-login'?'':limit(v.password,128)
  if(path==='/change-credentials')check(newPass===limit(v.confirm,128),'两次新密码不一致')
  if(path==='/change-password')check(newPass.length>0,'请输入新密码')
  check(login!==u.login||newPass.length>0||path==='/change-login','请至少修改一项')
  const existing=db.prepare('SELECT id FROM users WHERE login=?').get(login)
  check(!existing||existing.id===id,'这个账号已被使用')
  if(newPass){
   check(newPass!==current,'新密码不能与原密码相同')
   const digest=password({password:newPass})
   db.exec('BEGIN IMMEDIATE')
   try{db.prepare('UPDATE users SET login=?,salt=?,digest=? WHERE id=?').run(login,...digest,id);db.prepare('DELETE FROM auth_sessions WHERE user_id=?').run(id);db.exec('COMMIT')}catch(error){db.exec('ROLLBACK');throw error}
   revokeUserSessions(id);setSessionCookie(req,res,portal,'',0)
  }else db.prepare('UPDATE users SET login=? WHERE id=?').run(login,id)
  passwordAttempts.delete(id)
  return send({login,changed:true,passwordChanged:!!newPass})
 }
 if(path.startsWith('/material/')){
  check(req.method==='GET'&&!reader)
  const classId=teacher?Number(req.headers['x-class']):user(id).class_id
  const row=material(path,id,classId)
  res.setHeader('Content-Type',row.mime);return res.end(row.bytes)
 }
 if(path.startsWith('/art/')){
 const owner=id===-1?Number(req.headers['x-student']):id
 check(Number.isInteger(owner)&&owner>0)
 const b=picture(owner,path);res.setHeader('Content-Type',mime(b));return res.end(b)}
 if(reader){
  if(path==='/publication-info'&&req.method==='POST')return send(publicationInfo(id))
  if(path==='/publication-share'&&req.method==='POST')return send(makeBookShare(id,v))
  if(path==='/publication-revoke'&&req.method==='POST')return send(revokeBookShare(id,v))
  if(path==='/publication-download'&&req.method==='POST'){
   const html=makeOfflineBook(id,v)
   res.setHeader('Content-Type','text/html; charset=utf-8')
   res.setHeader('Content-Disposition','attachment; filename="picture-book.html"')
   res.setHeader('Content-Length',Buffer.byteLength(html));return res.end(html)
  }
  if(path==='/state'&&req.method==='POST')return send(readingBook(id))
  if(path==='/expo'&&req.method==='GET'){
   const classId=user(id).class_id
   const students=db.prepare('SELECT id,state FROM users WHERE class_id=? AND id>0 ORDER BY id').all(classId)
   return send({me:id,name:classroom(classId).name,planets:students.map(({id,state})=>{const {name,title}=JSON.parse(state);return {id,name,title}})})
  }
  const exhibit=path.match(/^\/expo\/(book|audio|art)\/([0-9]+)(?:\/([0-9]+)(?:\/(1|2))?)?$/)
  if(exhibit&&req.method==='GET'){
   const [,media,studentId,pageId,artNumber]=exhibit,owner=user(Number(studentId))
   if(!owner||owner.id<=0||owner.class_id!==user(id).class_id)return send({error:'这个星球不在你的班级里'},404)
   if(media==='book'&&pageId===undefined)return send(readingBook(owner.id))
   const page=Number(pageId),book=read(owner.id)
   if(pageId===undefined||!isBookPage(book,page)||media!=='art'&&artNumber!==undefined)return send({error:'找不到这个书页'},404)
   if(media==='audio')return sendRecording(res,owner.id,page,send)
   const p=book.pages[page],pic=artNumber==='2'&&templatePage(book,page)?p.templatePics[1]:artNumber==='2'?'':p.pic
   if(media==='art'&&pic){const b=picture(owner.id,pic);res.setHeader('Content-Type',mime(b));return res.end(b)}
   return send({error:'这一页还没有图片'},404)
  }
  if(!audioPage)return send({error:'此操作不属于绘本阅读页'},404)
  const page=Number(audioPage[1])
  check(isBookPage(read(id),page),'这页不在当前绘本里')
  if(req.method==='GET')return sendRecording(res,id,page,send)
  if(req.method!=='POST')return send({error:'请使用阅读页操作'},405)
  const {audio,audioType}=await readRecording(req)
  if(getSession(k)?.id!==session.id||getSession(k)?.portal!==session.portal)return send({error:'请重新登录'},401)
  check(isBookPage(read(id),page),'这页已收起，恢复页数后再保存录音')
  db.prepare(`INSERT INTO page_recordings VALUES(?,?,?,?)
   ON CONFLICT(student_id,page) DO UPDATE SET mime=excluded.mime,audio=excluded.audio`).run(id,page,audioType,audio)
  return send({recorded:true})
 }
 check(req.method==='POST')
 if(id===-1){
 if(path==='/curriculum')return send(curriculumView())
 if(path==='/create-class'){
  const name=limit(v.name,32).trim()
  check(name,'请填写班级名称')
  const result=db.prepare('INSERT INTO classes(name) VALUES(?) ON CONFLICT(name) DO NOTHING').run(name)
  check(result.changes===1,'这个班级名称已被使用')
  return send(teacherState(id,Number(result.lastInsertRowid)))
 }
 const classId=v.classId??1
 check(Number.isSafeInteger(classId)&&classroom(classId),'找不到这个班级')
 if(path==='/issue-certificate'){
  check(classroom(classId).active_lesson===8,'请先切换到第八课作品发布会')
  check(Number.isInteger(v.id)&&v.id>0&&user(v.id)?.class_id===classId,'学生不在当前班级')
  const name=limit(v.name??'',15).trim()
  check(name&&!/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(name),'请填写有效笔名（最多15字）')
  const old=certificateFor(v.id)
  if(old?.name===name)return send(teacherState(id,classId))
  check((old?.issuedAt??null)===(v.expectedIssuedAt??null),'奖状已更新，请重新打开后再确认')
  const issuedAt=Math.max(Date.now(),(old?.issuedAt??0)+1)
  db.prepare('INSERT INTO student_certificates(student_id,class_id,name,issued_at) VALUES(?,?,?,?) ON CONFLICT(student_id,class_id) DO UPDATE SET name=excluded.name,issued_at=excluded.issued_at').run(v.id,classId,name,issuedAt)
  return send(teacherState(id,classId))
 }
 if(path==='/issue-student'){
  const name=limit(v.name??'',15).trim()
  check(name,'请输入学生昵称')
  const customLogin=limit(v.login??'',24).trim()
  const login=customLogin||shortStudentLogin()
  // A cryptographically random, human-readable password; plaintext is returned to this
  // authenticated teacher only once. create() stores the scrypt hash, never the plaintext.
  const customPassword=limit(v.password??'',128)
  const pw=customPassword||generatedPassword()
  const normalized=credentials({login})
  const createdStudentId=create({login:normalized,name,password:pw},false,classId)
  return send({...teacherState(id,classId),createdStudentId,issuedAccount:{login:normalized,password:pw,name}})
 }
 if(path==='/preview-create'){
  check(session.preview&&previewRequest(req),'快速创建仅限本机教师联调')
  const name=limit(v.name,15).trim()
  check(name,'请输入学生昵称')
  const login=limit(v.login||'',24).trim()||shortStudentLogin()
  const createdStudentId=create({login,name,password:token()},false,classId)
  return send({...teacherState(id,classId),createdStudentId})
 }
 if(path==='/create')create(v,false,classId)
 else if(path==='/lesson'){
  check(validLesson(v.lesson))
  db.prepare("UPDATE classes SET active_lesson=?,active_step=1,practice_open=0,generation_open=0,task_override='',example_text='' WHERE id=? AND active_lesson<>?").run(v.lesson,classId,v.lesson)
 }
 else if(path==='/book-format'){
  check(typeof v.format==='string'&&Object.hasOwn(bookFormats,v.format),'请选择有效的绘本尺寸')
  db.prepare('UPDATE classes SET book_format=? WHERE id=?').run(v.format,classId)
 }
 else if(path==='/classroom-control'){
  check(typeof v.practiceOpen==='boolean')
  const generationOpen=v.practiceOpen&&drawKinds.includes(activeStep(classroom(classId)).kind)
  db.prepare('UPDATE classes SET practice_open=?,generation_open=? WHERE id=?').run(+v.practiceOpen,+generationOpen,classId)
 }
 else if(path==='/course-plan'){
  const c=classroom(classId)
  check(validLesson(v.lesson),'找不到此课程')
  return send({lesson:v.lesson,steps:lessonSteps(c,v.lesson).map(step=>({...step,referenceLabels:Object.fromEntries(step.refs.map(p=>[p,materialLabel(p)]))}))})
 }
 else if(path==='/activate-step'){
  const c=classroom(classId)
  check(validLesson(v.lesson)&&lessonSteps(c,v.lesson).some(x=>x.id===v.stepId),'找不到此教学环节')
  if(c.active_lesson!==v.lesson){
   db.prepare("UPDATE classes SET active_lesson=?,active_step=?,practice_open=0,generation_open=0,task_override='',example_text='' WHERE id=?").run(v.lesson,v.stepId,classId)
  }else{
   db.prepare('UPDATE classes SET active_step=?,practice_open=0,generation_open=0 WHERE id=? AND active_step<>?').run(v.stepId,classId,v.stepId)
  }
 }
 else if(path==='/feedback'){
  check(Number.isSafeInteger(v.id)&&v.id>0&&user(v.id)?.class_id===classId,'学生不在当前班级')
  const room=classroomFields(classroom(classId)),student=read(v.id)
  check((v.lesson===undefined||v.lesson===room.activeLesson)&&(v.stepId===undefined||v.stepId===room.step.id),'课堂环节已切换，请重新打开学生详情')
  const text=limit(v.text,300).trim(),page=v.page??null
  check(text,'请填写反馈内容')
  if(page!==null)check([...bookKinds,'read'].includes(room.step.kind)&&Number.isSafeInteger(page)&&isBookPage(student,page),'找不到本课的书页')
  db.prepare(`INSERT INTO teacher_feedback(student_id,class_id,lesson,step_id,page,text,at) VALUES(?,?,?,?,?,?,?)
   ON CONFLICT(student_id,class_id,lesson,step_id) DO UPDATE SET page=excluded.page,text=excluded.text,at=excluded.at`)
   .run(v.id,classId,room.activeLesson,room.step.id,page,text,Date.now())
 }
 else if(path==='/resolve-help'){
  check(Number.isInteger(v.id)&&user(v.id)?.class_id===classId,'学生不在当前班级')
  const work=read(v.id);work.help=false;save(work)
 }
 else if(path==='/upload-material')return send(putMaterial(id,classId,v))
 else if(path==='/step-save'){
  check(validLesson(v.lesson)&&Number.isSafeInteger(v.stepId)&&v.stepId>=1&&v.stepId<=20,'环节不正确')
  const c=classroom(classId),steps=lessonSteps(c,v.lesson)
  check(steps.some(a=>a.id===v.stepId)||v.stepId===steps.at(-1).id+1,'请按顺序添加环节')
  check(['image','text','character','outline','book','read'].includes(v.kind),'请选择练习类型')
  const prior=steps.find(x=>x.id===v.stepId)
   const step={title:limit(v.title,40).trim()||'课堂任务',kind:v.kind,task:limit(v.task,400),example:limit(v.example,300),examples:validateRefs(v.examples,-1,classId,6),refs:validateRefs(v.refs,-1,classId,6),slots:validSlots(v.slots??prior?.slots??[]),teaching:validTeaching(v.teaching??prior?.teaching??[])}
  check([...step.examples,...step.refs].every(p=>material(p,-1,classId).owner===-1),'请使用老师上传的素材')
  // Preserve initial step when appending to a previously unconfigured lesson.
  if(v.stepId>1&&!db.prepare('SELECT 1 FROM lesson_steps WHERE class_id=? AND lesson=? AND step=1').get(classId,v.lesson)){
   db.prepare('INSERT INTO lesson_steps VALUES(?,?,?,?)').run(classId,v.lesson,1,JSON.stringify(steps[0]))
  }
  db.prepare('INSERT OR REPLACE INTO lesson_steps VALUES(?,?,?,?)').run(classId,v.lesson,v.stepId,JSON.stringify(step))
  if(c.active_lesson===v.lesson&&c.active_step===v.stepId&&steps.find(x=>x.id===v.stepId)?.kind!==v.kind)db.prepare('UPDATE classes SET practice_open=0,generation_open=0 WHERE id=?').run(classId)
 }
 else if(path==='/step-select'){
  const c=classroom(classId)
  check(v.lesson===c.active_lesson&&lessonSteps(c).some(x=>x.id===v.stepId),'找不到这个环节')
  db.prepare('UPDATE classes SET active_step=?,practice_open=0,generation_open=0 WHERE id=? AND active_step<>?').run(v.stepId,classId,v.stepId)
 }
 else if(path==='/assignment'){
  check(v.lesson===classroom(classId).active_lesson,'课堂已切换，请重试')
  db.prepare('UPDATE classes SET task_override=?,example_text=? WHERE id=?').run(limit(v.task,400),limit(v.example,300),classId)
 }
 else if(path==='/quota'){
 check(Number.isInteger(v.id)&&user(v.id)?.class_id===classId&&!busy.has(v.id),'学生不在当前班级或仍在画画')
 check(Number.isInteger(v.total)&&v.total>=read(v.id).used&&v.total<=10000,'总额度需为整数且不能低于已用张数')
 db.prepare('INSERT OR REPLACE INTO quotas VALUES(?,?)').run(v.id,v.total)
 }else if(path==='/rename-student'){
  check(Number.isInteger(v.id)&&v.id>0&&user(v.id)?.class_id===classId,'学生不在当前班级')
  const login=credentials({login:v.login})
  const existing=db.prepare('SELECT id FROM users WHERE login=?').get(login)
  check(!existing||existing.id===v.id,'这个账号已被使用')
  db.prepare('UPDATE users SET login=? WHERE id=? AND class_id=?').run(login,v.id,classId)
  // Identity is the immutable student ID; works, password, quota and active sessions stay intact.
 }else if(path==='/reset'){
 check(Number.isInteger(v.id)&&user(v.id)?.class_id===classId,'学生不在当前班级')
 const pw=v.auto===true?generatedPassword():v.password,digest=password({password:pw})
 db.exec('BEGIN IMMEDIATE')
 try{db.prepare('UPDATE users SET salt=?,digest=? WHERE id=?').run(...digest,v.id);db.prepare('DELETE FROM auth_sessions WHERE user_id=?').run(v.id);db.exec('COMMIT')}catch(error){db.exec('ROLLBACK');throw error}
 revokeUserSessions(v.id)
 if(v.auto===true)return send({...teacherState(id,classId),issuedAccount:{login:user(v.id).login,name:read(v.id).name,password:pw}})
 }else check(path==='/state')
 return send(teacherState(id,classId))}
 seen.set(id,Date.now())
 if(path==='/certificate')return send({certificate:certificateFor(id)})
 if(path==='/portfolio'){
  const bytes=portfolioZip(read(id));res.writeHead(200,{'Content-Type':'application/zip','Content-Length':bytes.length,'Content-Disposition':"attachment; filename=portfolio.zip"});return res.end(bytes)
 }
 if(path==='/studio-state')return send(studioView(id))
 if(path==='/studio-reference'){check(!busy.has(id),'图片还在生成，请稍等');return send(putMaterial(id,user(id).class_id,v))}
 if(path==='/studio-generate')return send(await studioGenerate(id,v))
 if(['/studio-save','/studio-book-create','/studio-book-add','/studio-book-page'].includes(path))return send(studioMutate(id,path,v))
 if(path==='/ping'){
  const s=read(id)
  return send({certificate:certificateFor(id),pending:busy.get(id)||0,pendingPages:pendingPages(id),pendingSlots:pendingSlots(id),bookJobRevision,quota:quota(id),used:s.used,innerPages:s.innerPages,pageOrder:bookPageIds(s),bodyOrder:bodyPageIds(s),bookSchema:s.bookSchema,outlineProgress:bookProgress(s,'outline'),bookProgress:bookProgress(s,'book'),help:s.help,...assignmentStatus(s),...studentClass(id)})
 }
 const room=studentClass(id)
 if(v.lessonContext!==undefined&&path!=='/state'&&!(path==='/edit'&&v.field==='help'))check(v.lessonContext===room.activeLesson,'课堂已切换，请完成新任务')
 if(path!=='/state'&&!(path==='/edit'&&v.field==='help'))check(room.practiceOpen,'老师还没有开放练习，请先听课')
 if(path==='/draw'){
  check(room.generationOpen,'老师还没有开放生图')
  check(v.page<0||!fixedBook(read(id)),'请在绘本工作台生成正式书页')
  check((room.activeLesson===2&&v.page===practicePage)||(room.activeLesson===3&&v.page===-1)||(room.activeLesson===6&&isBodyPage(read(id),v.page)),'请使用当前课的生图工作台')
  const count=await generate(id,v);return send({count,...status(id),...studentClass(id)})
 }
 if(path==='/upload-material'){
  check(v.lesson===room.activeLesson&&v.stepId===room.step.id,'课堂环节已切换')
  return send(putMaterial(id,user(id).class_id,v))
 }
 if(path==='/step-generate'){
  const count=await generateStep(id,room,v)
  return send({count,...status(id),...studentClass(id)})
 }
 if(path==='/book-page-generate'){
  const count=await generateBookPage(id,room,v)
  return send({count,...status(id),...studentClass(id)})
 }
 const s=read(id)
 if(path==='/book-page-work'||path==='/book-meta'||path==='/book-submit'||path==='/book-page-edit'){
  assertBookContext(room,v)
  if(path==='/book-page-work')check((!busy.has(id)||bookBusy.has(id))&&!pendingBookPage(id,v.page),'这一页正在生成，请稍等')
  else check(!busy.has(id),'有书页正在生成，请稍等')
  if(path==='/book-page-work')updateBookPage(s,room,v)
  if(path==='/book-page-edit')editBookStructure(s,v)
  if(path==='/book-meta'){
   const meta=mergeExpected(v,s,['title','innerPages','bookStyle','storyIdea'])
   if(v.storyIdea!==undefined&&(v.expected===undefined||Object.hasOwn(v.expected,'storyIdea'))){check(fixedBook(s)&&room.step.kind==='outline','只可以在故事分镜课修改故事构思');s.storyIdea=templateText(meta.storyIdea,1000)}
   if(meta.title!==undefined&&(v.expected===undefined||Object.hasOwn(v.expected,'title'))){
    const title=limit(meta.title,36).trim()||'我的第一本书'
    check(!fixedBook(s)||room.step.kind==='book'||title===s.title,'第7课绘本创作时再设置书名')
    s.title=title
   }
   if(meta.bookStyle!==undefined&&(v.expected===undefined||Object.hasOwn(v.expected,'bookStyle'))){
    const style=limit(meta.bookStyle,150).trim()
    check(!fixedBook(s)||room.step.kind==='book'||style===s.bookStyle,'第7课绘本创作时再设置画风')
    s.bookStyle=style
   }
   if(meta.innerPages!==undefined&&(v.expected===undefined||Object.hasOwn(v.expected,'innerPages'))){check(Number.isInteger(meta.innerPages)&&meta.innerPages>=1&&meta.innerPages<=24,'请选择 1 到 24 页正文');resizeBook(s,meta.innerPages)}
  }
  if(path==='/book-submit'){
   const progress=bookProgress(s,room.step.kind)
   check(progress.total>0&&progress.done===progress.total,room.step.kind==='outline'?(fixedBook(s)?'请先完成11页分镜的故事文字和画面描述':'请先完成每页正文的故事文字'):(fixedBook(s)?'请先完成全部16页绘本':'请先完成每页正文的插画和文字，纯图页可不填文字'))
   const w=getStepWork(s,room)
   w.submitted={kind:room.step.kind,prompt:s.title,pic:s.pages[0].pic||bodyPageIds(s).map(i=>s.pages[i].pic).find(Boolean)||'',refs:[],progress,book:bookSnapshot(s,room.step.kind),submittedAt:Date.now()}
  }
  save(s)
 }else if(path==='/step-work'||path==='/step-submit'){
  check(!fixedBook(s)||!bookKinds.includes(room.step.kind),'请在故事分镜或绘本工作台完成本课')
  const sl=slotOf(room.step,v),k=slotKey(room.activeLesson,room.step.id,sl?.id)
  check((!busy.has(id)||slotBusy.has(id))&&!pendingSlots(id).includes(k),'这张作品正在生成，请稍等')
  const work=updateStepWork(s,room,v)
  if(path==='/step-submit'){
   check(work.prompt.trim(),'请先填写提示词或答案')
   const result=work.history.find(x=>x.id===work.selected)
   if(['image','character'].includes(room.step.kind))check(result&&(!mode(id)||result.live),'请选择一张本环节生成的图片')
   work.submitted={prompt:result?.prompt??work.prompt,refs:[...(result?.refs??work.refs)],pic:result?.pic||'',heroRef:result?.heroRef||'',draft:{prompt:work.prompt,refs:[...work.refs],useHero:!!work.useHero,selected:work.selected||''},submittedAt:Date.now()}
   if(room.step.kind==='character'&&slotMode(room.step,sl)==='character'){const hero=s.characters[0];hero.ref=result.pic;hero.description=result.prompt.slice(0,160);s.ref=hero.ref;s.hero=hero.description;s.characterId=hero.id}
   if(sl){const all=slotsOf(room.step),submitted=all.map(x=>s.stepWork[slotKey(room.activeLesson,room.step.id,x.id)]?.submitted);const parent=getStepWork(s,room);if(parent.submitted&&!parent.submitted.slots)parent.legacySubmitted??=parent.submitted;parent.submitted=submitted.every(Boolean)?{...submitted[0],kind:room.step.kind,slots:all.map((x,i)=>({...submitted[i],id:x.id,label:x.label})),submittedAt:Date.now()}:null}
  }
  save(s)
 }else if(path==='/edit'){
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
 else if(['name','title'].includes(field)){
  check(field!=='title'||!fixedBook(s),'请在绘本工作台设置书名')
  s[field]=limit(value,{name:15,title:36}[field])
 }
 else if(field==='hero'||field==='characterName'){
  const character=characterById(s,v.characterId??s.characterId)
  if(field==='characterName')character.name=limit(value,24)
  else{
   character.description=limit(value,160)
   if(character.id===1)s.hero=value
  }
 }
 else if(field==='cast'&&page>=0){check(!fixedBook(s),'请在绘本工作台选择参考图');saveCast(s,page,value)}
 else if(field==='text'&&page>=0){check(!fixedBook(s),'请在对应故事分镜或绘本工作台编辑');s.pages[page].text=limit(value,300)}
 else if(field==='prompt'&&page>=0){check(!fixedBook(s),'请在对应故事分镜或绘本工作台编辑');s.pages[page].prompt=limit(value,300);s.pages[page].promptSource='manual'}
 else if(field==='prompt'&&page===practicePage)s.practice.prompt=limit(value,300)
 else if(field==='lessonDraft'){
  check(validLesson(v.lesson)&&v.lesson===room.activeLesson,'请完成老师正在上的课程')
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
 else{check(!fixedBook(s),'请在绘本工作台选择插画');s.pages[page].pic=value}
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
  check(v.lesson===room.activeLesson,'请提交当前课堂任务')
  check(!fixedBook(s)||!bookKinds.includes(room.step.kind),'请在故事分镜或绘本工作台提交')
  submitLesson(s,v.lesson,v.page,v.characterId)
  save(s)
 }else check(path==='/state')
 send({...status(id),...studentClass(id)})
 }catch(e){send({error:/^[\u4e00-\u9fff]/.test(e.message)?e.message:'操作失败，请检查连接并重试'},400)}
})
server.listen(port,classHost,()=>{
 const base='http://127.0.0.1:'+server.address().port+'/'
 console.log(base)
 if(process.env.OPEN_CLASS==='1')import('node:child_process').then(({spawn})=>spawn('explorer.exe',[base],{windowsHide:true}))
})






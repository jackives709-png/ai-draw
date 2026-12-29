// Only synthetic temporary databases: preserved V23 legacy-book regression fixtures.
const {DatabaseSync}=require('node:sqlite')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict')
module.exports=function legacyBookFixture(dir,login){
 const target=fs.realpathSync(dir),temp=fs.realpathSync(os.tmpdir())
 const rel=path.relative(temp,target)
 assert.ok(rel&&!rel.startsWith('..')&&!path.isAbsolute(rel)&&/^(driver-|class-test-)/.test(path.basename(target)),'legacy fixture must be a disposable test database')
 const db=new DatabaseSync(path.join(target,'accounts.db'))
 try{
  const row=db.prepare('SELECT id,state FROM users WHERE login=? AND id>0').get(login)
  assert.ok(row,'synthetic student missing')
  const s=JSON.parse(row.state)
  for(const name of ['bookSchema','pageKinds','specialPageIds','storyIdea','outlineProgress','bookProgress','outlinePage','outlinePageId','bookInitialized','bookVersion','bookTemplate'])delete s[name]
  s.title='旧版测试绘本'
  s.innerPages=6;s.bodyOrder=[1,2,3,4,5,6];s.archivedPageIds=[7,8,9,10];s.page=0;s.lastBookPage=0
  s.pages=Array.from({length:12},()=>({text:'',prompt:'',pic:''}))
  db.prepare('UPDATE users SET state=? WHERE id=?').run(JSON.stringify(s),row.id)
 }finally{db.close()}
}

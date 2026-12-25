import os,pathlib,tempfile,subprocess,requests,base64,time
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).resolve().parent.parent
out=pathlib.Path.home()/"Downloads"/"ai-draw-ui-audit"
out.mkdir(exist_ok=True)
with tempfile.TemporaryDirectory(prefix="little-planet-v23-integrated-") as tmp:
 env=dict(os.environ,CLASS_DATA=tmp,PORT="0",OPEN_CLASS="0",CLASS_HOST="127.0.0.1",CLASS_USE_LESSON_KEY="0",CLASS_LOCAL_PREVIEW="0",IMAGE_API_KEY="",IMAGE_KEY_FILE="")
 proc=subprocess.Popen(["node","server.mjs"],cwd=root/'backend',env=env,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,encoding="utf8")
 try:
  url=proc.stdout.readline().strip().rstrip("/")
  def api(portal,action,body={},key=""):
   response=requests.post(url+"/"+portal+"/"+action,json=body,headers={"Authorization":"Bearer "+key},timeout=10)
   result=response.json()
   assert response.ok,(portal,action,response.status_code,result)
   return result
  t=api("teacher","setup",{"login":"test_teacher","password":"test-only-123"})["key"]
  student_data={"login":"test_student","password":"test-only-456","name":"小兔"}
  api("teacher","create",student_data,t)
  k=api("student","login",student_data)["key"]
  kr=api("reader","login",student_data)["key"]
  api("teacher","create",{"login":"test_other","password":"test-only-456","name":"小象"},t)
  def activate(lesson):
   api("teacher","activate-step",{"lesson":lesson,"stepId":1},t)
   api("teacher","classroom-control",{"practiceOpen":True},t)
  def upload(file,label):
   return api("teacher","upload-material",{"data":base64.b64encode((root/"frontend"/file).read_bytes()).decode(),"label":label},t)["path"]
  scene=upload("demo-scene-1.jpg","示例")
  api("teacher","step-save",{"lesson":3,"stepId":1,"title":"给自己的星球设计一位居民","kind":"character","task":"给自己的星球设计一位居民。","example":"参考角色三视图。","examples":[],"refs":[]},t)
  activate(3)
  with sync_playwright() as pw:
   browser=pw.chromium.launch(channel="msedge",headless=True)
   errors=[]
   def new_tab(portal,key,size=(1280,720)):
    ctx=browser.new_context(viewport={"width":size[0],"height":size[1]})
    ctx.add_init_script(script=f"sessionStorage.setItem({portal+'Session'!r},{key!r})")
    ctx.route("**/*",lambda r:r.continue_() if r.request.url.startswith(url+"/") and r.request.resource_type!="media" else r.abort())
    tab=ctx.new_page();tab.set_default_timeout(8000);tab.on("pageerror",lambda e:errors.append(str(e)));tab.goto(url+"/"+portal+"/")
    return ctx,tab
   def check_view(tab,path):
    tab.wait_for_timeout(600)
    broken=tab.locator('img').evaluate_all("els=>els.filter(e=>e.getBoundingClientRect().width>0&&(!e.complete||e.naturalWidth===0)).map(e=>e.getAttribute('src')||e.dataset.src)")
    assert not broken,broken
    assert tab.evaluate("document.documentElement.scrollWidth <= innerWidth")
    tab.screenshot(path=str(out/path),animations='disabled')
   ctx,student=new_tab("student",k)
   student.locator("#work-prompt").wait_for()
   def fail_save(route): route.abort("failed")
   ctx.route("**/student/step-work",fail_save)
   student.locator("#work-prompt").fill("戴红围巾的兔子在森林里散步")
   student.locator("[data-act=draft-retry]").wait_for(timeout=10000)
   assert api("student","state",{},k)["stepWork"].get("3:1",{}).get("prompt","")!="戴红围巾的兔子在森林里散步"
   check_view(student,"131-v23-save-failed.png")
   student.reload();student.locator("#work-prompt").wait_for()
   assert student.locator("#work-prompt").input_value()=="戴红围巾的兔子在森林里散步"
   ctx.unroute("**/student/step-work",fail_save)
   try:
    if student.locator("[data-act=draft-retry]").is_visible():student.locator("[data-act=draft-retry]").click(timeout=1200)
   except Exception:pass # auto retry may remove button before click
   for _ in range(20):
    if api("student","state",{},k)["stepWork"].get("3:1",{}).get("prompt","")=="戴红围巾的兔子在森林里散步":break
    student.wait_for_timeout(250)
   assert api("student","state",{},k)["stepWork"]["3:1"]["prompt"]=="戴红围巾的兔子在森林里散步"
   student.locator("[data-act=step-draw]").click()
   student.locator(".studio-preview img").wait_for(timeout=10000)
   student.locator("[data-act=step-submit]").click()
   student.wait_for_timeout(900)
   assert api("student","state",{},k)["stepWork"]["3:1"]["submitted"]
   check_view(student,"131-v23-student-character.png")
   print("PASS student offline draft, reload and submit",flush=True)
   activate(5)
   api("student","book-meta",{"lesson":5,"stepId":1,"innerPages":2,"title":"星光森林探险"},k)
   for i,story in [(1,"小兔看到星星"),(2,"小兔遇到朋友")]:
    api("student","book-page-work",{"lesson":5,"stepId":1,"page":i,"text":story},k)
   api("student","book-submit",{"lesson":5,"stepId":1},k)
   api("teacher","step-save",{"lesson":6,"stepId":1,"title":"逐页创作","kind":"book","task":"给每页故事配上插画，选出喜欢的图片。","example":"主角在星光森林探险。","examples":[scene],"refs":[]},t)
   activate(6)
   api("teacher","book-format",{"format":"a4portrait"},t)
   payload={"lesson":6,"stepId":1,"page":1,"text":"小兔看到星星","prompt":"戴红围巾的小兔","refs":[],"useHero":True,"layout":"bottom","selected":""}
   api("student","book-page-generate",payload,k)
   student.reload();student.locator(".book-studio").wait_for()
   student.locator("[data-act=book-next-missing]").click()
   assert student.locator(".book-canvas-heading h2").inner_text()=="第 2 页"
   check_view(student,"131-v23-book-missing.png")
   # Additional teacher feedback / snapshot and reader tests inserted once selectors are known.
   sid=api("student","state",{},k)["id"]
   tch,teacher=new_tab("teacher",t,(1920,1080))
   teacher.locator(".student-row").first.wait_for()
   teacher.locator('[data-act="teacher-filter:unfinished"]').click()
   assert teacher.locator(".student-row").count()==2
   teacher.locator('[data-act="teacher-filter:all"]').click()
   teacher.locator(f'[data-act="student-lesson:{sid}"]').click()
   teacher.locator("#teacher-feedback-page").select_option("2")
   teacher.locator("#teacher-feedback-text").fill("第二页加上一颗发光的星星。")
   teacher.locator("#teacher-feedback-form button[type=submit]").click()
   teacher.locator(".teacher-feedback-last").wait_for()
   assert "第二页加上一颗发光的星星" in teacher.locator(".teacher-feedback-last").inner_text()
   student.locator("#student-feedback").wait_for(timeout=12000)
   assert "第二页加上一颗发光的星星" in student.locator("#student-feedback").inner_text()
   check_view(student,"131-v23-student-feedback.png")
   api("student","book-page-generate",{**payload,"page":2,"text":"小兔遇到朋友","prompt":"小兔和朋友在森林散步"},k)
   submitted=api("student","book-submit",{"lesson":6,"stepId":1},k)
   snapshot=submitted["stepWork"]["6:1"]["submitted"]["book"]
   actual=api("student","state",{},k)["pages"][2]
   api("student","book-page-work",{**payload,"page":2,"selected":actual["selected"],"text":"这是后续草稿修改","prompt":actual["prompt"]},k)
   teacher_state=api("teacher","state",{},t)["students"][0]
   assert teacher_state["submissionChanged"]
   assert teacher_state["stepWork"]["6:1"]["submitted"]["book"]==snapshot
   assert teacher_state["pages"][2]["text"]=="这是后续草稿修改"
   teacher.reload()
   teacher.locator(".student-row").first.wait_for()
   check_view(teacher,"131-v23-teacher-console.png")
   teacher.locator(f'[data-act="student-lesson:{sid}"]').click()
   teacher.locator("dialog[data-kind=detail]").wait_for()
   check_view(teacher,"131-v23-teacher-detail.png")
   assert teacher.locator(".teacher-version.formal").is_visible()
   assert teacher.locator(".teacher-version.draft").is_visible()
   teacher.locator(f'[data-act="teacher-submitted-book:{sid}"]').click()
   teacher.locator('dialog[data-kind="teacher-book"]').wait_for()
   teacher.locator('#teacher-book-page').select_option(label='第 2 页')
   assert "小兔遇到朋友" in teacher.locator(".modal-page-visual").inner_text()
   assert "这是后续草稿修改" not in teacher.locator(".modal-page-visual").inner_text()
   check_view(teacher,"131-v23-formal-snapshot.png")
   print("PASS teacher filters, feedback and immutable snapshot",flush=True)
   rctx,reader=new_tab("reader",kr)
   reader.locator("#reading-pane:not([hidden])").wait_for()
   check_view(reader,"131-v23-reader.png")
   assert not reader.locator("#record").is_visible()
   reader.locator("#recording-mode").click()
   assert reader.locator("#record").is_visible()
   reader.locator("#reading-mode").click()
   assert not reader.locator("#record").is_visible()
   reader.evaluate("() => {window.__didPrint=false;window.print=()=>{window.__printPages=[...document.querySelectorAll('#print-book .print-sheet')].map(x=>x.dataset.pageId);window.__didPrint=true}}")
   reader.locator("#export-book").click()
   for _ in range(40):
    if reader.evaluate("() => window.__didPrint===true"):break
    reader.wait_for_timeout(250)
   assert reader.evaluate("() => window.__didPrint===true"),reader.locator("#reader-status").inner_text()
   printed=reader.evaluate("window.__printPages")
   print("exported page IDs",printed,flush=True)
   assert printed==[str(p['id']) for p in snapshot['pages']],printed
   print("PASS integrated reader mode and print export",flush=True)
   assert not errors,errors
   browser.close()
 finally:proc.terminate();proc.wait(timeout=5)


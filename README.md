# AI Driver

小小星球课堂 V23 的联合开发整合版（修订 14）。一个后端，学生端、教师端、有声绘本、自由创作与同班博览会共享账号、班级、额度与素材权限。

## 目录
- frontend/：三端页面及自由创作、博览会、课程素材索引。
- backend/：Node.js 24 + SQLite、课堂 API、统一 AI 调用和绘本排版。
- curriculum/：正式八节课程索引与可编辑课堂模板（163页教学内容、讲稿、任务及创作位），不包含原始 PPT、Word 课件。
- tests/：原 V23 回归及整合功能校验。
- tools/：离线旧数据复制工具。
- data/：本机私有运行数据，永不提交。

## 本机启动
安装 Node.js 24+，从项目根目录双击「启动学生端.cmd」「启动教师端.cmd」或「启动有声绘本.cmd」。默认 8792，启动脚本确认返回 AI Driver 集成标识，避免误打开旧 V23 服务。旧工程仍可独立运行。需更换端口时设置 CLASS_PORT。首次从教师端初始化，默认仅绑定 127.0.0.1；公开部署必须关闭本机免登录预览并配置正式认证与网络安全，不应直接对外开放。

- 学生端 /student/，自由创作 /studio/
- 教师端 /teacher/，课程素材索引 /curriculum/
- 有声绘本 /reader/，同班博览会 /expo/

自由创作有独立的候选图、参考图和绘本草稿，沿用课堂生图开关、真实张数确认与同一额度，不修改课程作业。博览会只通过已认证的阅读端访问同班作品；支持稳定页 ID 和录音。
外部生图仅由后端使用运行环境的 IMAGE_API_KEY 或 IMAGE_KEY_FILE；没有密钥时是演示模式，真实提供商未在回归中调用。
CLASS_CURRICULUM_ROOT 可指向独立的最终版 8 节课课件所在目录，用于本机素材索引；课堂模板已内置，不依赖原始文档。教师通过课程与备课选择环节、编辑预设，并通过听课/练习控制学生端。学生在教师开放的当前课程内创作，作品可跨课引用；绘本画风由学生选择，内页字形参考已随程序内置，可由 BOOK_BODY_FONT_REFERENCE 指向核准的替代参考图。第8课支持作品集及电子奖状下载。

教师端「班级管理 → 新建学生账号」可只填昵称，系统自动生成六位数字账号与安全密码，也可自定义。创建时一次展示登录信息，关闭后不再显示明文；忘记密码可重置，教师可在学生详情修改登录账号，学生ID、原密码、作品、额度保留。本机联调保留免登录模式，`/student/?login=1&fresh=1` 可独立打开正式学生登录页，不影响教师端；正式部署仍必须关闭免登录。

正式账号登录使用 HttpOnly、SameSite=Strict 的分角色持久 Cookie，教师7天、学生及阅读端30天（到期重新登录）。服务端仅保存会话令牌的 SHA-256 哈希；退出或重置、修改密码后旧会话失效。学生在「我的主页 → 账号与设置」可在同一个入口自行修改登录账号或密码，也可同时修改（仅验证一次当前密码）；教师可重置并生成新密码，但不读取旧密码。联调模式与正式登录隔离；正式部署仅允许 HTTPS，反向代理需保留原 Host。正式学生端 /student/?login=1，教师端 /teacher/?login=1；追加 fresh=1 会清除该入口的正式登录状态。

## 数据迁移（先复制再验收）
1. 停止原工程的编辑与录音，备份。不要覆盖原数据库。
2. 执行 python tools/copy-legacy-data.py <旧 classroom/data> <新的独立数据目录>
3. 设置 CLASS_DATA 指向新目录，启动 AI Driver。V23 的已有结构兼容逻辑会在副本上添加新字段和表；确认旧账号、绘本、图片、录音与额度，再切换正式数据目录。
4. 旧单页生图工具的浏览器 IndexedDB 账户与图片历史并不等于 SQLite 课堂数据。暂不自动迁移这些记录，保留原页面；后续按明确的导出格式处理，而非复制整个浏览器配置。

## 测试与 Git
执行 node tests/check.cjs、node tests/course-template-integration.cjs、node tests/book-typography.cjs、node tests/book-concurrency.cjs、node tests/image-integration.cjs。账号发放及正式登录浏览器测试：node tests/student-account-issuance.cjs。持久会话回归：node tests/persistent-session.cjs、node tests/persistent-session-ui.cjs。使用临时数据库及模拟生图，覆盖权限、模板、并发、素材复用、字体与绘本。Windows 有 Edge 时可额外运行 node tests/course-template-ui.cjs 和 node tests/book-concurrency-ui.cjs，验证实际页面交互。
tests/ui-check-v23.py 需要 Python requests/playwright；运行前准备相应依赖。实际云生图、儿童真实操作与公开部署仍需独立验收。
提交前检查 git diff --cached 和 git ls-files，禁止将真实学生数据、账号信息、课件原稿、密钥、Cookie、录音与私人图片放入公开仓库。合并分支经过双方复审后再合入 main。

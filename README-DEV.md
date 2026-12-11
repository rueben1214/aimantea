# 华夏荣耀教学平台 · 开发说明

> 基于开源项目 [openlearn-next](https://gitee.com/aymwoo/openlearn-next) 的二次开发分支。
> 本文档面向本项目的开发者（含 AI 助手），记录环境、启动、仓库流程与二开边界。
> 项目对外名称暂定「华夏荣耀教学平台」，如需更名请同步修改本标题。

---

## 一、仓库拓扑

| 角色 | 地址 | 权限 |
| --- | --- | --- |
| `origin` | `https://github.com/rueben1214/aimantea.git` | 读写，**教师端二开全部提交推这里** |
| `company` | `https://github.com/xfdcns/aiiama-saas.git` | **不推送**，仅作历史参考 |
| `upstream` | `https://gitee.com/aymwoo/openlearn-next.git` | **只读**，仅用于吸收上游更新 |

- `aimantea` 是从 `openlearn-next` v0.8.1 提取的**独立快照仓库**，历史从基线提交重新起算。
- 原有 1963 条上游历史保留在本地标签 `legacy-main` 上，不再推送。
- **二开代码永远不能反向推到 gitee**（那是公开仓库）。
- **本机推送依赖本地代理**：仓库级已配置 `http.proxy = http://127.0.0.1:7897`。
  代理未开启时 `git push` 会报 `Connection was reset`；端口变化时同步修改该配置。

---

## 二、环境要求

| 项目 | 要求 | 说明 |
| --- | --- | --- |
| Node.js | **24.x** | 由仓库根 `.nvmrc` 锁定，低于 24 会出现依赖编译差异 |
| 包管理器 | pnpm | 版本见 `package.json` 的 `packageManager` 字段 |
| 系统 | Windows / Linux / macOS 均可 | Windows 下用 PowerShell |

检查命令：

```powershell
node -v      # 期望 v24.x
pnpm -v
```

---

## 三、首次初始化

**1. 复制环境变量模板**

```powershell
Copy-Item .env.example .env
```

在 `.env` 中写入（**数据目录必须在仓库外**，否则会被 git 跟踪或被误提交）：

```
OPENLEARN_DB_PATH=D:\openlearn-data\educational_os.db
OPENLEARN_DATA_DIR=D:\openlearn-data
```

**2. 安装依赖**

```powershell
pnpm install
```

> 国内网络若 `better-sqlite3` 预编译包拉取失败，仓库根 `.npmrc` 已配置 npmmirror 镜像，无需手工改。

**3. 灌入演示数据（可选，但推荐）**

```powershell
pnpm db:seed
```

---

## 四、启动开发服务

**推荐方式**（自动把系统 Node 24 放到 PATH 最前，并固定 9000 端口）：

```powershell
.\dev.ps1
```

**手动方式**：

```powershell
$env:PATH = 'C:\Program Files\nodejs;' + $env:PATH   # 关键：确保用的是系统 Node 24
$env:PORT = 9000
pnpm dev
```

> **为什么要显式指定 PATH**：本机 PATH 里存在其它运行环境自带的 Node 22（例如编辑器/沙箱运行时），
> 它会抢在系统 Node 前面，导致 `node -v` 显示 22、`better-sqlite3` 报 ABI 不匹配（ABI 127 vs 137）。
> 显式前置 `C:\Program Files\nodejs` 可确保运行时是 24.x。
>
> 若出现 `native-module-abi` 报错，执行一次 `pnpm rebuild better-sqlite3` 即可。

- 访问地址：<http://localhost:9000>
- 健康检查：<http://localhost:9000/health> 应返回 `{"status":"ok",...}`
- 演示教师账号：`demo_teacher` / `Demo@2026`
- 热门入口：<http://localhost:9000/#/dashboard>

**注意**：`$env:PORT=9000` 只对当前 PowerShell 会话生效。新开窗口需要重新设置。

---

## 五、端口约定

| 场景 | 端口 | 说明 |
| --- | --- | --- |
| 本地开发（`pnpm dev`） | **9000** | 默认、日常使用 |
| Docker 容器 | **9000** | 与开发端口互斥，二者不能同时起 |

规则：

- 起容器前先停 dev，或把容器映射到别的端口。
- 容器名 `openlearn-next-app-1`，对应 `docker-compose.yml`。
- 停容器：`docker stop openlearn-next-app-1`（保留不删，可 `docker start` 恢复）。
- **开发阶段不要用容器做验收**：容器里是构建那一刻的代码快照，改源码它不会变。

---

## 六、分支与提交规范

### 分支

- `main` 只用于对齐上游，**禁止直接提交、禁止直接 push**。
- 所有改动在功能分支上进行：

```powershell
git pull upstream main            # 先拿上游最新
git checkout -b feat/aiup-teacher-ui
```

分支命名：

| 前缀 | 用途 |
| --- | --- |
| `feat/` | 新功能、新页面 |
| `fix/` | 修缺陷 |
| `chore/` | 构建、依赖、脚本 |
| `docs/` | 文档 |

### 提交

- 一次提交只做一件事，不要把几十个文件混成一个 commit。
- 信息格式：`<type>(<scope>): <中文摘要>`

示例：

```
feat(teacher): 复刻 AI-UP 风格教学工作台首页
chore(build): 修复 Windows 构建脚本与依赖源
```

### 提交前自检

```powershell
pnpm lint                                                  # 类型检查，必须 0 错误
$env:NODE_OPTIONS='--max-old-space-size=4096'; pnpm build   # 需要验证产物时再跑
```

> **Windows 已知坑**：每次 `pnpm install` 会重新生成 `packages/plugin-sdk/generated.d.ts`，
> 而生成器把 `@see` 注释里的路径写成了 Windows 反斜杠（`packages\core\...`），
> 导致该文件恒显示为「已修改」。这是跨平台生成器差异，**不要把它纳入提交**，提交前还原：
>
> ```powershell
> git checkout -- packages/plugin-sdk/generated.d.ts
> ```

### 推送

```powershell
git push -u origin feat/aiup-teacher-ui
```

然后在 GitHub 上开 Pull Request，评审通过后合入 `main`。

---

## 七、同步上游更新

上游（gitee，官方）更新后，把改动吸收进本地：

```powershell
git fetch upstream
git checkout main
git merge upstream/main           # 或 git rebase upstream/main
git push origin main              # 仅当 main 需要与上游对齐时
```

**风险点**：二开改过的文件（见第八节）在合并时最可能冲突。冲突时**保留二开的界面实现**，只吸收上游的修复逻辑。

---

## 八、二开改动清单（合并上游时的重点冲突区）

### 修改的原文件（7 个）

| 文件 | 改动内容 |
| --- | --- |
| `src/App.tsx` | 挂载 AI-UP 皮肤作用域，隐藏右侧系统栏，AI-UP 皮肤下不渲染全局顶栏 |
| `src/components/AppHeader.tsx` | 精简运维控件（AI-UP 皮肤下隐藏语言/字体/主题/DB 状态等） |
| `src/features/teacher/Dashboard.tsx` | 教师主页整体重做为 AI-UP 风格 |
| `src/features/teacher/TeacherView.tsx` | 顶栏接入、新增 10 个 tab 的路由分发 |
| `package.json` | 构建脚本改为调用独立脚本 `scripts/copy-preload.cjs` |
| `Dockerfile` | 提升 Node 内存上限，去除 CRLF |
| `.npmrc` | better-sqlite3 改用 npmmirror 镜像 |

### 新增文件 / 目录

| 路径 | 说明 |
| --- | --- |
| `src/features/teacher/aiup/` | AI-UP 皮肤体系（`aiup-grow.css` + 顶栏、导航、首页组件） |
| `src/features/teacher/aiup/pages/` | 10 个业务页面组件 |
| `public/aiup/` | 首页插图素材（`course-planet.png`、`promo-glass.png`） |
| `scripts/copy-preload.cjs` | 构建后复制 `plugin-net-preload.cjs`（替代失效的内联 node 命令） |
| `.gitattributes` | 强制 `*.sh` 使用 LF，避免容器内脚本无法执行 |
| `README-DEV.md` | 本文档 |

### 新增的页面路由

`AI-UP 11 个菜单` 映射到 teacher tab：

```
课程教学 → dashboard        我的班级 → classes        我的积分 → points
课程资源 → resources        实训工具 → lab            开课备课 → prepare
作业下发 → assign           作业批改 → review         学情分析 → analytics
岗位分析 → job              面试推荐 → interview
```

原功能页（课程管理、测评中心、课表、机房、插件、帮助、管理后台）收纳在导航底部「更多 / 系统」，路径未变。

---

## 九、安全红线

1. **不许把二开代码推到 gitee**。`upstream` 只拉不推。
2. **`.env` 与数据库不进仓库**。`.gitignore` 已覆盖 `*.env*`、`*.db`、`*.sqlite`、`storage/`、`uploads/`。
3. **确认仓库的自动同步工作流已关闭**。
   仓库自带 `sync-gitee-mirror.yml`（GitHub → Gitee 单向快进）与 `sync-github-from-gitee.yml`。
   前者如果配置了 `GITEE_TOKEN` Secret 并保持启用，会把二开的 `main` 自动快进推送到**公开的 gitee 仓库**。
   处置方式：到 `aiiama-saas` 的 Settings → Secrets 确认是否有 `GITEE_TOKEN`；如存在，则在 Actions 页面禁用对应工作流。
4. **不要提交大文件**。单文件超过 50MB 会让仓库永久变重（Git 历史无法轻易瘦身）。

---

## 十、现状备忘

| 项 | 状态 |
| --- | --- |
| 阶段一：教师主页仿 AI-UP | 已完成并验收 |
| 阶段二：11 个菜单页面 | 已完成，`pnpm lint` 通过、`pnpm build` 通过 |
| Docker 容器 | 已停止（`Exited`），未删除，可随时恢复 |
| 当前开发端口 | 9000 |
| 未完成项 | 界面细节微调、静态占位页接入真实业务、移动端适配 |

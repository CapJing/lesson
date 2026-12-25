# 窗口之外（Out of the Window）

一款把「桌面窗口」本身当成关卡舞台的桌面单机解谜游戏：每个房间是一扇独立的无边框桌面小窗，拖动房间窗口让门洞对齐，控制角色穿过门洞、跳过尖刺、收集钥匙、踩下按钮，把角色送到出口。

- 运行形态：**Electron 桌面版为正式主形态**；Next.js Web 版仅作为可选浏览器预览，不参与桌面版运行链路
- 技术栈：Electron（主） / Next.js 15（可选 Web 预览） + TypeScript + React 19 + Vite / Canvas 2D + MySQL 8.4（WSL）+ ESLint + Vitest
- 12 个递进关卡、两套主题、中英文切换、撤销、多档案、每日挑战与提醒

## 功能一览

### 核心玩法（折算 2 分）

- 每个关卡由 1～3 个独立无边框房间窗口组成
- 拖动房间标题栏移动窗口，靠近合法位置时自动磁吸对齐
- 门洞对齐后门会发光并出现指引箭头，角色可穿过门洞进入相邻房间
- 支持跳跃、平台、尖刺、钥匙、按钮机关门、出口与通关结算
- 12 个关卡从单房间操作逐步过渡到三窗垂直错位、按钮与多钥匙综合关

### 延伸功能（每项折算 1 分，共完成 5 项）

1. **多语言切换（中 / 英）**：菜单、关卡标题与提示、HUD、结算、成就、系统通知全量覆盖
2. **主题切换**：午夜蓝 / 纸感白两套主题，菜单样式与 Canvas 房间配色同步切换
3. **操作记录与撤销**：跳跃、拖动窗口前自动保存稳定快照，支持 `Ctrl+Z` 或标题栏撤销按钮
4. **本地账号与多存档**：支持多个本地档案的新建、切换、删除，进度、最佳成绩、成就与设置相互隔离
5. **自动提醒**：每天生成确定性的每日挑战并写入数据库；启动时若开启提醒则发送系统通知

> 折算合计：核心玩法 2 分 + 延伸功能 5 分 = 7 分。

### 桌面摸鱼体验

- **老板键**：按 `Ctrl+Shift+H` 可全局隐藏/恢复全部游戏窗口，隐藏时暂停游戏循环与计时，恢复后从原状态继续，不丢进度。
- **失焦自动暂停**：切换到其他应用时游戏自动暂停，回到房间窗口后继续。
- **低调设置**：房间窗口置顶默认关闭（可在设置中开启）；每日挑战系统通知默认关闭；星空首页在窗口失焦/隐藏时停止动画以降低占用。

### 五项必做项对应

| 要求 | 实现 |
|---|---|
| 架构选型 | Electron + TS + Vite + MySQL，详见 `docs/项目规划简要说明.md` |
| 数据库设计 | WSL MySQL 8.4，9 张业务表，迁移版本管理，详见 `db/schema.sql` |
| 程序分层 | `core` / `app` / `infra` / `main` / `renderer` / `shared`，依赖方向单向；ESLint 强制 `core` 不依赖外层与 IO |
| Lint 静态检查 | `eslint.config.mjs`（flat config + TypeScript + 分层边界规则） |
| 自动化测试 | Vitest 覆盖领域规则、应用层、MySQL 集成、12 关可解性、i18n 与主题 |

## 目录结构

```text
.
├── README.md
├── package.json                 # 依赖、脚本、electron-builder 配置
├── tsconfig.json                # 严格 TypeScript 配置
├── eslint.config.mjs            # ESLint 与 core 边界检查
├── vitest.config.ts             # Vitest 配置与覆盖率
├── vite.renderer.config.ts      # 渲染层多页面构建
├── .env.example                 # 数据库配置模板（复制为 .env 使用）
├── db/
│   ├── schema.sql               # 建库建表初始化脚本
│   ├── migrations/              # 迁移 SQL（001 初始化、002 成就目录）
│   ├── seed/levels.json         # 12 关种子数据
│   └── window_outside_export.sql# mysqldump 导出的数据库文件
├── pages/                       # [可选] Next.js Web 预览页面与 API Routes
│   ├── index.tsx
│   └── api/                     # bootstrap / menu-action / complete-level
├── styles/web.css               # [可选] Web 预览样式（复用菜单样式 + 虚拟桌面补充）
├── docs/
│   ├── 项目规划简要说明.md
│   └── 开发工作流程.md
├── plans/
│   └── 八项任务清单.md
├── src/
│   ├── core/                    # 纯领域逻辑：几何、窗口对齐、物理、机关、快照、计分
│   ├── app/                     # 应用层：GameSession、撤销栈、结算、每日挑战、设置、提醒
│   ├── infra/                   # 数据层：mysql2 连接池、迁移器、种子、Repository 集合
│   ├── main/                    # Electron 主进程：窗口管理、游戏循环、IPC
│   ├── preload/                 # contextBridge 安全暴露 IPC API
│   ├── renderer/                # Electron 菜单与房间窗口（HTML/CSS/TS + Canvas）
│   ├── server/                  # [可选] Next.js Web 预览服务端（复用 app + infra + MySQL）
│   ├── web/                     # [可选] Next.js Web 预览界面（React + Canvas 虚拟房间窗口）
│   └── shared/                  # IPC/Web 契约与中英文文案
└── tests/
    ├── core/                    # 领域规则、窗口对齐、12 关完整性/解法/磁吸
    ├── app/                     # 会话、撤销、结算、设置、每日挑战、提醒、多档案
    ├── infra/                   # 环境配置、迁移、种子与 MySQL 仓储集成测试
    ├── shared/                  # i18n 资源完整性与主题配色
    ├── fixtures/solutions.ts    # 12 关官方解法脚本
    └── helpers/                 # 关卡加载、机器人求解、内存仓储桩、MySQL 测试库
```

## 提交包运行说明（先看这里）

本提交包已包含源码、测试、文档、`.git` 历史、本地演示配置 `.env` 与数据库导出文件 `db/window_outside_export.sql`。建议按下面顺序验证：

1. 准备环境：Node.js 20+、MySQL 8.4（WSL / 本机均可；Windows 桌面版直接运行无需 WSLg）。
2. 在项目根目录执行 `npm install` 安装依赖（依赖清单与锁文件见 `package.json` / `package-lock.json`）。
3. 确认 `.env` 中的数据库连接配置与本机一致（随包提供的是本地演示配置）；启动 MySQL 后导入数据库：
   ```bash
   mysql -h127.0.0.1 -P3306 -umysqlAdmin -p'abcd1234!' < db/window_outside_export.sql
   ```
   如果本机 MySQL 账号或密码不同，请先修改 `.env`，再用对应账号导入。
4. 启动桌面版：
   ```bash
   npm start
   ```
   桌面版是 Electron 多窗口应用，Windows 上会弹出主菜单和房间窗口；在 WSL 内直接跑 Linux Electron 看不到窗口时，请在 Windows 终端进入同一项目目录执行 `npm install && npm start`。
5. 验证命令：
   ```bash
   npm run lint
   npm run typecheck
   npm test
   npm run build
   ```
6. 演示账号：游戏使用本地档案，无需登录账号密码；首次启动会自动创建「默认档案」，导出的演示数据库里也已有「默认档案」与演示进度可直接试玩。

> 说明：`.env` 是本地演示配置，已按要求随包提供；`.gitignore` 忽略的是 `node_modules/`、`dist/`、`release/`、`.next/`、`coverage/`、日志、`*.tsbuildinfo`、`*.exe` 与 `*.lnk` 等可重新生成或本机专用内容。本地 Windows 快捷启动器（若存在）依赖本机 `../.win-electron-runtime`，其他环境请以 `npm start` 为准。

## 环境要求

- Node.js 20+（开发验证版本：Node.js 24.21、npm 12）
- MySQL 8.4（WSL2 / Ubuntu，也可使用本地 MySQL 8.x）
- Electron 39（随 `npm install` 安装，用于桌面版主形态）
- Next.js 15.5 + React 19（随 `npm install` 安装，仅用于可选的 Web 预览）
- Linux / WSL 运行 Electron 还需要系统库（若缺少 `libnspr4 / libnss3 / libasound`）：

```bash
sudo apt update
sudo apt install -y libnspr4 libnss3 libasound2t64
```

> Windows 桌面环境直接运行与打包不需要上述 Linux 库。

## 快速开始

### 1. 安装依赖

```bash
npm install
```

如果 Electron 二进制下载超时，可使用镜像补装：

```bash
ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/ node node_modules/electron/install.js
```

### 2. 配置数据库

确认 WSL 中 MySQL 正在运行，并授权可通过 TCP 登录的账号（本地演示配置使用 `mysqlAdmin / abcd1234!`）：

```bash
sudo service mysql status
```

项目根目录已随包提供本地演示用 `.env`（`DB_HOST=127.0.0.1`、`DB_PORT=3306`、`DB_NAME=window_outside`、`DB_USER=mysqlAdmin`、`DB_PASSWORD=abcd1234!`、`TEST_DB_NAME=window_outside_test`）。如果本机数据库账号或密码不同，编辑 `.env` 即可，也可参考 `.env.example`。

初始化数据库（任选其一）：

```bash
# 方式 A：用初始化脚本建库建表（应用启动时自动执行剩余迁移与关卡种子导入）
mysql -h127.0.0.1 -P3306 -umysqlAdmin -p'abcd1234!' < db/schema.sql

# 方式 B（推荐）：直接导入已导出的完整数据库（含建表语句与演示数据）
mysql -h127.0.0.1 -P3306 -umysqlAdmin -p'abcd1234!' < db/window_outside_export.sql
```

重新导出数据库（结构 + 数据）：

```bash
mysqldump -h127.0.0.1 -P3306 -umysqlAdmin -p'abcd1234!' \
  --databases window_outside \
  --single-transaction --routines --triggers \
  --default-character-set=utf8mb4 \
  > db/window_outside_export.sql
```

### 3. 启动应用

```bash
npm start
```

`npm start` 会先执行 `npm run build`（构建主进程、预加载与渲染层），再启动 Electron 桌面应用。

首次启动会自动执行迁移、导入 12 关种子并创建一个「默认档案」。

### 4. （可选）启动 Next.js Web 预览

> Web 版只是可选的浏览器预览/演示形态，**不是正式交付形态**；Electron 桌面版的运行与打包均不依赖 Next.js 服务。正式运行请直接使用上面的 Electron 桌面版（`npm start`）或本机 Windows 快捷启动器。

Web 版复用同一套 `src/core`、`src/app`、`src/infra` 逻辑和同一个 MySQL 数据库 `window_outside`；房间窗口在网页中表现为可拖拽的虚拟桌面窗口，仍然支持对齐吸附、跨房间通行与 12 关。

```bash
npm run web:dev        # 可选：开发模式，打开 http://localhost:3000
# 或
npm run web:build && npm run web:start   # 可选：生产构建并启动
```

Next.js 服务端路由位于 `pages/api/`：

- `GET /api/bootstrap`：读取档案、关卡进度、成就、设置与关卡配置
- `POST /api/menu-action`：切换档案、语言、主题、提醒设置等
- `POST /api/complete-level`：保存通关成绩、最佳记录与成就

首次请求同样会自动执行数据库迁移与种子导入。

## 操作说明

| 操作 | 按键 / 方式 |
|---|---|
| 左右移动 | `←` / `→` 或 `A` / `D` |
| 跳跃 | `空格` / `↑` / `W` |
| 移动房间窗口 | 按住房间标题栏拖动 |
| 撤销 | `Ctrl+Z` 或标题栏 `↶` 按钮 |
| 重开本关 | `R` 或标题栏 `↻` 按钮 |
| 返回菜单 | `Esc` 或标题栏 `✕` 按钮 |
| 隐藏 / 恢复全部窗口并暂停 | `Ctrl+Shift+H`（全局老板键） |
| 结算界面 | 点击按钮，或 `Enter` 进入下一关/返回菜单 |

玩法要点：

- 把需要连通的两个窗口的**门洞**对齐（横向边缘贴合、门洞高度重合），松手后会自动磁吸
- 门洞对齐后出现绿色发光与方向箭头，走进门洞即可穿到另一房间
- 房间之间存在上下错位时，需要上下拖动窗口来对齐不同高度的门
- 关卡中有钥匙时，需先收集当前关卡全部钥匙，出口才会生效
- 机关门需要先踩下对应按钮才会解锁

## 常用脚本

| 命令 | 说明 |
|---|---|
| `npm run build` | 构建主进程、预加载、菜单与房间渲染层 |
| `npm run build:main` | 使用 esbuild 打包主进程 |
| `npm run build:preload` | 使用 esbuild 打包预加载脚本 |
| `npm run build:renderer` | 使用 Vite 打包渲染层多页面 |
| `npm start` / `npm run dev` | 构建并启动 Electron |
| `npm run lint` | ESLint 全项目静态检查 |
| `npm run typecheck` | `tsc --noEmit` 严格类型检查 |
| `npm run test` | Vitest 全量测试（含 MySQL 集成测试） |
| `npm run test:coverage` | 运行测试并输出覆盖率 |
| `npm run check` | 依次执行 lint、typecheck、test |
| `npm run package` | 构建并用 electron-builder 打包到 `release/` |
| `npm run web:dev` | （可选）启动 Next.js Web 预览开发服务器（默认 3000 端口） |
| `npm run web:build` | （可选）构建 Next.js Web 预览产物到 `.next/` |
| `npm run web:start` | （可选）启动 Next.js Web 预览服务器 |

## 测试说明

- 全部测试位于 `tests/`，使用 Vitest 运行；当前全量测试共 **104 项**（14 个测试文件）
- 数据层集成测试会自动创建并销毁独立测试库 `window_outside_test`，需要 `.env` 中配置有建库权限的数据库账号；未配置 `DB_PASSWORD` 时集成测试会自动跳过
- 集成测试会从空库重新执行 `db/migrations` 全部 SQL，验证迁移幂等、9 张表、种子重复导入与各仓储增删改查
- 12 关测试会：
  - 校验关卡数据与几何合法性
  - 运行每关官方解法，断言无失误通关且收集全部钥匙
  - 从初始窗口布局逐步调用磁吸算法，断言能到达官方目标布局并连接所有相邻门对
- 领域层与应用层覆盖率目标：Statements / Lines ≥ 80%（当前核心层与应用层均高于 90%）

## 数据库设计

数据库 `window_outside`，字符集 `utf8mb4` / `utf8mb4_0900_ai_ci`，InnoDB：

| 表 | 用途 |
|---|---|
| `schema_migrations` | 迁移版本记录 |
| `players` | 本地玩家档案（激活状态、最近游玩时间） |
| `levels` | 12 关配置（窗口初始布局、房间地图、门洞、机关、出口 JSON） |
| `level_progress` | 每档案每关最佳用时 / 步数 / 移窗次数 |
| `run_history` | 每局结算记录 |
| `achievements` | 成就目录（5 项） |
| `player_achievements` | 玩家成就解锁记录 |
| `settings` | 每档案设置（语言 / 主题 / 每日提醒） |
| `daily_challenges` | 每日挑战日期、种子与关联关卡 |

迁移流程：`db/migrations/*.sql` 由 `runMigrations` 按文件名顺序执行并记录到 `schema_migrations`，新环境可用 `db/schema.sql` 或 `db/window_outside_export.sql` 初始化。

## 架构与分层

依赖方向：`renderer / main / preload → app → core`；`infra` 实现 `app/ports.ts` 定义的接口并由主进程注入。

| 层 | 目录 | 职责 | 约束 |
|---|---|---|---|
| 领域层 | `src/core` | 角色物理、碰撞、窗口对齐与磁吸、机关、胜负、快照、最佳成绩 | 纯 TypeScript，禁止导入 Electron / Node IO / 数据库 / 外层模块（ESLint 强制） |
| 应用层 | `src/app` | 会话状态机、撤销栈、通关结算与成就、每日挑战、设置、提醒文案 | 不依赖 Electron / 数据库驱动，通过端口调用仓储 |
| 数据层 | `src/infra` | mysql2 连接池、迁移、种子、7 个 MySQL 仓储 | 不含玩法判断 |
| 主进程壳 | `src/main` | 菜单窗口、多房间无边框窗口管理、窗口拖拽吸附、60Hz 游戏循环、IPC、系统通知 | 不直接写 SQL |
| 预加载 | `src/preload` | 通过 `contextBridge` 暴露安全 IPC API | — |
| 表现层 | `src/renderer` | 菜单、房间 Canvas 渲染、HUD、结算浮层、主题与多语言展示 | 不直接访问数据库 |

## 打包配置

打包配置位于 `package.json` 的 `build` 字段（electron-builder）：

- `appId`：`edu.course.outofwindow`，`productName`：`窗口之外`
- 输出目录：`release/`
- `electronDist` 指向本地 `node_modules/electron/dist`，离线环境下也可复用已安装的 Electron 完成打包
- `files` 包含 `dist/**`、`package.json`、生产依赖 `mysql2` 与 `db` 资源
- Linux 目标：`dir`；Windows 目标：`portable`
- 打包后应用在可执行文件同目录读取 `.env`，数据库迁移与关卡种子从应用资源目录读取

执行打包：

```bash
npm run package
```

> 打包产物运行时仍需要可连接的 MySQL 数据库（按上文初始化），并需在可执行文件旁提供 `.env` 配置。

## 常见问题

1. **Electron 启动报缺少 `libnspr4.so` / `libnss3.so` / `libasound.so.2`**
   - WSL/Ubuntu 执行：`sudo apt install -y libnspr4 libnss3 libasound2t64`
2. **MySQL 报 `caching_sha2_password` 需要公钥**
   - 数据层连接池已开启 `allowPublicKeyRetrieval: true`；请确保使用项目代码连接而非手写旧连接配置
3. **集成测试 `beforeAll` 偶尔超时**
   - WSL 磁盘上建库执行 DDL 较慢，`vitest.config.ts` 已将 `hookTimeout` 设为 120 秒
4. **系统通知不弹**
   - WSL 环境下 Electron 依赖 `libnotify`，缺少时日志会提示 `notifications disabled`；在 Windows/macOS 或安装 `libnotify` 后正常
5. **如何重置本地数据**
   - 删除业务表数据或重新导入 `db/window_outside_export.sql` 即可恢复干净状态

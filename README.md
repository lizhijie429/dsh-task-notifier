# DSH 任务通知（dsh-task-notifier）

[![npm](https://img.shields.io/npm/v/@lizhijie429/dsh-task-notifier.svg)](https://www.npmjs.com/package/@lizhijie429/dsh-task-notifier)
[![release](https://img.shields.io/github/v/release/lizhijie429/dsh-task-notifier?label=release&logo=github)](https://github.com/lizhijie429/dsh-task-notifier/releases)
[![CI](https://github.com/lizhijie429/dsh-task-notifier/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/lizhijie429/dsh-task-notifier/actions/workflows/ci.yml)
[![license](https://img.shields.io/npm/l/@lizhijie429/dsh-task-notifier.svg)](https://github.com/lizhijie429/dsh-task-notifier/blob/main/LICENSE)

> [English](README.en.md) | 中文

> ⚠️ **包名**：请认准完整包名 `@lizhijie429/dsh-task-notifier`。npm 上无 scope 的 `dsh-task-notifier` 是他人维护的另一个包（用途相近，并非本插件）。

[项目主页（GitHub Pages）](https://lizhijie429.github.io/dsh-task-notifier/) · [插件市场索引](https://lizhijie429.github.io/dsh-task-notifier/index.json) · [全部插件索引](https://lizhijie429.github.io/dsh-plugins/index.json)

## 插件介绍

`dsh-task-notifier` 是 DeepSeek Harness（DSH）的 Host 插件：它订阅**持久化的会话事件**，在任务结束、需要你审批或提问时发送操作系统通知，并在网络/模型请求失败导致任务中断时自动发送「继续」，让长任务不必一直盯着屏幕。

**核心能力**

- **任务状态通知**：完成、失败、取消、阻塞、达到输出上限、意外中断；
- **需要你操作时提醒**：DSH 审批面板等待授权、`ask_user_question` 提问、计划模式 `exit_plan_mode` 待审批；
- **提醒不丢失**：审批/提问未被处理时按 `reminderMs` 重复提醒（默认 1 分钟，最多 5 次），并带提示音；处理后立即停止；
- **总开关**：设置页顶部可一键停用通知与自动继续（`enabled: false`），插件仍挂载、不再打扰；
- **点击回到 DSH**：Windows Toast 点击执行 `dsh://open` 并显示「打开 DSH」动作；
- **自动继续**：网络/模型请求失败后，在 Agent 空闲边自动发送「继续」（预算、冷却、provider 重试延迟均可配置）；
- **可读性**：标题带短会话标签，支持中英文文案与各状态图标；
- **隐私与安全**：`privacyMode` 隐藏锁屏详情；通知子进程只带最小环境变量；日志保留完整正文用于排障；
- **零依赖、多平台**：只用 Node 内置模块，支持 Windows / macOS / Linux / 纯日志通道。

**实现方式**

- 只读既有会话事件：`turn/start`、`step/start`、`llm/retry`、`session/title`、`turn/end`、`approval/*`、`tool/call`、`tool/result`、`tool/ptc-dispatch*`；
- 不追加自定义会话事件，不写会话日志，不修改系统通知之外的状态；
- 自动消息使用插件自有的 producer kind（`task-notifier`），兼容持久化格式 v4。

**兼容性与验证**

- 要求 DSH `^0.3.0-rc.4`（已在 `0.3.0-rc.4` 实机验证，并覆盖 `rc.1 → rc.4` 的升级指南：`session/event`、`agent/status`、`session/disposed`、`loader/volatile-update`、`ctx.agents`、`ctx.configForms`（`get`/`whileServed`）、`configEditor.edit`、七种 `turn/end` 原因、`approval/*`、`llm/retry`、`SessionHeader.origin`/`delegationDepth`、`agent.followup()`/`agent.inbox`，以及 `settings.section`/`plugins.row.config` 客户端插槽）；插件自身只需 Node.js `>=24.9`，实际运行时以 DSH 宿主为准（DSH 0.2.3 起官方要求 24.22.3+）；
- 191 个单元测试（190 通过 + 1 个 POSIX 文件权限用例在 Windows 跳过），CI 覆盖 Ubuntu / Windows / macOS；
- `npm test` 与 `npm run market:index` 只在仓库检出中可用：`test/`、`scripts/` 与市场索引/落地页不随 npm 包发布（安装后的包内没有测试脚本；只额外随包提供插件详情页 `docs/DETAIL*.md` 与预览图）；
- 发布包经 `npm pack` 校验：当前 34 个文件 ≈237 KB、零运行时依赖；`assets/`、`locale/`、`vendor/`、`lib/win-toast.ps1` 与插件详情页（`docs/DETAIL*.md`、`docs/preview.svg`）全部在包内，`state/`、`test/`、`scripts/`、`tmp/`、市场索引 JSON 与落地页均不入包；`npm publish` 会先由 `prepublishOnly` 自动运行 `npm test`；
- **图形化设置页**：以 bundle 方式安装后，**DSH 设置 → 任务通知** 与插件页该行的**配置**按钮（`plugins.row.config` 以 `<包名>#<行 id>` 匹配行）都可打开；页面是注册进 `settings.section` 的 React 组件（不使用 iframe），通过 `ctx.configForms.get('task-notifier')` 读取/写入该 Host 条目：顶部为标题 + 「即时生效」徽标 + 总开关，5 张分组卡片单列排布，字段采用「左侧标签、右侧控件」的行布局（带说明的字段用标签旁的 ⓘ 按钮，可键盘聚焦；浮层 `position: fixed` 并按视口夹取、空间不足时翻到下方、滚动时自动关闭），底部「保存与生效」卡片集中放置保存 / 放弃修改 / 恢复默认并显示未保存计数。保存以一次 `mutate` 提交变更字段的 `set` 操作，写入当前 profile 的插件配置（DSH `ConfigEditor`）并实时生效；通道/Windows 通知身份/日志路径属于挂载期选项，不在表单内（见下）。0.13.0 首次挂载时会把旧版 `~/.dsh/task-notifier/user-settings.json` 一次性迁移进 profile 配置并改名为 `.migrated`。
- 已收录到 dsh.so（安装验证 L5）、dshplugin.store 与 awesome-dsh-plugin；作者三个插件的统一索引源为 <https://lizhijie429.github.io/dsh-plugins/index.json>——在「插件 → 发现 → 添加索引源」里加一次，即可看到全部三个插件。

## 安装方式

> **唯一受支持的来源是 npm 包。** 插件包里的 `dsh.bundle.patch` 自带默认配置和 `task-notifier` 行，安装后不需要任何 profile patch。**不要**把插件目录用绝对路径 `insert` 进 `cordis.patch.yml`：那样既依赖本机目录，又会在之后安装 npm 包时留下同 id 的旧行，覆盖掉 bundle 自己插入的行，导致每次更新都停在「启用插件」阶段（见下面的「从旧版手动安装迁移」）。

### 安装与更新（桌面端 / Web / headless 通用）

- **桌面端**：**插件页 → 添加插件**，输入 `@lizhijie429/dsh-task-notifier`（或从插件市场点安装）；之后的升级用该行的「更新」按钮。
- **Web / headless / 自建 profile**：

  ```powershell
  dsh plugin --profile web add "@lizhijie429/dsh-task-notifier"
  ```

  更新同样用 `add` 指定新版本，或在插件页点「更新」。

- 安装后的代码与默认配置都来自包内：入口 `index.mjs`、`lib/`、`Config` 默认值，以及 `cordis.patch.yml` 声明的 `id: task-notifier` 行。
- **设置**保存在当前 profile 的插件配置里（由 DSH `ConfigEditor` 维护，和 profile patch 同层）；**调试日志**写在用户级目录 `~/.dsh/task-notifier/`，设置 `$DSH_HOME` 时随该根目录变化。更新或重装包不会动日志，也不会丢设置。

### 覆盖配置

需要改默认值时，在 profile 自己的 patch 里按 id 覆盖（**不要新增 `insert` 行**）：

```yaml
- id: task-notifier
  config:
    notifyOnStart: false
    reminderMs: 120000
```

`config` 会整体替换该行的默认配置，未写的键由插件默认值补齐。桌面端的 profile patch 位于 `%USERPROFILE%\.dsh\profiles\desktop\cordis.patch.yml`；也可以直接在插件页/设置页用图形界面改，页面保存的同样是 profile 里该行的 `config`（`ConfigEditor` 写入），因此两种方式改的是同一份配置。

### 从旧版手动安装迁移（更新失败时先看这里）

0.10.0 及更早的文档推荐把插件目录用**绝对路径**挂到 `desktop` profile。这样装过、后来又装了 npm 包时，profile patch 里会留下一条旧的 `insert` 行（`id: task-notifier`、`name: 'C:\...\index.mjs'`）：

- 合成时它排在 bundle 层之后，于是这一行的模块名被改回本地路径；
- 本地目录被删掉/移动，或更新替换了包目录后，该文件不存在；
- 更新流程在「启用插件」阶段重新加载它失败 → 提示「0.10.0 安装失败，重新安装 0.9.0 也未能成功」，回滚同样失败。

处理步骤：

1. 打开 `%USERPROFILE%\.dsh\profiles\desktop\cordis.patch.yml`，删除整段绝对路径的 `- insert:`（要保留配置就改成上面的 `- id: task-notifier` 覆盖形式）；
2. 重载 profile（桌面端默认支持热加载，未生效则重启 DSH）；
3. 再点「更新」；需要时也可以先卸载再从 npm 重装。

自查：插件列表里该行的模块名应为 `@lizhijie429/dsh-task-notifier`；如果显示 `file:///...`，说明还有残留行。

旧版设置文件的迁移分两种：`~/.dsh/task-notifier/user-settings.json`（0.10.1–0.12 的图形化设置）会在 0.13.0 首次挂载时**自动**迁移进 profile 配置，成功后改名为 `user-settings.json.migrated`，不需要手工操作；`<插件目录>/state/user-settings.json`（0.10.0 及更早）不会被自动迁移（npm 更新通常会先清掉包目录），如果它还在，先把内容并入 profile patch 或 `~/.dsh/task-notifier/user-settings.json` 再重启。

### 临时验证（仅开发调试，不写入任何 profile）

```powershell
$pluginDir = 'D:\src\dsh-task-notifier'   # 换成仓库检出路径；仅用于本次调试
$patch = @"
- insert:
    - id: task-notifier
      name: '$pluginDir\index.mjs'
      config:
        channel: log
        logFile: '$pluginDir\logs\e2e.log'
"@
Set-Content -Path "$env:TEMP\task-notifier.patch.yml" -Value $patch -Encoding UTF8
dsh headless --patch "$env:TEMP\task-notifier.patch.yml" "只回复 OK，不要调用工具。"
```

> 这条只用于一次性的 `--patch` 调试，**不要**写进任何 profile 的 `cordis.patch.yml`；正式使用一律从 npm 安装。

### 升级与卸载

- **升级**：插件页「更新」，或 `dsh plugin --profile <p> add "@lizhijie429/dsh-task-notifier@<version>"`；
- **卸载**：插件页卸载或 `dsh plugin --profile <p> remove @lizhijie429/dsh-task-notifier`；如果曾在 profile patch 里写过 `- id: task-notifier` 覆盖，一并删掉；
- **状态目录**：`~/.dsh/task-notifier/`（调试日志 + 迁移后的 `user-settings.json.migrated` 备份）不随卸载删除，需要时手动删除；设置本身在 profile 配置里，卸载插件时按提示删掉该行的覆盖值；Windows 的 `DSH.TaskNotifier` AUMID 注册项会保留，可按需清理。

## 通知场景

### 任务生命周期

一个 `turn` 只发一次终态通知（多步工具调用不会重复提醒）：

| `turn/end` 原因 | 通知标题 | 默认 |
| --- | --- | --- |
| `completed` | ✅ 任务完成（附耗时、步数、可选预览） | ✅ |
| `error` | ❌ 任务失败（附失败码/信息、自动继续结果） | ✅ |
| `blocked` | ⛔ 任务被阻塞 | ✅ |
| `max-tokens` | ⚠️ 任务达到输出上限 | ✅ |
| `interrupted` | ⚠️ 任务意外中断 | ✅ |
| `aborted` | ⏹️ 任务已取消（可带取消原因） | 默认关（`notifyOnAbort`） |
| 未知 kind（如 `forked`） | 不通知 | — |

`notifyOnStart` 可通知任务开始，`notifyOnStep` 可逐步通知（默认关，避免刷屏）。

### 审批等待（需要你授权）

- 订阅持久化 `approval/asked`，在 `approvalGraceMs`（默认 1 秒）后仍未决策才通知，避免 `policy: never` 自动拒绝、自动通过、取消等场景打扰；
- 通知内容：会话、工具名、审批原因（`privacyMode` 可隐藏），标题「🔐 需要授权」；
- `approval/decided` 到达后立即清理；若仍未处理，按 `reminderMs` 重复提醒；
- 通知只是提醒，**不含批准/拒绝按钮**，实际授权需在 DSH 审批面板完成。

### 用户提问与计划审批（需要你操作）

- 识别 `ask_user_question`（原生 `tool/call` 与 PTC `tool/ptc-dispatch-start`）与计划模式 `exit_plan_mode`；
- 宽限期 `questionGraceMs`（默认 1 秒）内被回答则静默；仍挂起才通知，标题「❓ 需要你操作」，正文含类型、问题数、首问/计划标题；
- timed 提问如果在前台等待超时返回 `pending`（问题仍可回答），会补发一次「状态：超时后仍可回答」，每个提问最多提醒一次（不含重复提醒）；
- 回答入口仍在 DSH 会话中，通知不含作答控件。

### 自动继续（失败恢复）

- 触发条件：`turn/end` 为 `error`，失败码属于网络/模型请求类（默认 `retryableCodes` = DSH 0.3 内置重试策略的 6 个默认码：`EMPTY_RESPONSE`、`INVALID_TOOL_ARGUMENTS`、`RATE_LIMIT`、`SERVER`、`TIMEOUT`、`TRANSPORT`）、临时性的 `HTTP_429`/`HTTP_5xx`，或 `UNKNOWN` 但失败信息呈网络特征；
- DSH 0.3.0 自身为 `RATE_LIMIT`/`SERVER`/`TIMEOUT`/`TRANSPORT`/`EMPTY_RESPONSE`/`STREAM_CLOSED`/`INVALID_TOOL_ARGUMENTS` 提供了手动「继续」按钮；本插件是自动版本，两者互不冲突（手动按钮不抑制自动继续，自动继续也不会抢占手动操作）；
- 默认 `requireRetryExhausted: true`：只在模型请求的重试预算耗尽后才继续；设为 `false` 时网络/模型失败直接继续（0.13.0 起默认值从 `false` 改为 `true`）；
- 0.13.0 起默认不再继续 `MALFORMED_RESPONSE`、`STREAM_CLOSED`、`PI_AI_ERROR`（它们不在 DSH 0.3 的内置重试预算里）；确需继续时把它们加进 `autoContinue.retryableCodes`；
- 在 `agent/status` 的 `idle` 边通过 `agent.followup()` 入队，延后一个微任务发送，避免客户端把续跑轮次误判为未运行；
- 预算 `maxAttempts`（默认 3，硬上限 50）、冷却 `cooldownMs`（默认 5 秒）、`providerRetryAfterMs`（>120 秒则跳过）；
- 以下情况跳过并写调试日志：总开关关闭（`enabled: false`）、自动继续关闭、失败码不可继续、重试未耗尽（严格模式）、次数用尽、Agent 已消失、inbox 有**用户输入**（含 DSH 0.3.0 的 `user-question-reply`）、下一轮已排队、provider 要求等待过久、严格模式缺少轮次上下文。

### 提醒、标题与点击

- `reminderMs` 默认 60000（1 分钟），每个审批/提问最多 `reminderMax`（默认 5）次提醒，处理后停止；`0` 关闭；
- **审批/提问/计划审批属于“需要你操作”的提醒，不区分 DSH 是否在前台**：插件不做前台抑制，首次通知在宽限期（默认 1 秒，用于过滤自动决策）后立即发出，并且：
  - Windows Toast 附带系统提示音（`actionSound: true`，可用 `false` 关闭）；
  - macOS 通知附带 `Glass` 提示音；
  - Linux `notify-send` 使用 `-u critical` 紧急级别；
- 多任务并行时建议保留默认的 1 分钟 × 5 次提醒；若系统开启了勿扰/专注助手，横幅仍可能被系统静音，但声音与重复提醒会持续提示；
- Windows Toast 点击执行 `clickUrl`（默认 `dsh://open`，聚焦 DSH）并显示「打开 DSH」按钮；macOS/Linux 点击行为由系统决定。
- 标题默认附加 ≤12 字符的短会话标签（如 `DSH · ✅ 任务完成 · 设计器任务`），`titleSessionLabel: false` 可关闭；

### 子代理会话

- `notifySubagents: false`（默认）时子代理的 start/step/完成/失败/审批/提问通知全部静默；
- 开启后标签为 `子代理 <id>（父 <id>）`，完成通知同样带耗时/步数；子代理**永不自动继续**。

### 隐私模式

`privacyMode: true` 时 OS 通知隐藏审批原因、提问内容、失败详情等敏感信息，正文只提示「详情请在 DSH 中查看」；调试日志**仍保留完整副本**。

## 配置参考

所有字段均可写在 profile patch 的 `config:` 块中；未写的字段回退默认值（补丁会整体替换该行的 `config`，不是深合并）。

| 字段 | 默认值 | 说明 |
| --- | --- | --- |
| `enabled` | `true` | 总开关；`false` 时仍挂载但不发通知、不自动继续（volatile，设置页保存即时生效） |
| `notifyOnStart` | `false` | `turn/start` 时通知 |
| `notifyOnComplete` | `true` | `completed` / `max-tokens` 通知 |
| `notifyOnError` | `true` | `error` / `blocked` / `interrupted` 通知 |
| `notifyOnAbort` | `false` | 用户取消（`aborted`）通知 |
| `notifyOnStep` | `false` | 每步 `step/start` 通知（调试用） |
| `notifySubagents` | `false` | 是否通知子代理会话 |
| `notifyOnApproval` | `true` | 审批等待提醒 |
| `approvalGraceMs` | `1000` | 审批宽限期（0–60000ms） |
| `notifyOnQuestion` | `true` | 提问/计划审批提醒 |
| `questionGraceMs` | `1000` | 提问宽限期（0–60000ms） |
| `locale` | `zh` | 文案语言：`zh` / `en` / `auto`（跟随 `DSH_LOCALE`/`LC_ALL`/`LANG`）；保存后仍是原值，`auto` 不会被改写成具体语言 |
| `reminderMs` | `60000` | 未处理审批/提问的重复提醒间隔（0–3600000ms，0 关闭） |
| `reminderMax` | `5` | 每个未处理审批/提问最多提醒次数（0–10，0 只发首次通知） |
| `actionSound` | `true` | 审批/提问/计划审批通知是否播放提示音（Windows Toast 声音、macOS Glass 声音；Linux 始终 critical） |
| `clickUrl` | `dsh://open` | Windows Toast 点击/动作目标；仅允许 `dsh:`/`http:`/`https:`，`false` 关闭 |
| `titleSessionLabel` | `true` | 标题末尾追加 ≤12 字符短会话标签 |
| `privacyMode` | `false` | OS 通知隐藏敏感详情；日志仍完整 |
| `channel` | `auto` | `auto` / `windows` / `macos` / `linux` / `log` / `none`；**挂载期选项**，只在 profile patch 中配置，改动会重载插件 |
| `titlePrefix` | `DSH` | 标题前缀（≤60 字符） |
| `windowsAppId` | `DSH.TaskNotifier` | Windows Toast 的 AppUserModelID；**挂载期选项**（修改后重载插件） |
| `windowsAppName` | `DSH` | Windows Toast 显示的应用名；**挂载期选项**（修改后重载插件） |
| `maxBodyChars` | `240` | 正文裁剪长度（60–2000） |
| `includePreview` | `false` | 是否附模型输出预览（锁屏隐私） |
| `logFile` | `<用户状态目录>/task-notifier.log` | JSONL 调试日志（默认 `~/.dsh/task-notifier/task-notifier.log`，`$DSH_HOME` 可改根目录）；相对路径按用户状态目录解析；256KB 轮转为 `.1`；**挂载期选项**，只在 profile patch 中配置 |
| `autoContinue.enabled` | `true` | 是否允许自动继续 |
| `autoContinue.message` | `继续` | 自动发送的消息内容 |
| `autoContinue.maxAttempts` | `3` | 每个任务最多自动继续次数（硬上限 50） |
| `autoContinue.cooldownMs` | `5000` | 两次自动继续的最小间隔（0–600000ms） |
| `autoContinue.requireRetryExhausted` | `true` | `true`：仅重试预算耗尽时继续；`false`：网络/模型失败直接继续 |
| `autoContinue.respectProviderRetryAfter` | `true` | 遵循 `providerRetryAfterMs`（>120s 跳过） |
| `autoContinue.retryableCodes` | `EMPTY_RESPONSE,INVALID_TOOL_ARGUMENTS,RATE_LIMIT,SERVER,TIMEOUT,TRANSPORT` | 可继续的失败码（大小写不敏感；`HTTP_429`/`HTTP_5xx` 始终可继续，`QUOTA` 需人工处理；0.9.0/0.9.1/0.12.0 的旧默认列表会在加载时自动迁移，用户自定义列表保持原样） |

**配置校验**：非法值逐项回退默认值并告警；未知键（手写 patch 拼写错误）同样告警；告警写入 Host 日志与调试日志的 `config.warning`，并汇总到 `plugin.mounted` 的 `warnings` 字段。0.9.0/0.9.1/0.12.0 写入的默认失败码列表（迁移前的 sidecar 或 patch）会在加载时自动升级为当前默认值并告警；用户自定义过的列表保持原样。

**调试日志**（排障依据）：默认 `~/.dsh/task-notifier/task-notifier.log`（设置 `$DSH_HOME` 时随根目录变化），位于 npm 包之外，更新插件不会丢失；JSONL、UTF-8、256KB 轮转；POSIX 权限 `0600`（Windows 继承用户目录 ACL）。日志**保留完整通知标题与正文**，请勿直接公开分享。关键事件包括 `plugin.mounted`、`plugin.disabled`、`notification.dispatch/sent/failed`、`auto-continue.*`、`approval.*`、`question.*`、`channel.fallback`、`settings.migrated/migration.*`、`agent.status`、`observer.error`。

> **图形化设置**：插件声明了 `Config` schema（vendored schemastery/cosmokit，MIT）供 Loader 校验和提供默认值；图形化页面位于 **设置 → 任务通知**（Settings 侧栏），以 bundle 方式安装时插件页该行的**配置**按钮也会出现。页面使用 DSH 0.3 官方设置链：`inject: ['configForms']` → `ctx.configForms.whileServed(['task-notifier'], …)` → `ctx.configForms.get('task-notifier')`，状态来自 `form.getSnapshot()`（值、revision、writable），保存用 `form.mutate(ops, revision)` 只提交变更字段的 `set` 操作，「恢复默认」用 `unset` 清除本插件在 profile 中的覆盖值；写入由 DSH `ConfigEditor` 落盘到当前 profile 的该行 `config`，并触发 `loader/volatile-update` 即时生效（挂载期选项除外）。若配置已在别处修改，写入会被 DSH 以 revision 冲突拒绝，页面重新读取快照并提示「配置已在别处修改，已刷新」，不会覆盖你的草稿。旧版 `~/.dsh/task-notifier/user-settings.json` 只作为一次性迁移来源：迁移成功后改名为 `.migrated`，之后不再参与运行时配置。

## 通知通道

| 平台 | 实现 | 说明 |
| --- | --- | --- |
| Windows | `powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File lib/win-toast.ps1`，优先 WinRT Toast，失败降级托盘气泡 | 标题/正文通过环境变量传入，避免命令行转义；XML 1.0 非法控制字符会先剥离。通知身份为 DSH：挂载时在 `HKCU\Software\Classes\AppUserModelId\DSH.TaskNotifier` 注册 `DisplayName` + `IconUri`，Toast 头部显示 DSH 图标/名称；banner 使用 `assets/icon.png`。点击执行 `clickUrl`（默认 `dsh://open`）并显示「打开 DSH」。注册失败或旧挂载未传 AUMID 时自动探测该注册项，探测不到才退回 PowerShell 身份。 |
| macOS | `osascript -e 'display notification …'` | 需要在系统设置中允许脚本发送通知；不支持自定义动作/图标 |
| Linux | `notify-send -a <titlePrefix> -i assets/icon.png -- title body` | 需要桌面通知守护进程；`--` 防止以 `-` 开头的标题被当作选项 |
| log / none | 只写本地日志 / 完全静默 | 用于调试、CI 或无桌面环境 |

**通道探测与回退**：`channel: auto`（以及显式 `windows`/`macos`/`linux`）会在挂载时检查对应系统命令是否存在；不可用时自动回退 `log`，写 `channel.fallback` 并在 Host 日志告警，避免每次通知都静默失败。`plugin.mounted` 会记录 `channelRequested` / `channel` / `channelFallback`。

**投递策略**：通知是尽力而为、异步 fire-and-forget，失败不影响任务执行。队列上限 20，满时按优先级丢弃：`step`/`start` → `complete` → 其他终态，**审批/提问提醒最后才丢**。进度类 Toast 超时 6 秒，终态 12 秒；Windows 超时会用 `taskkill /T /F` 终止整棵子进程树。

**子进程最小环境变量**：PowerShell / osascript / notify-send / reg.exe / taskkill 只继承白名单内的桌面与区域设置变量——Windows 为 `SystemRoot`/`SystemDrive`/`windir`/`TEMP`/`TMP`/`USERPROFILE`/`HOMEDRIVE`/`HOMEPATH`/`APPDATA`/`LOCALAPPDATA`/`PATH`/`PSModulePath`/`PATHEXT`/`COMSPEC`/`PROCESSOR_ARCHITECTURE`/`USERNAME`，macOS 为 `HOME`/`PATH`/`TMPDIR`/`LANG`/`USER`/`SHELL`，Linux 为 `HOME`/`PATH`/`DISPLAY`/`WAYLAND_DISPLAY`/`DBUS_SESSION_BUS_ADDRESS`/`XDG_*`/`LANG`/`USER`/`SHELL`/`TMPDIR`（见 `lib/child-env.mjs`）。**任何凭据类变量（API key、token、代理密码等）都不在白名单内**，因此不会传给子进程。

## 已知限制

- **Windows Toast 依赖**：需要 PowerShell 5.1 与系统通知设置；企业镜像禁用通知、专注助手/勿扰模式开启时只会有日志。Windows 10（build < 22000）对未打包应用的 AUMID 可能要求开始菜单快捷方式，否则显示回退身份（通知本身仍可用）。
- **异步投递**：fire-and-forget，不保证进程退出前送达；headless 极短任务可能只看到 `notification.dispatch`。
- **通知队列有界**：极端风暴下会丢弃低优先级通知；多会话同时故障时终态通知仍可能排队延迟。
- **未覆盖的通知场景**：后台任务 `job/settled`（DSH 应用内已有通知）、turn 之外的维护错误 `agent/error`、自定义插件直接调用 `userQuestions` 且不产生工具调用事件的提问，均不会触发本插件通知。
- **内容可见性**：默认通知正文含会话标题、审批工具/原因、提问摘要、失败信息，可能出现在锁屏/通知中心；敏感环境请设 `privacyMode: true`。日志按排障需要**保留完整正文**（POSIX `0600`，Windows 用户 ACL），分享前请自行脱敏。
- **无决策按钮/会话深链**：通知不含批准/拒绝/回答按钮；点击动作仅 Windows 生效，且只能聚焦 DSH（`dsh://open`），不能定位到具体会话；macOS/Linux 点击行为由系统决定。
- **提醒次数有限**：默认每 1 分钟提醒一次、最多 5 次（`reminderMax` 可调）；处理完成后停止；插件在 `approval/asked` 或 `tool/call` 之后才挂载时不会补发该次提醒。
- **前台提醒依赖系统通知设置**：插件本身不做前台抑制，审批/提问/计划审批在宽限期后始终发送；但 Windows 专注助手/勿扰、macOS 专注模式、Linux 桌面通知守护进程仍可能静音横幅或声音。`actionSound` 可关闭提示音；如需更强的系统级提醒，需在操作系统通知设置中允许 DSH 通知。
- **子代理**：默认静默；开启 `notifySubagents` 后才会通知，且子代理永不自动继续。
- **自动继续范围**：只针对网络/模型请求类失败；`AUTH`、`QUOTA`、无网络特征的 `UNKNOWN`、用户取消等不会继续；`HTTP_429`/`HTTP_5xx` 视为临时失败可继续。严格模式依赖本轮 `llm/retry` 链；热加载后缺少轮次上下文时严格模式会跳过。自动预算保存在内存中，进程重启后重置。
- **语言与标题**：文案仅 `zh`/`en`；`locale: auto` 只读取 Host 环境变量，不读取单个 Web 客户端的语言设置，且保存后仍是 `auto`（不会在归一化时被解析成具体语言）。标题短标签最多 12 字符，超出以 `…` 截断。
- **通道探测边界**：只确认系统命令存在，无法校验系统通知权限、桌面通知守护进程是否真的在运行。
- **图形化设置页的实时范围**：保存写入当前 profile 的该行 `config`（DSH `ConfigEditor`），与 profile patch 同层并立即应用到运行中的插件；通知通道探测、Windows AUMID 注册、日志文件句柄在挂载时确定，`channel`/`windowsAppId`/`windowsAppName`/`logFile` 不在设置表单内，修改后需重载插件。点击「恢复默认」会对表单字段执行 `unset`，回到 profile patch / 内置默认值。
- **配置优先级**：profile 配置是唯一来源；0.13.0 起运行时不再读取 `user-settings.json`（它只在首次挂载时迁移一次）。若迁移失败（例如 `ConfigEditor` 不可用），文件保留但不会覆盖运行时配置，日志会写 `settings.migration.failed/skipped`。
- **AUMID 清理**：卸载插件不会自动删除 `HKCU\Software\Classes\AppUserModelId\DSH.TaskNotifier`，需要时可手动删除。
- **代码更新需重启**：运行中的桌面端不会热重载已加载的 ESM 模块；升级插件后重启一次 DeepSeek Harness。
- **版本范围**：要求 DSH `^0.3.0-rc.4`（实测 0.3.0-rc.4，并复验了 rc.1–rc.4 之间的接口变化）；DSH 0.4 及以上的版本未经实测，验证后再放宽范围。


## 发布（维护者）

`docs/index.json` 已改为 **registry 驱动**（市场索引脚本从 npm registry 读取，只列出已发布的版本）。发布新版本后运行 `npm run market:index` 重新生成索引，再把 `docs/` 的改动一起提交；未发布到 npm 的版本不会出现在索引里。

## 收录声明

本插件授权第三方 DSH 插件目录收录并展示本仓库信息（下列英文原文为 dsh-plugin.org 扫描器所要求）：

This project authorizes [DSH Plugin](https://dsh-plugin.org/) to list this repository and display its plugin information.

# DSH 任务通知（dsh-task-notifier）

[![npm](https://img.shields.io/npm/v/@lizhijie429/dsh-task-notifier.svg)](https://www.npmjs.com/package/@lizhijie429/dsh-task-notifier)
[![release](https://img.shields.io/github/v/tag/lizhijie429/dsh-task-notifier?label=release&logo=github)](https://github.com/lizhijie429/dsh-task-notifier/releases)
[![license](https://img.shields.io/npm/l/@lizhijie429/dsh-task-notifier.svg)](https://github.com/lizhijie429/dsh-task-notifier/blob/main/LICENSE)

[简体中文](README.md) | [English](README.en.md) | [项目主页](https://lizhijie429.github.io/dsh-task-notifier/)

> 包名是完整的 `@lizhijie429/dsh-task-notifier`；npm 上无 scope 的 `dsh-task-notifier` 是另一个包。

在 DSH 任务完成、失败、取消、等待审批或等待回答时发送系统通知，并在网络 / 模型请求失败导致任务中断时自动发送“继续”，让长任务不必一直盯着屏幕。

## 解决的问题

- 长任务结束时不在电脑前，无法及时知道完成、失败或被阻塞。
- Agent 等待审批、提问或计划确认时没有提醒。
- 网络抖动或模型请求失败后任务停在半路，需要人工再发一次“继续”。
- 通知内容可能暴露会话、工具名或问题摘要，缺少隐私开关。

## 核心能力

- **任务状态通知**：完成、失败、阻塞、输出上限、意外中断、取消。
- **需要操作时提醒**：审批等待、`ask_user_question` 提问、计划模式审批；未处理时按间隔重复提醒，处理后立即停止。
- **自动继续**：重试预算耗尽后自动发送“继续”，支持次数、冷却、失败码和 provider 重试等待配置。
- **总开关**：一键关闭通知与自动继续，插件仍保持挂载。
- **点击回到 DSH**：三平台通知都支持点击打开 `clickUrl`（默认 `dsh://open`）；Windows Toast 另带“打开 DSH”动作按钮，macOS 点击需安装 `terminal-notifier`。
- **隐私控制**：可隐藏通知正文预览、关闭提示音、限制正文长度。
- **多平台**：Windows Toast、macOS Notification Center、Linux `notify-send`，也可只写日志。
- **零运行时依赖**：只用 Node 内置模块。

## 安装

桌面端：**插件页 → 添加插件**，输入 `@lizhijie429/dsh-task-notifier`。

Web / headless / 自建 profile：

```powershell
dsh plugin --profile web add "@lizhijie429/dsh-task-notifier"
```

安装后，在 **插件** 页找到已安装的插件包，点击「包含的组件」中的 **DSH 任务通知 ›** 打开插件设置页。`showInSettings` 默认为 `true`，因此 **设置 → DSH 任务通知** 也会出现入口；不需要时可在插件设置页关闭。调试日志默认位于 `~/.dsh/task-notifier/task-notifier.log`。

> 请从 npm 安装，不要把插件目录用绝对路径插入 profile patch。旧版按绝对路径安装时，先删除残留的 `- insert:` 条目，再重新安装。

## 使用

安装后默认启用，正常执行任务即可。插件读取持久化会话事件，不修改任务内容；需要操作时会在系统通知中提醒你回到 DSH 处理。

- 想暂时安静：在设置页关闭总开关 `enabled`。
- 只关心最终结果：关闭 `notifyOnStart`、`notifyOnStep`，保留 `notifyOnComplete` / `notifyOnError`。
- 不想自动续跑：关闭 `autoContinue.enabled`。
- 锁屏或共享屏幕场景：开启 `privacyMode`，并关闭 `includePreview`。
- 修改通知通道 / Windows 通知身份 / 日志路径：这些是挂载期选项，写在 profile patch 中，保存后重载插件。

## 设置入口

插件设置页始终可以从 **插件** 页打开：进入已安装的插件包，在「包含的组件」中点击 **DSH 任务通知 ›**。

**DSH 设置弹窗入口**（`showInSettings`，默认 `true`）：在插件设置页勾选「在 DSH 设置弹窗中显示入口」并保存后，**设置** 弹窗左侧导航会显示「DSH 任务通知」；取消勾选并保存即可移除。修改保存后即时生效。

## 基本配置

可在设置页修改，也可写在 profile patch 的 `- id: task-notifier` 下。

设置页采用标签居左、控件居右的布局；下拉框使用 DSH 共享菜单组件，展开面板、选中勾、悬停和键盘导航与通用设置一致，并与输入框共享右侧对齐边界。分区卡片使用通用设置同款的 0.5px 细描边、填充底色、20px 圆角和 16px 内边距，行间以同款 0.5px 实线分隔。带说明的字段在标签后显示可聚焦的 ⓘ 按钮，鼠标悬停、键盘聚焦或按下时才以固定定位、自动夹取到视口内的浮层展示说明，不再在控件下方常驻说明行；说明文字保留在 DOM 中并由 `aria-describedby` 关联。

| 字段 | 默认值 | 说明 |
| --- | --- | --- |
| `enabled` | `true` | 总开关 |
| `showInSettings` | `true` | 是否在 DSH 设置弹窗左侧导航显示入口；关闭后仍可从插件页打开设置 |
| `notifyOnComplete` | `true` | 完成 / 输出上限通知 |
| `notifyOnError` | `true` | 失败 / 阻塞 / 中断通知 |
| `notifyOnAbort` | `false` | 用户取消通知 |
| `notifyOnApproval` | `true` | 审批等待提醒 |
| `notifyOnQuestion` | `true` | 提问 / 计划审批提醒 |
| `reminderMs` | `60000` | 未处理提醒间隔；`0` 关闭重复提醒 |
| `reminderMax` | `5` | 每个事项最多提醒次数 |
| `privacyMode` | `false` | 系统通知隐藏敏感详情 |
| `includePreview` | `false` | 是否附带模型输出预览 |
| `clickUrl` | `dsh://open` | 点击通知时打开的目标；仅 `dsh:` / `http:` / `https:`，`false` 关闭点击动作 |
| `locale` | `zh` | `zh` / `en` / `auto` |
| `autoContinue.enabled` | `true` | 启用失败后自动继续 |
| `autoContinue.maxAttempts` | `3` | 每个任务最多继续次数 |
| `autoContinue.cooldownMs` | `5000` | 两次继续的最小间隔 |
| `autoContinue.requireRetryExhausted` | `true` | 仅在重试预算耗尽后继续 |

完整字段与默认值见 [docs/DETAIL.zh.md](docs/DETAIL.zh.md)。

## 通知通道

| 平台 | 实现 | 说明 |
| --- | --- | --- |
| Windows | 原生 Toast，失败时降级为可点击托盘气泡 | Toast 点击走 `dsh://open` 协议并显示“打开 DSH”按钮；依赖 PowerShell 5.1 和系统通知权限 |
| macOS | 优先 `terminal-notifier`，否则 `osascript` | `terminal-notifier` 支持点击 `-open`（`brew install terminal-notifier`，安装后重载插件或重启 DSH）；未安装或运行失败时自动回退到不可点击的 `osascript` 通知 |
| Linux | `notify-send -A`（libnotify 0.8+），旧版回退 `gjs` | 需要桌面会话 D-Bus 和支持 `actions` 的通知守护进程；点击后由 `xdg-open` / `gio open` 打开目标；后台监听最多保留 64 个，优先淘汰进度/完成类 |
| `log` / `none` | 只写日志 / 完全静默 | 用于调试、CI 或无桌面环境 |

`channel: auto` 会按平台自动选择；对应命令不可用时回退到 `log` 并写入告警。

**点击打开如何工作**：`clickUrl` 默认是 `dsh://open`。DSH Desktop 在 Windows 注册 `dsh` 协议、在 macOS 的 `open-url` 中处理 `dsh://open`、在 Linux 打包 desktop entry 中声明 `dsh` scheme，所以点击通知会被系统交回 DSH 并聚焦主窗口。Windows 由 Toast 协议激活直接完成；macOS 由 `terminal-notifier -open` 保存点击动作；Linux 由 `notify-send -A default=…` 或旧版 libnotify 的 `gjs` 助手（GNOME 自带，同一 D-Bus 连接发送 Notify 并监听 `ActionInvoked`）监听动作后调用系统 opener。若只在浏览器/Web 模式使用 DSH，可把 `clickUrl` 设为 DSH Web 地址（`http://` 或 `https://`）。

## 已知限制

- 通知投递是尽力而为的异步操作，极短的 headless 任务可能只留下日志。
- 通知不含批准 / 拒绝 / 回答按钮，实际操作仍需在 DSH 中完成；点击只打开 `clickUrl`，不能定位到具体会话。
- 点击打开依赖平台助手与协议：Windows 原生可用；macOS 需安装 `terminal-notifier`，否则（或运行失败时）回退为不可点击的 `osascript` 通知；Linux 需 `notify-send` 0.8+ 或 `gjs`（旧版 libnotify 回退，GNOME 自带；其他桌面缺少两者时降级为普通通知），且通知守护进程支持 `actions`（GNOME、KDE Plasma、dunst 支持）；无 DSH Desktop 时 `dsh://open` 没有协议处理程序，请把 `clickUrl` 改为 Web 地址。
- 专注助手、勿扰模式或系统通知权限可能静音横幅。
- 自动继续只处理网络 / 模型请求类临时失败；鉴权、额度、用户取消等不会继续。
- 自动继续次数保存在内存中，DSH 进程重启后重置。
- 子代理默认静默；开启 `notifySubagents` 后才会通知，且子代理不会自动继续。

## 兼容性与开发

- DSH `^0.3.0-rc.5`，Node.js `>=24.9`（已在 DSH 0.3.0-rc.5 实测）。
- 设置通过 DSH `ConfigEditor` 保存到当前 profile，普通字段修改后即时生效。
- 测试：`npm test`。

## 插件市场与社区收录

- 统一插件市场索引（format 1）：<https://lizhijie429.github.io/dsh-plugins/index.json>。在 DSH **插件 → 实验性插件 → 开启「自定义插件市场」→ 发现 → 添加索引源** 订阅。
- 本项目授权 [DSH Plugin](https://dsh-plugin.org/) 收录本仓库，并在该站展示插件信息。

## License

MIT

## 其他插件

- [临时文件](https://github.com/lizhijie429/dsh-root-temp-guard)
- [推送隐私检查](https://github.com/lizhijie429/dsh-push-privacy-guard)
- [运行时门禁](https://github.com/lizhijie429/dsh-plugin-runtime-gate)

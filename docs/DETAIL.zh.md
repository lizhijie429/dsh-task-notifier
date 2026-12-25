![任务结束弹出桌面通知，失败后自动发送「继续」](preview.svg)

## 功能

`dsh-task-notifier` 是 DeepSeek Harness（DSH）的 Host 插件：订阅持久化会话事件，把一轮任务的结局（完成 / 失败 / 阻塞 / 达到输出上限 / 意外中断 / 取消）变成操作系统通知；在 DSH 等待你操作时（审批、`ask_user_question` 提问、计划审批）按间隔重复提醒并带提示音；网络/模型请求失败且重试预算耗尽后，自动发送「继续」让任务接着跑。

通知通道为 Windows Toast（使用 DSH 图标与 AUMID）、macOS 通知中心或 Linux `notify-send`；另有 `log`（只写日志）与 `none`（静默）通道用于调试和 CI。调试日志是 JSONL 文件，位于 `~/.dsh/task-notifier/`。

点击通知会打开 `clickUrl`（默认 `dsh://open`，用于聚焦 DSH Desktop）。Windows 通过 WinRT Toast 协议激活完成，并额外提供“打开 DSH”按钮；托盘气泡降级路径会保持消息循环以接收 `BalloonTipClicked`。macOS 优先使用 `terminal-notifier -open`（`brew install terminal-notifier`），未安装或运行失败时回退为不可点击的 `osascript` 通知。Linux 在 libnotify 0.8+ 使用 `notify-send -A default=…`，旧版回退到随包提供的 `gjs` 助手（`lib/linux-notify-gjs.js`，GNOME 自带）：在同一 D-Bus 连接上发送 Notify 并监听 `ActionInvoked`，随后通过 `xdg-open`/`gio open` 打开目标。只允许 `dsh:`、`http:`、`https:` 目标；纯 Web 部署请把 `clickUrl` 设为 DSH Web 地址。

## 配置

在插件设置页修改（从 **插件** 页点击组件行「DSH 任务通知 ›」打开）。`showInSettings` 默认为 `true`，因此 DSH **设置** 弹窗左侧导航也会显示「DSH 任务通知」入口，可在设置页取消勾选关闭；插件页入口不受影响。设置走 DSH 0.3 官方设置链：页面读取 `task-notifier` 这个 Host 条目的 volatile 配置表单，用原子字段操作保存，由 DSH `ConfigEditor` 写入当前 profile 的插件配置，并触发 Loader 即时生效、无需重挂载。设置页分区卡片使用 DSH 通用设置同款的 0.5px 细描边、填充底色、20px 圆角与 16px 内边距，行间以 0.5px 实线分隔。带说明的字段在标签后显示可聚焦的 ⓘ 按钮，鼠标悬停、键盘聚焦或按下时才以固定定位并夹取到视口内的浮层展示说明，不再在控件下方常驻说明行；说明文字仍保留在 DOM 中，由 `aria-describedby` 关联。

所有字段也可以写在 profile patch 的 `- id: task-notifier` 覆盖里；完整默认值表见仓库 README。要点：

- `enabled`（默认 `true`）是总开关：关闭后插件仍挂载，但不发通知、不自动继续。
- `showInSettings`（默认 `true`）控制是否在 DSH 设置弹窗左侧导航显示本插件入口；仅影响设置弹窗导航，不改变插件页入口。
- 自动继续：`autoContinue.enabled`（默认 `true`）、`autoContinue.requireRetryExhausted`（默认 `true`，仅在重试预算耗尽后继续）、`autoContinue.retryableCodes`（默认 DSH 0.3 内置重试的 6 个失败码）。
- `locale` 支持 `zh` / `en` / `auto`；`auto` 跟随 Host 环境，保存后仍是 `auto`。
- `clickUrl`（默认 `dsh://open`）是三平台通知点击时打开的目标，`false` 关闭；它是 volatile 字段，设置页修改后对下一条通知立即生效，无需重挂载。
- 已排程的审批/提问提醒在触发时会重新读取实时配置：此时关闭 `notifyOnApproval`、`notifyOnQuestion`、子代理可见性或总开关 `enabled`，会丢弃待发提醒而不再弹出过期的系统通知。
- `channel`、`windowsAppId`、`windowsAppName`、`logFile` 是挂载期选项：只在 profile patch 中配置，改动会重载插件。

0.13 之前的设置文件 `~/.dsh/task-notifier/user-settings.json` 会在首次挂载时一次性迁移进 profile 配置，随后改名为 `user-settings.json.migrated`，运行时不再读取它。

## 限制

- 通知是尽力而为的异步投递；很短的 headless 任务可能只写进调试日志。
- Windows Toast 依赖 PowerShell 5.1 与系统通知设置；专注助手/勿扰可能静音横幅和提示音。
- 审批/提问通知不含批准/拒绝/作答控件，操作仍需回到 DSH。
- 点击打开依赖平台助手：macOS 需安装 `terminal-notifier`（否则通知不可点击），Linux 需 `notify-send` 0.8+ 或 `gjs` 回退（GNOME 环境自带）且通知守护进程支持 `actions`；两者都不可用时会降级为普通通知。没有 DSH Desktop 时 `dsh://open` 没有协议处理程序，请改为 `http(s)` Web 地址。
- 自动继续只针对网络/模型请求类失败（`AUTH`、`QUOTA`、无网络特征的 `UNKNOWN`、用户取消都不继续），预算保存在内存中，进程重启后重置。

![任务结束弹出桌面通知，失败后自动发送「继续」](preview.svg)

## 功能

`dsh-task-notifier` 是 DeepSeek Harness（DSH）的 Host 插件：订阅持久化会话事件，把一轮任务的结局（完成 / 失败 / 阻塞 / 达到输出上限 / 意外中断 / 取消）变成操作系统通知；在 DSH 等待你操作时（审批、`ask_user_question` 提问、计划审批）按间隔重复提醒并带提示音；网络/模型请求失败且重试预算耗尽后，自动发送「继续」让任务接着跑。

通知通道为 Windows Toast（使用 DSH 图标与 AUMID）、macOS 通知中心或 Linux `notify-send`；另有 `log`（只写日志）与 `none`（静默）通道用于调试和 CI。调试日志是 JSONL 文件，位于 `~/.dsh/task-notifier/`。

## 配置

在 **DSH 设置 → 任务通知** 中修改（以 bundle 方式安装时，插件页该行还有「配置」按钮）。设置走 DSH 0.3 官方设置链：页面读取 `task-notifier` 这个 Host 条目的 volatile 配置表单，用原子字段操作保存，由 DSH `ConfigEditor` 写入当前 profile 的插件配置，并触发 Loader 即时生效、无需重挂载。

所有字段也可以写在 profile patch 的 `- id: task-notifier` 覆盖里；完整默认值表见仓库 README。要点：

- `enabled`（默认 `true`）是总开关：关闭后插件仍挂载，但不发通知、不自动继续。
- 自动继续：`autoContinue.enabled`（默认 `true`）、`autoContinue.requireRetryExhausted`（默认 `true`，仅在重试预算耗尽后继续）、`autoContinue.retryableCodes`（默认 DSH 0.3 内置重试的 6 个失败码）。
- `locale` 支持 `zh` / `en` / `auto`；`auto` 跟随 Host 环境，保存后仍是 `auto`。
- `channel`、`windowsAppId`、`windowsAppName`、`logFile` 是挂载期选项：只在 profile patch 中配置，改动会重载插件。

0.13 之前的设置文件 `~/.dsh/task-notifier/user-settings.json` 会在首次挂载时一次性迁移进 profile 配置，随后改名为 `user-settings.json.migrated`，运行时不再读取它。

## 限制

- 通知是尽力而为的异步投递；很短的 headless 任务可能只写进调试日志。
- Windows Toast 依赖 PowerShell 5.1 与系统通知设置；专注助手/勿扰可能静音横幅和提示音。
- 审批/提问通知不含批准/拒绝/作答控件，操作仍需回到 DSH。
- 自动继续只针对网络/模型请求类失败（`AUTH`、`QUOTA`、无网络特征的 `UNKNOWN`、用户取消都不继续），预算保存在内存中，进程重启后重置。

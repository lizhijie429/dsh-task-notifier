window.__ModuleLoader__.load({
	id: "@lizhijie429/dsh-task-notifier",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		const React = require("react");
		const { Menu, IconChevronDownOutlineRegular } = require("@deepseek-ai/dsh-client-ui-primitives/client");
		const h = React.createElement;

		/** Browser-side namespace for the settings page. */
		const NS = "task-notifier.settings";
		/** Host entry id whose configuration this page edits. */
		const ROW_NAMESPACE = "task-notifier";
		/** Package name used by the plugin manager's row slot key. */
		const PACKAGE_NAME = "@lizhijie429/dsh-task-notifier";

		/**
		 * Settings-navigation artwork: a DSH-style 16px outline bell. The market
		 * row keeps the full-colour plugin icon; this monochrome glyph only paints
		 * the settings rail and inherits the shell's current text colour.
		 */
		const SECTION_ICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="100%" height="100%" fill="none" stroke-width="1.3" aria-hidden="true"><path vector-effect="non-scaling-stroke" d="M8 2.25C5.72 2.25 3.875 4.095 3.875 6.375V8.2C3.875 9.13 3.53 10.02 2.9 10.71L2.185 11.49C2.025 11.665 2.15 11.95 2.385 11.95H13.615C13.85 11.95 13.975 11.665 13.815 11.49L13.1 10.71C12.47 10.02 12.125 9.13 12.125 8.2V6.375C12.125 4.095 10.28 2.25 8 2.25Z" stroke="currentColor" stroke-linejoin="round"></path><path vector-effect="non-scaling-stroke" d="M6.375 13.25C6.625 13.725 7.275 14.05 8 14.05C8.725 14.05 9.375 13.725 9.625 13.25" stroke="currentColor" stroke-linecap="round"></path></svg>`;

		/** Gap between a hint bubble and the info button it belongs to. */
		const TIP_GAP = 10;

		/** Keep a hint bubble this far away from the viewport edges. */
		const TIP_MARGIN = 8;

		/**
		 * Scroll handlers installed while a hint bubble is open, keyed by the
		 * button that opened it. The page is rendered inside the settings scroll
		 * pane, so scrolling moves the button away from a fixed bubble; the bubble
		 * closes instead of pointing at nothing.
		 */
		const TIP_SCROLL_HIDERS = new WeakMap();

		/** Chinese copy. */
		const zh = {
			nav: "DSH 任务通知",
			title: "DSH 任务通知",
			subtitle: "任务结束、需要授权或需要你回答时发送系统通知，并在网络/模型失败后自动继续。",
			badge: "即时生效",
			loading: "正在读取配置…",
			retry: "重试",
			unavailable: "配置表单暂不可用：请确认插件已在当前 profile 中启用，且 DSH Web 客户端已连接。",
			readonly: "当前连接没有写入权限。",
			save: "保存",
			saving: "保存中…",
			discard: "放弃修改",
			resetDefaults: "恢复默认",
			resetDone: "已恢复默认：本插件在 profile 中的设置覆盖已清除。",
			confirmResetDefaults: "确定恢复默认？这会清除本插件在 profile 中的设置覆盖，回到 profile patch / 内置默认值。",
			saved: "已保存。",
			noChanges: "没有需要保存的修改。",
			discarded: "已放弃未保存的修改。",
			unsaved: "有 {count} 项修改未保存。",
			conflict: "配置已在别处修改，已刷新，请重新确认后再保存。",
			saveFailed: "保存失败，请查看 DSH 日志。",
			disabledNote: "已停用：插件仍然挂载，但不会发送通知，也不会自动继续。",
			required: "不能为空。",
			range: "数值超出允许范围。",
			invalidUrl: "只支持有效的 dsh:、http:、https: 链接，或关闭点击动作。",
			titleTooLong: "标题前缀最多 60 个字符。",
			retryCodes: "至少保留一个失败码。",
			clickEnable: "启用通知点击打开",
			clickUrl: "点击目标",
			clickHint:
				"点击通知时由系统打开该链接；默认 dsh://open 会聚焦 DSH。Windows 直接使用 Toast 协议动作；macOS 需安装 terminal-notifier 才能点击；Linux 需 notify-send 0.8+ 或 gjs（旧版 libnotify 回退），且通知守护进程支持 actions。",
			fieldHelp: "字段说明",
			retryHint: "用逗号或换行分隔，例如 TRANSPORT, TIMEOUT。",
			settingsEntryHint: "开启后，DSH 设置弹窗的左侧导航会显示本插件；关闭后仍可从「插件」页点击插件行打开此页面。保存后立即生效。",
			footer:
				"保存后写入当前 profile 的插件配置（DSH ConfigEditor），并立即应用到运行中的插件。通知通道、Windows 通知身份与日志文件属于挂载期选项，请在 profile patch 中修改（改动会重载插件）。",
			sections: {
				master: "总开关",
				notifications: "任务通知",
				actions: "需要你操作时的提醒",
				presentation: "显示与隐私",
				autoContinue: "自动继续",
			},
			sectionHints: {
				master: "关闭后插件仍然挂载，但不发送通知，也不自动继续；保存后立即生效。",
				notifications: "选择哪些任务状态需要通知。",
				actions: "审批、提问和计划审批不区分 DSH 是否在前台，始终提醒。",
				presentation: "控制标题、文案语言、敏感信息与通知点击行为。",
				autoContinue: "网络/模型请求失败后自动发送「继续」。",
			},
			fields: {
				enabled: "启用任务通知",
				notifyOnStart: "任务开始",
				notifyOnComplete: "任务完成 / 输出上限",
				notifyOnError: "任务失败 / 阻塞 / 中断",
				notifyOnAbort: "任务取消",
				notifyOnStep: "每一步（调试）",
				notifySubagents: "子代理会话",
				notifyOnApproval: "审批等待",
				notifyOnQuestion: "模型提问 / 计划审批",
				approvalGraceMs: "审批宽限期（毫秒）",
				questionGraceMs: "提问宽限期（毫秒）",
				reminderMs: "重复提醒间隔（毫秒，0 关闭）",
				reminderMax: "最多提醒次数（0 只发首次）",
				actionSound: "审批/提问提示音",
				locale: "通知文案语言",
				titleSessionLabel: "标题附加短会话标签",
				privacyMode: "锁屏隐私模式",
				titlePrefix: "标题前缀",
				maxBodyChars: "正文最大字符数",
				includePreview: "附模型输出预览",
				showInSettings: "在 DSH 设置弹窗中显示入口",
				clickUrl: "点击目标",
				"autoContinue.enabled": "启用自动继续",
				"autoContinue.message": "自动发送的消息",
				"autoContinue.maxAttempts": "每个任务最多继续次数",
				"autoContinue.cooldownMs": "两次继续的最小间隔（毫秒）",
				"autoContinue.requireRetryExhausted": "仅重试预算耗尽时继续",
				"autoContinue.respectProviderRetryAfter": "遵循 provider 重试等待",
				"autoContinue.retryableCodes": "可继续的失败码",
				autoContinue: {
					enabled: "启用自动继续",
					message: "自动发送的消息",
					maxAttempts: "每个任务最多继续次数",
					cooldownMs: "两次继续的最小间隔（毫秒）",
					requireRetryExhausted: "仅重试预算耗尽时继续",
					respectProviderRetryAfter: "遵循 provider 重试等待",
					retryableCodes: "可继续的失败码",
				},
			},
			options: {
				zh: "中文",
				en: "English",
				localeAuto: "跟随 Host",
			},
		};

		/** English copy. */
		const en = {
			nav: "DSH Task Notifier",
			title: "DSH Task Notifier",
			subtitle: "Send OS notifications when a task finishes or needs your approval/answer, and continue after network/model failures.",
			badge: "Applies live",
			loading: "Loading configuration…",
			retry: "Retry",
			unavailable: "The configuration form is not available: make sure the plugin is enabled in this profile and the DSH web client is connected.",
			readonly: "This connection cannot write settings.",
			save: "Save",
			saving: "Saving…",
			discard: "Discard changes",
			resetDefaults: "Restore defaults",
			resetDone: "Defaults restored: this plugin's profile overrides were cleared.",
			confirmResetDefaults: "Restore defaults? This clears this plugin's profile overrides and falls back to the profile patch / built-in defaults.",
			saved: "Saved.",
			noChanges: "Nothing to save.",
			discarded: "Unsaved changes discarded.",
			unsaved: "{count} unsaved change(s).",
			conflict: "These settings changed elsewhere and were refreshed; review them and save again.",
			saveFailed: "Save failed; see the DSH log.",
			disabledNote: "Disabled: the plugin stays mounted but sends no notification and never auto-continues.",
			required: "This field is required.",
			range: "The value is outside the allowed range.",
			invalidUrl: "Use a valid dsh:, http: or https: URL, or disable the click action.",
			titleTooLong: "The title prefix may contain at most 60 characters.",
			retryCodes: "Keep at least one failure code.",
			clickEnable: "Enable click to open from notifications",
			clickUrl: "Click target",
			clickHint:
				"The OS opens this link when a notification is clicked; the default dsh://open focuses DSH. Windows uses the toast protocol action directly. On macOS install terminal-notifier for click support; on Linux use notify-send 0.8+ or the gjs fallback with a notification daemon that supports actions.",
			fieldHelp: "Field help",
			retryHint: "Separate codes with commas or newlines, e.g. TRANSPORT, TIMEOUT.",
			settingsEntryHint: "When on, this plugin appears in the DSH Settings dialog navigation. When off, open this page from the plugin row on the Plugins page. Applies after saving.",
			footer:
				"Saving writes this plugin's config in the active profile (DSH ConfigEditor) and applies it to the running plugin immediately. Notification channel, Windows toast identity and log file are mount-time options: edit them in the profile patch (a change remounts the plugin).",
			sections: {
				master: "Master switch",
				notifications: "Task notifications",
				actions: "Action-needed alerts",
				presentation: "Presentation and privacy",
				autoContinue: "Auto-continue",
			},
			sectionHints: {
				master: "Off keeps the plugin mounted but stops notifications and auto-continue; the change applies immediately.",
				notifications: "Choose which terminal task states notify you.",
				actions: "Approvals, questions and plan reviews always alert, even when DSH is in the foreground.",
				presentation: "Title, copy language, sensitive details and notification click behaviour.",
				autoContinue: "Submit “继续” automatically after network/model-request failures.",
			},
			fields: {
				enabled: "Enable task notifications",
				notifyOnStart: "Task start",
				notifyOnComplete: "Task complete / output limit",
				notifyOnError: "Task failed / blocked / interrupted",
				notifyOnAbort: "Task cancelled",
				notifyOnStep: "Every step (debug)",
				notifySubagents: "Sub-agent sessions",
				notifyOnApproval: "Pending approval",
				notifyOnQuestion: "Question / plan review",
				approvalGraceMs: "Approval grace (ms)",
				questionGraceMs: "Question grace (ms)",
				reminderMs: "Reminder interval (ms, 0 disables)",
				reminderMax: "Max reminders (0 = first alert only)",
				actionSound: "Action alert sound",
				locale: "Notification copy language",
				titleSessionLabel: "Short session label in title",
				privacyMode: "Lock-screen privacy mode",
				titlePrefix: "Title prefix",
				maxBodyChars: "Body character limit",
				includePreview: "Include model output preview",
				showInSettings: "Show entry in DSH Settings dialog",
				clickUrl: "Click target",
				"autoContinue.enabled": "Enable auto-continue",
				"autoContinue.message": "Prompt text",
				"autoContinue.maxAttempts": "Attempts per task",
				"autoContinue.cooldownMs": "Minimum spacing (ms)",
				"autoContinue.requireRetryExhausted": "Only continue exhausted retry budgets",
				"autoContinue.respectProviderRetryAfter": "Honor provider retry-after",
				"autoContinue.retryableCodes": "Eligible failure codes",
				autoContinue: {
					enabled: "Enable auto-continue",
					message: "Prompt text",
					maxAttempts: "Attempts per task",
					cooldownMs: "Minimum spacing (ms)",
					requireRetryExhausted: "Only continue exhausted retry budgets",
					respectProviderRetryAfter: "Honor provider retry-after",
					retryableCodes: "Eligible failure codes",
				},
			},
			options: {
				zh: "Chinese",
				en: "English",
				localeAuto: "Follow Host",
			},
		};

		/** Fallback copy when the locale service is unavailable. */
		function fallbackDict() {
			try {
				const lang = globalThis?.document?.documentElement?.lang || globalThis?.navigator?.language || "";
				return /^en/i.test(lang) ? en : zh;
			} catch {
				return zh;
			}
		}

		/** Resolve a dotted dictionary key such as `sections.notifications`. */
		function lookup(dict, key) {
			let node = dict;
			for (const part of String(key).split(".")) {
				if (node === null || typeof node !== "object" || !(part in node)) return undefined;
				node = node[part];
			}
			return typeof node === "string" ? node : undefined;
		}

		/** Resolve one dictionary key with a readable fallback. */
		function makeTranslator(t) {
			const fallback = fallbackDict();
			return (key) => {
				try {
					const value = typeof t === "function" ? t(key) : undefined;
					if (typeof value === "string" && value.length > 0 && value !== key) return value;
				} catch {
					// fall through to the local dictionary
				}
				return lookup(fallback, key) ?? lookup(zh, key) ?? key;
			};
		}

		/**
		 * Flatten a nested copy dictionary into the dotted `section.key` form the
		 * DSH locale service stores: its `LocaleDict` is a flat string map and a
		 * lookup is one property read, so a nested object would otherwise resolve
		 * to the key itself.
		 */
		function flattenDictionary(dict, prefix = "", target = {}) {
			for (const [key, value] of Object.entries(dict)) {
				const path = prefix === "" ? key : `${prefix}.${key}`;
				if (value !== null && typeof value === "object") flattenDictionary(value, path, target);
				else if (typeof value === "string") target[path] = value;
			}
			return target;
		}

		/** Client-side display defaults; the host remains authoritative on save. */
		const DEFAULT = {
			enabled: true,
			showInSettings: true,
			notifyOnStart: false,
			notifyOnComplete: true,
			notifyOnError: true,
			notifyOnAbort: false,
			notifyOnStep: false,
			notifySubagents: false,
			notifyOnApproval: true,
			approvalGraceMs: 1000,
			notifyOnQuestion: true,
			questionGraceMs: 1000,
			locale: "zh",
			reminderMs: 60000,
			reminderMax: 5,
			actionSound: true,
			clickUrl: "dsh://open",
			titleSessionLabel: true,
			privacyMode: false,
			titlePrefix: "DSH",
			maxBodyChars: 240,
			includePreview: false,
			autoContinue: {
				enabled: true,
				message: "继续",
				maxAttempts: 3,
				cooldownMs: 5000,
				requireRetryExhausted: true,
				respectProviderRetryAfter: true,
				retryableCodes: [
					"EMPTY_RESPONSE", "INVALID_TOOL_ARGUMENTS", "RATE_LIMIT", "SERVER", "TIMEOUT", "TRANSPORT",
				],
			},
		};

		const BOOLEAN_FIELDS = [
			"enabled", "notifyOnStart", "notifyOnComplete", "notifyOnError", "notifyOnAbort", "notifyOnStep",
			"notifySubagents", "notifyOnApproval", "notifyOnQuestion", "actionSound",
			"showInSettings", "titleSessionLabel", "privacyMode", "includePreview",
		];
		const NUMBER_FIELDS = [
			"approvalGraceMs", "questionGraceMs", "reminderMs", "reminderMax", "maxBodyChars",
		];
		const NUMBER_RULES = {
			approvalGraceMs: [0, 60000],
			questionGraceMs: [0, 60000],
			reminderMs: [0, 3600000],
			reminderMax: [0, 10],
			maxBodyChars: [60, 2000],
			// `readNumber` receives the nested autoContinue object, so its bounds
			// are keyed by the bare field names.
			maxAttempts: [1, 50],
			cooldownMs: [0, 600000],
		};
		/** Auto-continue leaves in form order; every one is a volatile config field. */
		const AUTO_FIELDS = [
			"enabled", "message", "maxAttempts", "cooldownMs", "requireRetryExhausted",
			"respectProviderRetryAfter", "retryableCodes",
		];
		/**
		 * Every field path this page edits. All of them are volatile in the Host
		 * schema, so `configForms.mutate` accepts the set/unset operations; fields
		 * consumed at mount time (channel, Windows identity, log file) are not
		 * shown here at all.
		 */
		const EDITABLE_PATHS = [
			...BOOLEAN_FIELDS.map((key) => [key]),
			...NUMBER_FIELDS.map((key) => [key]),
			["locale"],
			["titlePrefix"],
			["clickUrl"],
			...AUTO_FIELDS.map((key) => ["autoContinue", key]),
		];

		/** Turn a settings snapshot value into editable draft state. */
		function toDraft(value) {
			const source = value && typeof value === "object" ? value : {};
			const draft = {};
			for (const key of BOOLEAN_FIELDS) draft[key] = source[key] ?? DEFAULT[key];
			for (const key of NUMBER_FIELDS) draft[key] = String(source[key] ?? DEFAULT[key]);
			draft.locale = source.locale ?? DEFAULT.locale;
			draft.titlePrefix = source.titlePrefix ?? DEFAULT.titlePrefix;
			const clickValue = source.clickUrl;
			draft.clickEnabled = clickValue !== false && clickValue !== "";
			draft.clickUrlText = typeof clickValue === "string" && clickValue.length > 0 ? clickValue : DEFAULT.clickUrl;
			const auto = source.autoContinue && typeof source.autoContinue === "object" ? source.autoContinue : {};
			draft.autoContinue = {
				enabled: auto.enabled ?? DEFAULT.autoContinue.enabled,
				message: auto.message ?? DEFAULT.autoContinue.message,
				maxAttempts: String(auto.maxAttempts ?? DEFAULT.autoContinue.maxAttempts),
				cooldownMs: String(auto.cooldownMs ?? DEFAULT.autoContinue.cooldownMs),
				requireRetryExhausted: auto.requireRetryExhausted ?? DEFAULT.autoContinue.requireRetryExhausted,
				respectProviderRetryAfter: auto.respectProviderRetryAfter ?? DEFAULT.autoContinue.respectProviderRetryAfter,
				retryableCodes: Array.isArray(auto.retryableCodes)
					? auto.retryableCodes.join(", ")
					: DEFAULT.autoContinue.retryableCodes.join(", "),
			};
			return draft;
		}

		/** Deep value comparison good enough for JSON-shaped config values. */
		function same(a, b) {
			if (a === b) return true;
			if (typeof a !== typeof b) return false;
			if (a === null || b === null) return a === b;
			if (Array.isArray(a) || Array.isArray(b)) {
				if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
				return a.every((item, index) => same(item, b[index]));
			}
			if (typeof a === "object" && typeof b === "object") {
				const ak = Object.keys(a);
				const bk = Object.keys(b);
				if (ak.length !== bk.length) return false;
				return ak.every((key) => Object.prototype.hasOwnProperty.call(b, key) && same(a[key], b[key]));
			}
			return false;
		}

		/** Parse and validate one integer field. */
		function readNumber(draft, key, label, tr) {
			const raw = String(draft[key] ?? "").trim();
			if (raw.length === 0) throw new Error(`${label}: ${tr("required")}`);
			const value = Number(raw);
			const [min, max] = NUMBER_RULES[key] ?? [0, Number.MAX_SAFE_INTEGER];
			if (!Number.isInteger(value) || value < min || value > max) throw new Error(`${label}: ${tr("range")}`);
			return value;
		}

		/** Build and validate the complete config posted by the settings page. */
		function buildConfig(draft, tr) {
			const next = {};
			for (const key of BOOLEAN_FIELDS) next[key] = Boolean(draft[key]);
			for (const key of NUMBER_FIELDS) next[key] = readNumber(draft, key, tr(`fields.${key}`), tr);
			next.locale = draft.locale;
			next.titlePrefix = String(draft.titlePrefix ?? "").trim();
			if (next.titlePrefix.length === 0) throw new Error(tr("fields.titlePrefix") + ": " + tr("required"));
			if (next.titlePrefix.length > 60) throw new Error(tr("titleTooLong"));
			next.clickUrl = draft.clickEnabled ? String(draft.clickUrlText ?? "").trim() : false;
			if (next.clickUrl !== false) {
				try {
					const parsed = new URL(next.clickUrl);
					if (!["dsh:", "http:", "https:"].includes(parsed.protocol)) throw new Error("protocol");
				} catch {
					throw new Error(tr("invalidUrl"));
				}
			}
			const autoMessage = String(draft.autoContinue.message ?? "").trim();
			if (autoMessage.length === 0) throw new Error(`${tr("fields.autoContinue.message")}: ${tr("required")}`);
			const codes = String(draft.autoContinue.retryableCodes ?? "")
				.split(/[\s,;]+/)
				.map((code) => code.trim())
				.filter((code) => code.length > 0);
			if (codes.length === 0) throw new Error(tr("retryCodes"));
			next.autoContinue = {
				enabled: Boolean(draft.autoContinue.enabled),
				message: autoMessage,
				maxAttempts: readNumber(draft.autoContinue, "maxAttempts", tr("fields.autoContinue.maxAttempts"), tr),
				cooldownMs: readNumber(draft.autoContinue, "cooldownMs", tr("fields.autoContinue.cooldownMs"), tr),
				requireRetryExhausted: Boolean(draft.autoContinue.requireRetryExhausted),
				respectProviderRetryAfter: Boolean(draft.autoContinue.respectProviderRetryAfter),
				retryableCodes: codes,
			};
			return next;
		}

		/**
		 * Canonicalize a form snapshot value for comparison with `buildConfig()`.
		 * The Host stores `clickUrl: false` as an empty string, numbers stay
		 * numbers and strings keep their exact value; both sides must be compared
		 * in the same shape or an untouched page would report phantom edits.
		 */
		function canonicalConfig(value) {
			const source = value && typeof value === "object" ? value : {};
			const canonical = {};
			for (const key of BOOLEAN_FIELDS) canonical[key] = Boolean(source[key] ?? DEFAULT[key]);
			for (const key of NUMBER_FIELDS) canonical[key] = Number(source[key] ?? DEFAULT[key]);
			canonical.locale = source.locale ?? DEFAULT.locale;
			canonical.titlePrefix = String(source.titlePrefix ?? DEFAULT.titlePrefix).trim();
			canonical.clickUrl =
				source.clickUrl === false || source.clickUrl === ""
					? false
					: String(source.clickUrl ?? DEFAULT.clickUrl);
			const auto = source.autoContinue && typeof source.autoContinue === "object" ? source.autoContinue : {};
			canonical.autoContinue = {
				enabled: Boolean(auto.enabled ?? DEFAULT.autoContinue.enabled),
				message: String(auto.message ?? DEFAULT.autoContinue.message),
				maxAttempts: Number(auto.maxAttempts ?? DEFAULT.autoContinue.maxAttempts),
				cooldownMs: Number(auto.cooldownMs ?? DEFAULT.autoContinue.cooldownMs),
				requireRetryExhausted: Boolean(auto.requireRetryExhausted ?? DEFAULT.autoContinue.requireRetryExhausted),
				respectProviderRetryAfter: Boolean(
					auto.respectProviderRetryAfter ?? DEFAULT.autoContinue.respectProviderRetryAfter,
				),
				retryableCodes: Array.isArray(auto.retryableCodes)
					? auto.retryableCodes.map((code) => String(code))
					: [...DEFAULT.autoContinue.retryableCodes],
			};
			return canonical;
		}

		/** Read one dotted path out of a config-shaped object. */
		function readPath(source, path) {
			let node = source;
			for (const part of path) {
				if (node === null || typeof node !== "object") return undefined;
				node = node[part];
			}
			return node;
		}

		/**
		 * Build the atomic `set` operations that turn `current` into `next`,
		 * covering changed fields only. `unset` is never emitted for a changed
		 * field: an explicit value that equals the inherited one is still a set.
		 */
		function diffOps(next, current) {
			const ops = [];
			for (const path of EDITABLE_PATHS) {
				const before = readPath(current, path);
				const after = readPath(next, path);
				if (same(before, after)) continue;
				ops.push({ op: "set", path: [...path], value: JSON.parse(JSON.stringify(after)) });
			}
			return ops;
		}

		/**
		 * Build the `unset` operations that restore inheritance/defaults for every
		 * field this page owns. `autoContinue` itself is not volatile, so only its
		 * leaves may be unset.
		 */
		function unsetOps() {
			return EDITABLE_PATHS.map((path) => ({ op: "unset", path: [...path] }));
		}

		/**
		 * Adopt a refreshed form value while the draft has no unsaved edits.
		 * A draft that differs from the value it was built from is preserved.
		 */
		function adoptDraft(edit, pristine) {
			if (pristine === null) return edit;
			if (edit === null) return { draft: pristine, base: pristine };
			if (same(edit.draft, edit.base)) return { draft: pristine, base: pristine };
			return edit;
		}

		/**
		 * Save one draft through the shared form: validate it, diff it against the
		 * snapshot value and submit one atomic mutation at the snapshot revision.
		 * `conflict` means the Host refused the write because the namespace had
		 * changed; the form has already reloaded its snapshot.
		 * @returns {Promise<{kind:'saved'|'conflict'|'noChanges', ops:Array}>}
		 */
		async function saveDraft(form, draft, snapshotValue, revision, tr) {
			const next = buildConfig(draft, tr);
			const ops = diffOps(next, canonicalConfig(snapshotValue));
			if (ops.length === 0) return { kind: "noChanges", ops };
			const accepted = await form.mutate(ops, revision);
			return { kind: accepted ? "saved" : "conflict", ops };
		}

		/**
		 * Restore inheritance/defaults by unsetting every field this page owns.
		 * @returns {Promise<{kind:'saved'|'conflict'}>}
		 */
		async function resetToDefaults(form) {
			const snapshot = form.getSnapshot();
			const accepted = await form.mutate(unsetOps(), snapshot.revision);
			return { kind: accepted ? "saved" : "conflict" };
		}

		/**
		 * Page CSS, modelled on the Push Privacy Guard settings page: only the
		 * alias theme tokens DSH publishes, so the cards and controls follow the
		 * host's light and dark themes. `#fff` is the one literal: the label on a
		 * filled brand button.
		 */
		const CSS = `
.ntf-page { display: grid; gap: 16px; width: 100%; max-width: 1080px; color: var(--dsw-alias-label-primary, inherit); font: inherit; }
.ntf-hero { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; }
.ntf-title { margin: 0 0 4px; font-size: 22px; line-height: 30px; font-weight: 600; }
.ntf-subtitle { margin: 0; color: var(--dsw-alias-label-secondary, rgba(127, 127, 127, 0.95)); font-size: 13px; line-height: 20px; }
.ntf-badge { flex: 0 0 auto; padding: 4px 10px; border-radius: 999px; background: var(--dsw-alias-bg-layer-2, rgba(127, 127, 127, 0.1)); color: var(--dsw-alias-brand-primary, #4c8dff); font-size: 12px; font-weight: 600; white-space: nowrap; }
.ntf-grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; align-items: start; }
.ntf-card { display: grid; gap: 10px; min-width: 0; padding: 16px; border: 0.5px solid var(--dsw-alias-settings-card-stroke, var(--dsw-alias-border-l4, rgba(127, 127, 127, 0.38))); border-radius: var(--dsw-radius-xl, 20px); background: var(--dsw-alias-settings-card-fill, var(--dsw-alias-bg-layer-2, transparent)); }
.ntf-card--wide { grid-column: 1 / -1; }
.ntf-card-head { display: grid; gap: 2px; }
.ntf-card-title { margin: 0; font-size: 15px; line-height: 22px; font-weight: 600; }
.ntf-card-hint { margin: 0; color: var(--dsw-alias-label-secondary, rgba(127, 127, 127, 0.95)); font-size: 12px; line-height: 18px; }
.ntf-rows { display: grid; }
.ntf-row { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 2px 16px; align-items: start; padding: 8px 0; border-bottom: 0.5px solid var(--dsw-alias-border-l2, rgba(127, 127, 127, 0.18)); }
.ntf-row:last-child { border-bottom: 0; }
.ntf-row-label { grid-column: 1; grid-row: 1; display: flex; align-items: center; gap: 6px; min-width: 0; padding-top: 6px; font-size: 13px; line-height: 18px; }
.ntf-row-label-text { min-width: 0; cursor: default; }
.ntf-info { position: relative; display: inline-flex; align-items: center; justify-content: center; width: 18px; height: 18px; margin: 0 -4px 0 -2px; padding: 0; border: 0; border-radius: 50%; background: transparent; color: var(--dsw-alias-label-secondary, rgba(127, 127, 127, 0.8)); font: inherit; cursor: help; }
.ntf-info:hover, .ntf-info:focus-visible { color: var(--dsw-alias-brand-primary, #4c8dff); }
.ntf-info:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary, #4c8dff); outline-offset: 1px; }
.ntf-info svg { display: block; width: 14px; height: 14px; }
.ntf-tip { position: fixed; left: 0; top: 0; z-index: 60; box-sizing: border-box; width: max-content; max-width: min(280px, calc(100vw - 16px)); padding: 8px 12px; border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 6px; background: #303133; color: #fff; font-size: 12px; line-height: 18px; font-weight: 400; text-align: left; white-space: normal; overflow-wrap: anywhere; box-shadow: 0 8px 20px rgba(0, 0, 0, 0.18); opacity: 0; visibility: hidden; transform: translateY(4px); pointer-events: none; transition: opacity 0.18s ease, transform 0.18s ease, visibility 0.18s; }
.ntf-tip[data-placement="below"] { transform: translateY(-4px); }
.ntf-tip[data-open] { opacity: 1; visibility: visible; transform: translateY(0); }
.ntf-tip::after { content: ""; position: absolute; left: var(--ntf-tip-arrow, 50%); width: 8px; height: 8px; border-radius: 1px; background: #303133; }
.ntf-tip:not([data-placement="below"])::after { top: 100%; transform: translate(-50%, -50%) rotate(45deg); }
.ntf-tip[data-placement="below"]::after { top: 0; transform: translate(-50%, -50%) rotate(45deg); }
.ntf-row-control { display: flex; grid-column: 2; grid-row: 1; justify-content: flex-end; min-width: 0; }
.ntf-row-message { display: grid; grid-column: 2; grid-row: 2; gap: 2px; width: 260px; max-width: 100%; }
.ntf-row--wide { grid-template-columns: minmax(0, 1fr); }
.ntf-row--wide .ntf-row-label { grid-column: 1; grid-row: 1; padding-top: 0; }
.ntf-row--wide .ntf-row-control { grid-column: 1; grid-row: 2; justify-content: flex-start; }
.ntf-row--wide .ntf-row-message { grid-column: 1; grid-row: 3; width: auto; }
.ntf-control { display: flex; justify-content: flex-end; width: 260px; max-width: 100%; min-width: 0; }
.ntf-control--number { width: 140px; }
.ntf-input { width: 100%; max-width: 100%; box-sizing: border-box; height: 32px; padding: 0 10px; border: 0.5px solid var(--dsw-alias-border-l4, rgba(127, 127, 127, 0.38)); border-radius: 12px; background: var(--dsw-alias-bg-layer-1, transparent); color: var(--dsw-alias-label-primary, inherit); font: inherit; font-size: 14px; line-height: 22px; }
.ntf-input:hover:not(:disabled) { border-color: var(--dsw-alias-border-l3, rgba(127, 127, 127, 0.48)); }
.ntf-input:focus-visible { border-color: var(--dsw-alias-state-business-primary, #4176e6); outline: 2px solid var(--dsw-alias-state-business-primary, #4176e6); outline-offset: 1px; }
.ntf-input[aria-invalid="true"] { border-color: var(--dsw-alias-state-error-primary, #d9534f); }
.ntf-select { display: inline-flex; align-items: center; gap: 12px; height: 36px; padding: 0 14px; border: 0; border-radius: var(--dsw-radius-md, 12px); background: var(--dsw-alias-bg-module-platform, #f5f6f7); color: var(--dsw-alias-label-primary, inherit); font: inherit; font-size: 14px; line-height: 22px; white-space: nowrap; cursor: pointer; }
.ntf-select:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover, var(--dsw-alias-bg-module-platform, #f5f6f7)); }
.ntf-select:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary, #4176e6); outline-offset: 1px; }
.ntf-select[aria-invalid="true"] { box-shadow: inset 0 0 0 1px var(--dsw-alias-state-error-primary, #d9534f); }
.ntf-select-label { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.ntf-select-chevron { flex: none; }
.ntf-input:disabled { opacity: 0.6; cursor: not-allowed; }
.ntf-select:disabled { opacity: 0.6; cursor: not-allowed; }
.ntf-textarea { height: auto; min-height: 64px; padding: 8px 10px; resize: vertical; font-family: ui-monospace, SFMono-Regular, Consolas, "Liberation Mono", monospace; line-height: 18px; }
.ntf-check { width: 34px; height: 18px; margin: 0; accent-color: var(--dsw-alias-brand-primary, #4c8dff); cursor: pointer; }
.ntf-hint { margin: 0; color: var(--dsw-alias-label-secondary, rgba(127, 127, 127, 0.9)); font-size: 11px; line-height: 16px; }
.ntf-note { margin: 0; color: var(--dsw-alias-label-secondary, rgba(127, 127, 127, 0.95)); font-size: 12px; line-height: 18px; }
.ntf-error { margin: 0; color: var(--dsw-alias-state-error-primary, #d9534f); font-size: 12px; line-height: 18px; }
.ntf-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.ntf-pill { display: inline-block; padding: 1px 7px; border-radius: 999px; background: var(--dsw-alias-bg-layer-2, rgba(127, 127, 127, 0.1)); color: var(--dsw-alias-brand-primary, #4c8dff); font-size: 11px; line-height: 16px; }
.ntf-footer-card { gap: 12px; }
.ntf-button { padding: 6px 14px; border: 1px solid var(--dsw-alias-border-l1, rgba(127, 127, 127, 0.32)); border-radius: 8px; background: transparent; color: var(--dsw-alias-label-primary, inherit); font: inherit; font-size: 13px; line-height: 18px; cursor: pointer; }
.ntf-button:hover:not(:disabled) { border-color: var(--dsw-alias-brand-primary, #4c8dff); color: var(--dsw-alias-brand-primary, #4c8dff); }
.ntf-button:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary, #4c8dff); outline-offset: 2px; }
.ntf-button:disabled { opacity: 0.55; cursor: not-allowed; }
.ntf-button--primary { border-color: var(--dsw-alias-brand-primary, #4c8dff); background: var(--dsw-alias-brand-primary, #4c8dff); color: #fff; font-weight: 600; }
.ntf-button--primary:hover:not(:disabled) { color: #fff; filter: brightness(1.06); }
.ntf-toast { position: fixed; right: 18px; bottom: 18px; z-index: 30; max-width: 420px; padding: 10px 14px; border: 1px solid var(--dsw-alias-border-l1, rgba(127, 127, 127, 0.28)); border-radius: 10px; background: var(--dsw-alias-bg-overlay, var(--dsw-alias-bg-layer-2, #fff)); color: var(--dsw-alias-label-primary, inherit); font-size: 13px; line-height: 19px; }
.ntf-toast--success { border-color: var(--dsw-alias-state-success-primary, #3fa45b); }
.ntf-toast--error { border-color: var(--dsw-alias-state-error-primary, #d9534f); }
@media (max-width: 860px) {
  .ntf-row { grid-template-columns: minmax(0, 1fr); }
  .ntf-row-label { grid-column: 1; grid-row: 1; }
  .ntf-row-control { grid-column: 1; grid-row: 2; justify-content: flex-start; }
  .ntf-row-message { grid-column: 1; grid-row: 3; width: auto; }
  .ntf-control { width: 100%; }
}
`;

		const STYLE = h("style", null, CSS);

		/**
		 * Compute where a hint bubble fits around its info button.
		 *
		 * The bubble is `position: fixed`, so the settings scroll pane can no
		 * longer clip it; it is centred on the button and then clamped to the
		 * viewport, flipping below the button when there is no room above. The
		 * arrow offset keeps the pointer on the button after horizontal clamping.
		 *
		 * @param anchor - the button's viewport rect (`top`, `bottom`, `left`, `width`).
		 * @param size - the bubble's measured size.
		 * @param viewport - the window's inner size.
		 * @returns viewport coordinates, the chosen side, and the arrow offset.
		 */
		function tipPlacement(anchor, size, viewport) {
			const width = Math.min(size.width, Math.max(0, viewport.width - TIP_MARGIN * 2));
			const left = Math.min(
				Math.max(TIP_MARGIN, anchor.left + anchor.width / 2 - width / 2),
				Math.max(TIP_MARGIN, viewport.width - width - TIP_MARGIN),
			);
			const above = anchor.top - size.height - TIP_GAP >= TIP_MARGIN;
			const top = above ? anchor.top - size.height - TIP_GAP : anchor.bottom + TIP_GAP;
			const maxTop = Math.max(TIP_MARGIN, viewport.height - size.height - TIP_MARGIN);
			const arrow = Math.min(Math.max(anchor.left + anchor.width / 2 - left, 14), Math.max(14, width - 14));
			return {
				left: Math.round(left),
				top: Math.round(Math.min(Math.max(TIP_MARGIN, top), maxTop)),
				placement: above ? "above" : "below",
				arrow: Math.round(arrow),
			};
		}

		/**
		 * Reveal one hint bubble. The bubble is invisible while hidden but still
		 * laid out, so its size can be measured before placement; measuring at the
		 * viewport origin keeps the previous position out of that measurement.
		 * @param info - the info button whose bubble should open.
		 */
		function showTip(info) {
			if (!info || typeof info.querySelector !== "function") return;
			const tip = info.querySelector(".ntf-tip");
			const view = info.ownerDocument?.defaultView;
			if (tip === null || view === undefined || view === null) return;
			// Re-opening replaces a previous hover/focus listener pair.
			hideTip(info);
			tip.style.maxWidth = "";
			tip.style.left = "0px";
			tip.style.top = "0px";
			const viewport = { width: view.innerWidth, height: view.innerHeight };
			let size = { width: tip.offsetWidth, height: tip.offsetHeight };
			// `100vw` counts the window scrollbar, `innerWidth` does not: shrink to
			// the placement box when the two disagree, then re-measure the height.
			const limit = Math.max(0, viewport.width - TIP_MARGIN * 2);
			if (size.width > limit) {
				tip.style.maxWidth = `${limit}px`;
				size = { width: tip.offsetWidth, height: tip.offsetHeight };
			}
			const box = tipPlacement(info.getBoundingClientRect(), size, viewport);
			tip.style.left = `${box.left}px`;
			tip.style.top = `${box.top}px`;
			tip.style.setProperty("--ntf-tip-arrow", `${box.arrow}px`);
			tip.dataset.placement = box.placement;
			tip.dataset.open = "true";
			info.setAttribute("aria-expanded", "true");
			const onScroll = () => hideTip(info);
			TIP_SCROLL_HIDERS.set(info, onScroll);
			view.addEventListener("scroll", onScroll, true);
		}

		/**
		 * Hide one hint bubble and release the scroll listener installed by
		 * {@link showTip}.
		 * @param info - the info button whose bubble should close.
		 */
		function hideTip(info) {
			if (!info) return;
			const tip = typeof info.querySelector === "function" ? info.querySelector(".ntf-tip") : null;
			if (tip !== null) {
				delete tip.dataset.open;
				delete tip.dataset.placement;
				tip.style.left = "";
				tip.style.top = "";
				tip.style.maxWidth = "";
				tip.style.removeProperty("--ntf-tip-arrow");
			}
			try {
				info.setAttribute("aria-expanded", "false");
			} catch {
				// A detached node during teardown is not an error.
			}
			const onScroll = TIP_SCROLL_HIDERS.get(info);
			if (onScroll === undefined) return;
			info.ownerDocument?.defaultView?.removeEventListener("scroll", onScroll, true);
			TIP_SCROLL_HIDERS.delete(info);
		}

		/**
		 * Small focusable info affordance after a field label: hovering, focusing
		 * or pressing it reveals the row hint in a viewport-clamped dark bubble.
		 * The bubble carries the hint id, so the row's control and the button
		 * itself are described by the same text for screen readers, and
		 * `aria-expanded` reports whether the hint is currently shown.
		 */
		function fieldInfo(text, id, label) {
			if (text === undefined || text === null || String(text).length === 0) return null;
			return h(
				"button",
				{
					type: "button",
					className: "ntf-info",
					"aria-label": label ?? text,
					"aria-describedby": id,
					"aria-expanded": "false",
					onMouseEnter: (event) => showTip(event.currentTarget),
					onMouseLeave: (event) => hideTip(event.currentTarget),
					onFocus: (event) => showTip(event.currentTarget),
					onBlur: (event) => hideTip(event.currentTarget),
					onKeyDown: (event) => {
						if (event.key === "Escape") {
							hideTip(event.currentTarget);
							event.currentTarget.blur?.();
						}
					},
				},
				h(
					"svg",
					{ viewBox: "0 0 16 16", "aria-hidden": "true", focusable: "false" },
					h("circle", { cx: 8, cy: 8, r: 6.4, fill: "none", stroke: "currentColor", strokeWidth: 1.3 }),
					h("circle", { cx: 8, cy: 5.1, r: 0.95, fill: "currentColor" }),
					h("path", {
						d: "M8 7.3v3.9",
						fill: "none",
						stroke: "currentColor",
						strokeWidth: 1.3,
						strokeLinecap: "round",
					}),
				),
				h("span", { className: "ntf-tip", id, role: "tooltip" }, text),
			);
		}

		/** Render one card with its title, hint and rows. */
		function Card(id, tr, children) {
			return h(
				"section",
				{ key: id, className: "ntf-card" },
				h(
					"header",
					{ className: "ntf-card-head" },
					h("h3", { className: "ntf-card-title" }, tr(`sections.${id}`)),
					h("p", { className: "ntf-card-hint" }, tr(`sectionHints.${id}`)),
				),
				h("div", { className: "ntf-rows" }, ...children),
			);
		}

		/**
		 * DSH General Settings-style select. Native <select> popups are drawn by
		 * the operating system and cannot adopt the DSH menu surface, so the trigger
		 * is a button and the open panel is the host's shared Menu primitive.
		 */
		function SelectControl({ id, value, options, disabled, onChange, ariaInvalid, ariaDescribedby }) {
			const [open, setOpen] = React.useState(false);
			React.useEffect(() => {
				if (disabled) setOpen(false);
			}, [disabled]);
			const selected = options.find((option) => option.id === value) ?? options[0];
			return h(
				Menu,
				{
					open,
					onClose: () => setOpen(false),
					portal: true,
					align: "end",
					selectedId: value,
					items: options,
					onSelect: (next) => {
						setOpen(false);
						if (next !== value) onChange(next);
					},
					anchor: h(
						"button",
						{
							id,
							type: "button",
							className: "ntf-select",
							disabled,
							"aria-haspopup": "menu",
							"aria-expanded": open ? "true" : "false",
							"aria-invalid": ariaInvalid,
							"aria-describedby": ariaDescribedby,
							onClick: () => setOpen((current) => !current),
						},
						h("span", { className: "ntf-select-label" }, selected?.label ?? String(value ?? "")),
						h(IconChevronDownOutlineRegular, { size: 14, className: "ntf-select-chevron", "aria-hidden": "true" }),
					),
				},
			);
		}

		/** One label/control row; `wide` stacks the control under the label. */
		function Row(key, label, control, options = {}) {
			const wide = options.wide === true;
			const controlClass = `ntf-control${options.narrow === true ? " ntf-control--number" : ""}`;
			const hintId = options.hint === undefined ? undefined : `${options.id ?? key}-hint`;
			return h(
				"div",
				{ key, className: wide ? "ntf-row ntf-row--wide" : "ntf-row" },
				h(
					"div",
					{ className: "ntf-row-label" },
					h("label", { className: "ntf-row-label-text", htmlFor: options.id }, label),
					fieldInfo(options.hint, hintId, options.helpLabel),
				),
				h(
					"div",
					{ className: "ntf-row-control" },
					wide ? control : h("div", { className: controlClass }, control),
				),
			);
		}

		function CheckRow(key, id, label, checked, onChange, disabled, hint, helpLabel) {
			const hintId = hint === undefined ? undefined : `${id}-hint`;
			return h(
				"div",
				{ key, className: "ntf-row" },
				h(
					"div",
					{ className: "ntf-row-label" },
					h("label", { className: "ntf-row-label-text", htmlFor: id }, label),
					fieldInfo(hint, hintId, helpLabel),
				),
				h(
					"div",
					{ className: "ntf-row-control" },
					h("input", {
						id,
						type: "checkbox",
						className: "ntf-check",
						checked: Boolean(checked),
						disabled,
						"aria-describedby": hintId,
						onChange: (event) => onChange(event.target.checked),
					}),
				),
			);
		}

		/**
		 * Settings form shared by the Settings section and the plugin-row page.
		 *
		 * The page is a thin view over DSH's shared `ConfigForm` for this Host
		 * entry: reads come from its snapshot, a save is one atomic list of
		 * `set` operations for the changed fields, and "restore defaults" is the
		 * list of `unset` operations that returns every field to inheritance.
		 * A refused write means the config changed elsewhere; the form already
		 * reloaded, so the page reports the conflict and keeps the user's draft.
		 */
		function Page(props) {
			const { tr, showHeader, form, reload } = props;
			const [snapshot, setSnapshot] = React.useState(() => form.getSnapshot());
			const [edit, setEdit] = React.useState(null);
			const [busy, setBusy] = React.useState(false);
			const [toast, setToast] = React.useState(null);
			const pristine =
				snapshot.status === "ready" && snapshot.value && typeof snapshot.value === "object"
					? toDraft(snapshot.value)
					: null;

			React.useEffect(() => {
				const sync = () => setSnapshot(form.getSnapshot());
				sync();
				return form.subscribe(sync);
			}, [form]);

			React.useEffect(() => {
				setEdit((previous) => adoptDraft(previous, pristine));
			}, [snapshot.revision, snapshot.status]);

			React.useEffect(() => {
				if (toast === null) return undefined;
				const timer = setTimeout(() => setToast(null), 4600);
				return () => clearTimeout(timer);
			}, [toast]);

			if (snapshot.status === "loading") {
				return h(
					"div",
					{ className: "ntf-page" },
					STYLE,
					showHeader ? h(Header, { tr }) : null,
					h(
						"section",
						{ className: "ntf-card ntf-card--wide" },
						h("p", { className: "ntf-note" }, tr("loading")),
					),
				);
			}
			if (pristine === null) {
				return h(
					"div",
					{ className: "ntf-page" },
					STYLE,
					showHeader ? h(Header, { tr }) : null,
					h(
						"section",
						{ className: "ntf-card ntf-card--wide" },
						h(
							"p",
							{ className: "ntf-note" },
							snapshot.error ? `${tr("unavailable")} (${String(snapshot.error)})` : tr("unavailable"),
						),
						h(
							"div",
							{ className: "ntf-toolbar" },
							h(
								"button",
								{
									type: "button",
									className: "ntf-button",
									onClick: () => {
										setSnapshot({ status: "loading" });
										if (typeof reload === "function") reload();
									},
								},
								tr("retry"),
							),
						),
					),
				);
			}
			const writable = snapshot.writable !== false;
			const draft = edit === null ? pristine : edit.draft;
			const dirty = !same(draft, pristine);
			/** Adopt the latest form value after a successful write/discard. */
			const replaceDraft = () => {
				const fresh = form.getSnapshot();
				setSnapshot(fresh);
				const value =
					fresh.status === "ready" && fresh.value && typeof fresh.value === "object" ? fresh.value : undefined;
				if (value !== undefined) {
					const next = toDraft(value);
					setEdit({ draft: next, base: next });
				}
			};
			const set = (key, value) => {
				setEdit((previous) => {
					const current = previous ?? { draft: pristine, base: pristine };
					return { ...current, draft: { ...current.draft, [key]: value } };
				});
			};
			const setAuto = (key, value) => {
				setEdit((previous) => {
					const current = previous ?? { draft: pristine, base: pristine };
					return {
						...current,
						draft: { ...current.draft, autoContinue: { ...current.draft.autoContinue, [key]: value } },
					};
				});
			};
			const onSave = async () => {
				if (busy || !writable) return;
				if (!dirty) {
					setToast({ kind: "info", text: tr("noChanges") });
					return;
				}
				setBusy(true);
				setToast(null);
				try {
					const result = await saveDraft(form, draft, snapshot.value, snapshot.revision, tr);
					if (result.kind === "noChanges") {
						replaceDraft();
						setToast({ kind: "info", text: tr("noChanges") });
						return;
					}
					if (result.kind === "conflict") {
						// The form already reloaded; keep the draft so the user can
						// compare it with the refreshed values and save again.
						setToast({ kind: "error", text: tr("conflict") });
						return;
					}
					replaceDraft();
					setToast({ kind: "success", text: tr("saved") });
				} catch (error) {
					setToast({ kind: "error", text: String(error?.message ?? error) || tr("saveFailed") });
				} finally {
					setBusy(false);
				}
			};
			const onReset = () => {
				replaceDraft();
				setToast({ kind: "info", text: tr("discarded") });
			};
			const onResetDefaults = async () => {
				if (busy || !writable) return;
				if (typeof globalThis.confirm === "function" && !globalThis.confirm(tr("confirmResetDefaults"))) return;
				setBusy(true);
				setToast(null);
				try {
					const result = await resetToDefaults(form);
					if (result.kind === "conflict") {
						setToast({ kind: "error", text: tr("conflict") });
						return;
					}
					replaceDraft();
					setToast({ kind: "success", text: tr("resetDone") });
				} catch (error) {
					setToast({ kind: "error", text: String(error?.message ?? error) || tr("saveFailed") });
				} finally {
					setBusy(false);
				}
			};

			const text = (key, extra = {}) =>
				h("input", {
					id: `task-notifier-${key}`,
					type: "text",
					className: "ntf-input",
					value: draft[key] ?? "",
					disabled: !writable || busy,
					onChange: (event) => set(key, event.target.value),
					...extra,
				});
			const number = (key) =>
				text(key, {
					type: "number",
					min: NUMBER_RULES[key]?.[0],
					max: NUMBER_RULES[key]?.[1],
				});
			const checkbox = (key) =>
				CheckRow(
					key,
					`task-notifier-${key}`,
					tr(`fields.${key}`),
					draft[key],
					(value) => set(key, value),
					!writable || busy,
				);
			const select = (key, values) =>
				h(SelectControl, {
					id: `task-notifier-${key}`,
					value: draft[key],
					options: values.map((value) => ({
						id: value,
						label: tr(value === "auto" && key === "locale" ? "options.localeAuto" : `options.${value}`),
					})),
					disabled: !writable || busy,
					onChange: (next) => set(key, next),
				});

			const cards = [
				Card("master", tr, [
					CheckRow(
						"enabled",
						"task-notifier-enabled",
						tr("fields.enabled"),
						draft.enabled,
						(value) => set("enabled", value),
						!writable || busy,
					),
					CheckRow(
						"showInSettings",
						"task-notifier-showInSettings",
						tr("fields.showInSettings"),
						draft.showInSettings,
						(value) => set("showInSettings", value),
						!writable || busy,
						tr("settingsEntryHint"),
						tr("fieldHelp"),
					),
					draft.enabled ? null : h("p", { className: "ntf-note" }, tr("disabledNote")),
				]),
				Card("notifications", tr, [
					checkbox("notifyOnStart"),
					checkbox("notifyOnComplete"),
					checkbox("notifyOnError"),
					checkbox("notifyOnAbort"),
					checkbox("notifyOnStep"),
					checkbox("notifySubagents"),
					checkbox("notifyOnApproval"),
					checkbox("notifyOnQuestion"),
				]),
				Card("actions", tr, [
					Row("approvalGraceMs", tr("fields.approvalGraceMs"), number("approvalGraceMs"), {
						id: "task-notifier-approvalGraceMs",
						narrow: true,
					}),
					Row("questionGraceMs", tr("fields.questionGraceMs"), number("questionGraceMs"), {
						id: "task-notifier-questionGraceMs",
						narrow: true,
					}),
					Row("reminderMs", tr("fields.reminderMs"), number("reminderMs"), {
						id: "task-notifier-reminderMs",
						narrow: true,
					}),
					Row("reminderMax", tr("fields.reminderMax"), number("reminderMax"), {
						id: "task-notifier-reminderMax",
						narrow: true,
					}),
					checkbox("actionSound"),
				]),
				Card("presentation", tr, [
					Row("locale", tr("fields.locale"), select("locale", ["zh", "en", "auto"]), {
						id: "task-notifier-locale",
					}),
					checkbox("titleSessionLabel"),
					checkbox("privacyMode"),
					Row("titlePrefix", tr("fields.titlePrefix"), text("titlePrefix"), {
						id: "task-notifier-titlePrefix",
						maxLength: 60,
					}),
					Row("maxBodyChars", tr("fields.maxBodyChars"), number("maxBodyChars"), {
						id: "task-notifier-maxBodyChars",
						narrow: true,
					}),
					checkbox("includePreview"),
					CheckRow(
						"clickEnabled",
						"task-notifier-clickEnabled",
						tr("clickEnable"),
						draft.clickEnabled,
						(value) => set("clickEnabled", value),
						!writable || busy,
					),
					draft.clickEnabled
						? Row("clickUrl", tr("clickUrl"), text("clickUrlText"), {
								id: "task-notifier-clickUrlText",
								hint: tr("clickHint"),
								helpLabel: tr("fieldHelp"),
							})
						: null,
				].filter(Boolean)),
				Card("autoContinue", tr, [
					CheckRow(
						"autoContinue.enabled",
						"task-notifier-autoContinue-enabled",
						tr("fields.autoContinue.enabled"),
						draft.autoContinue.enabled,
						(value) => setAuto("enabled", value),
						!writable || busy,
					),
					Row(
						"autoContinue.message",
						tr("fields.autoContinue.message"),
						h("input", {
							id: "task-notifier-autoContinue-message",
							type: "text",
							className: "ntf-input",
							value: draft.autoContinue.message,
							disabled: !writable || busy,
							onChange: (event) => setAuto("message", event.target.value),
						}),
						{ id: "task-notifier-autoContinue-message" },
					),
					Row(
						"autoContinue.maxAttempts",
						tr("fields.autoContinue.maxAttempts"),
						h("input", {
							id: "task-notifier-autoContinue-maxAttempts",
							type: "number",
							min: 1,
							max: 50,
							className: "ntf-input",
							value: draft.autoContinue.maxAttempts,
							disabled: !writable || busy,
							onChange: (event) => setAuto("maxAttempts", event.target.value),
						}),
						{ id: "task-notifier-autoContinue-maxAttempts", narrow: true },
					),
					Row(
						"autoContinue.cooldownMs",
						tr("fields.autoContinue.cooldownMs"),
						h("input", {
							id: "task-notifier-autoContinue-cooldownMs",
							type: "number",
							min: 0,
							max: 600000,
							className: "ntf-input",
							value: draft.autoContinue.cooldownMs,
							disabled: !writable || busy,
							onChange: (event) => setAuto("cooldownMs", event.target.value),
						}),
						{ id: "task-notifier-autoContinue-cooldownMs", narrow: true },
					),
					CheckRow(
						"autoContinue.requireRetryExhausted",
						"task-notifier-autoContinue-requireRetryExhausted",
						tr("fields.autoContinue.requireRetryExhausted"),
						draft.autoContinue.requireRetryExhausted,
						(value) => setAuto("requireRetryExhausted", value),
						!writable || busy,
					),
					CheckRow(
						"autoContinue.respectProviderRetryAfter",
						"task-notifier-autoContinue-respectProviderRetryAfter",
						tr("fields.autoContinue.respectProviderRetryAfter"),
						draft.autoContinue.respectProviderRetryAfter,
						(value) => setAuto("respectProviderRetryAfter", value),
						!writable || busy,
					),
					Row(
						"autoContinue.retryableCodes",
						tr("fields.autoContinue.retryableCodes"),
						h("textarea", {
							id: "task-notifier-autoContinue-retryableCodes",
							className: "ntf-input ntf-textarea",
							value: draft.autoContinue.retryableCodes,
							disabled: !writable || busy,
							"aria-describedby": "task-notifier-autoContinue-retryableCodes-hint",
							onChange: (event) => setAuto("retryableCodes", event.target.value),
						}),
						{
							id: "task-notifier-autoContinue-retryableCodes",
							wide: true,
							hint: tr("retryHint"),
							helpLabel: tr("fieldHelp"),
						},
					),
				]),
			];

			const footer = h(
				"section",
				{ key: "footer", className: "ntf-card ntf-card--wide ntf-footer-card" },
				h(
					"div",
					{ className: "ntf-toolbar" },
					h(
						"button",
						{ type: "button", className: "ntf-button ntf-button--primary", disabled: busy || !writable || !dirty, onClick: onSave },
						busy ? tr("saving") : tr("save"),
					),
					h(
						"button",
						{ type: "button", className: "ntf-button", disabled: busy || !writable || !dirty, onClick: onReset },
						tr("discard"),
					),
					h(
						"button",
						{ type: "button", className: "ntf-button", disabled: busy || !writable, onClick: onResetDefaults },
						tr("resetDefaults"),
					),
					dirty ? h("span", { className: "ntf-pill" }, tr("unsaved").replace("{count}", String(countChanges(draft, pristine)))) : null,
				),
				h("p", { className: "ntf-note" }, tr("footer")),
			);

			return h(
				"div",
				{ className: "ntf-page", "aria-busy": busy ? "true" : undefined },
				STYLE,
				showHeader ? h(Header, { tr }) : null,
				writable ? null : h("p", { className: "ntf-note" }, tr("readonly")),
				h("div", { className: "ntf-grid" }, ...cards, footer),
				toast === null
					? null
					: h(
							"div",
							{
								className: `ntf-toast ntf-toast--${toast.kind}`,
								role: toast.kind === "error" ? "alert" : "status",
							},
							toast.text,
						),
			);
		}

		/**
		 * Count changed top-level settings and auto-continue keys, so the footer
		 * reports the same number the user sees as edited rows.
		 */
		function countChanges(draft, pristine) {
			let changed = 0;
			for (const key of Object.keys(draft)) {
				const left = draft[key];
				const right = pristine[key];
				if (left !== null && right !== null && typeof left === "object" && typeof right === "object") {
					for (const inner of Object.keys(left)) {
						if (!same(left[inner], right[inner])) changed += 1;
					}
				} else if (!same(left, right)) {
					changed += 1;
				}
			}
			return changed;
		}

		/** Page header shared by the Settings section. */
		function Header({ tr }) {
			return h(
				"div",
				{ className: "ntf-hero" },
				h(
					"div",
					null,
					h("h2", { className: "ntf-title" }, tr("title")),
					h("p", { className: "ntf-subtitle" }, tr("subtitle")),
				),
				h("span", { className: "ntf-badge" }, tr("badge")),
			);
		}

		/** Settings section: always reachable from the DSH Settings sidebar. */
		function SettingsSection(props) {
			return h(Page, { tr: props.tr, showHeader: true, form: props.form, reload: props.reload });
		}

		/** Plugin-manager row configuration page. */
		function RowConfigPage(props) {
			if (props.view && props.view !== "page") return null;
			return h(Page, { tr: props.tr, showHeader: false, form: props.form, reload: props.reload });
		}

		/** Required client services. */
		const inject = ["slots", "locale", "configForms"];

		/** Mount the settings surfaces. */
		function apply(ctx) {
			const t = ctx.locale.bind(NS);
			const tr = makeTranslator(t);
			// DSH's locale service keeps a flat `key -> string` map, so register
			// the flattened copy under its dotted keys; the nested dictionaries
			// stay the fallback translator's source.
			ctx.effect(
				() => ctx.locale.register(NS, { zh: flattenDictionary(zh), en: flattenDictionary(en) }),
				"task-notifier: settings locale",
			);

			const configForms = ctx.configForms;
			if (!configForms || typeof configForms.get !== "function" || typeof configForms.whileServed !== "function") {
				// Without the settings provider there is no namespace to edit and no
				// page to show; like the official pages, register nothing in this case.
				return;
			}
			/** Start a fresh describe read when the unavailable card asks to retry. */
			const reload = () => {
				try {
					const described = configForms.describe?.();
					if (described && typeof described.ensure === "function") void described.ensure();
				} catch {
					// The card keeps its retry button; the mirror refreshes on reconnect.
				}
			};
			// The page edits this plugin's own Host entry. `whileServed` keeps the
			// registrations alive only while the Host serves the namespace, so a
			// deployment that never composed the settings provider shows no page.
			ctx.effect(
				() =>
					configForms.whileServed([ROW_NAMESPACE], () => {
						const form = configForms.get(ROW_NAMESPACE);
						const offRow = ctx.slots.inject("plugins.row.config", () => ctx.slots.register({
							name: "plugins.row.config",
							key: `${PACKAGE_NAME}#${ROW_NAMESPACE}`,
							locale: NS,
						}, (props) => h(RowConfigPage, { ...props, tr, form, reload })));
						// The DSH Settings dialog entry is opt-in through `showInSettings`;
						// the Plugins page row remains the always-available entry.
						let disposeEntry = null;
						let unsubscribe = () => {};
						const registration = () => {
							const offSection = ctx.slots.inject("settings.section", () => ctx.slots.register({
								name: "settings.section",
								id: "task-notifier",
								order: 60,
								label: () => tr("nav"),
								locale: NS,
							}, (props) => h(SettingsSection, { ...props, tr, form, reload })));
							// Navigation icon: the shell owns the button and label; the id
							// must equal the section id or the default glyph stays.
							const offIcon = ctx.slots.inject("settings.section.icon", () => ctx.slots.register({
								name: "settings.section.icon",
								id: "task-notifier",
							}, ({ size = 18, active = false } = {}) => h("span", {
								"aria-hidden": "true",
								style: { display: "inline-flex", width: size, height: size },
								dangerouslySetInnerHTML: { __html: SECTION_ICON },
							})));
							return () => {
								if (typeof offSection === "function") offSection();
								if (typeof offIcon === "function") offIcon();
							};
						};
						const readVisible = () => {
							try {
								const snapshot = form.getSnapshot();
								if (snapshot?.status !== "ready" || !snapshot.value || typeof snapshot.value !== "object") {
									return false;
								}
								return snapshot.value.showInSettings === undefined
									? DEFAULT.showInSettings
									: snapshot.value.showInSettings === true;
							} catch {
								return false;
							}
						};
						const syncEntry = () => {
							const visible = readVisible();
							if (visible && disposeEntry === null) {
								disposeEntry = registration();
							} else if (!visible && disposeEntry !== null) {
								const dispose = disposeEntry;
								disposeEntry = null;
								dispose();
							}
						};
						if (typeof form.subscribe === "function") unsubscribe = form.subscribe(syncEntry);
						syncEntry();
						return () => {
							if (typeof unsubscribe === "function") unsubscribe();
							if (typeof offRow === "function") offRow();
							if (disposeEntry !== null) {
								const dispose = disposeEntry;
								disposeEntry = null;
								dispose();
							}
						};
					}),
				"task-notifier: settings surfaces",
			);
		}

		exports.inject = inject;
		exports.apply = apply;

		// Test surface: formatting and validation stay pure, so they are
		// exercised without a DOM.
		exports.__settings = {
			toDraft,
			buildConfig,
			same,
			countChanges,
			DEFAULT,
			NUMBER_RULES,
			canonicalConfig,
			diffOps,
			unsetOps,
			adoptDraft,
			saveDraft,
			resetToDefaults,
			tipPlacement,
			TIP_GAP,
			TIP_MARGIN,
			EDITABLE_PATHS,
		};
		return module.exports;
	},
});

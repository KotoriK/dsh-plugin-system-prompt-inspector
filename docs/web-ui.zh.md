# DSH 提示词检查器 Web UI 技术备案

- 日期：2026-12-04
- 上游基线：DeepSeek Harness `0.2.3-alpha.3`，`841f76d3c51966375ebed9b25512ebce4ac02079`
- 交付：原检查器与 Web 前端的完整源码补丁、供首版使用者升级的增量补丁、安装说明。补丁与文档已发布到本仓库，未部署或修改上游 DeepSeek Harness。

## 功能与操作

在普通会话标题栏的右侧工具区，点击「系统提示词检查」。面板显示当前会话的 Agent 最近一次成功组装中，最终段落的注册来源、后继修改者，以及变量名和已观察到的写入者。还没有组装记录时提示先运行一轮；面板开着时可手动刷新，不轮询，不会为了查看再运行模型。有记录才可发起导出，并须独立确认。查看内容只是组装诊断，不等同 provider 请求、已有系统消息历史或收录所有运行时上下文。

首尾追加仍通过宿主配置的 `prepend`、`append` 完成；Web UI 给出提示，但**不提供浏览器内编辑**。这两个值仍是普通字面段落，遵循已有组装、完整覆盖模式和会话历史规则。需要它作为新历史的起始提示词时，应开新会话。Web UI 未增加改写模板、写配置、改变权限或读取其他会话的入口。

## 注入位置和生命周期

| 层 | 实现 |
| --- | --- |
| 装配 | `packages/client/ui-commands/src/client/index.ts` 在既有 Web 命令插件的 Cordis 生命周期内安装面板适配器。 |
| 插槽 | `prompt-inspector-slot.ts` 用 `ctx.slots.inject` / `register` 注册 `conversation.session.header.utilities` 的单个列表项 `prompt-inspect`。没有 DOM 查询抢位、脚本注入、iframe 或 monkey-patching，不改 Shell 布局。随原 Client 模块构建，不是任意插件可调用的浏览器脚本加载接口。 |
| 视图 | `PromptInspector.tsx` 和独立 CSS Module 使用现有 DSH Button、Tooltip、Modal、主题变量及中英文文案。其他语言沿用 DSH locale 回退。摘要按纯文本渲染，不将其解释成 HTML/Markdown。 |
| 挂载条件 | 已打开的普通 Session、具备 `commands/list` 和 `commands/execute`、该 Session 的有效命令目录有本插件的命令描述。名称和描述用于识别，不是安全权限。委派子会话视图不挂载。服务端原有访问检查仍然决定结果。 |
| 变更与清理 | 按 Session ID 隔离视图状态，命令目录、Agent preset 或连接变化会关闭旧面板并重新发现。关闭或切换后丢弃迟到结果；同一面板同时只发一个操作。已经获准开始的宿主文件写入不承诺可撤销。 |
| 观测与留存 | 复用首版宿主 SystemPrompt/Cordis 组装观测。组装记录按 Session 和 Agent 实例存储，只保留最新成功记录，不引入 Web 持久缓存。LCS 对重复行不强行归因；超预算或不完整观测沿用原报告边界。 |

## 数据流与安全边界

1. 浏览器用既有、经 DSH 鉴权的 `commands/list(sessionId)` 做命令发现；没有新增路由、鉴权例外或任何动态代码执行机制。
2. 用户打开或刷新面板后，由 `commands.execute(sessionId, '/prompt-inspect', [])` 返回有限长度的元数据摘要。没有经聊天输入框发送，没有命令找不到时转发给模型的回退。
3. 用户点击导出并确认后，前端只发出常量命令 `/prompt-inspect export`。浏览器不能指定路径；宿主按既有配置将完整提示词、各 hook 的 diff 和行来源写到本地 JSON，不通过响应下载。正常确认回显只带随机文件名，不带绝对路径与正文。
4. 导出默认关闭；须预先配置可信私有绝对目录。Unix 检查目录不得对 group/other 开放，并以独占创建和 `0600` 写文件。Windows 私有性仍依赖部署者设置目录 ACL，插件不修复权限。不要将目录设在共享或自动同步位置。
5. DSH 的既有 `command/done` 事件会记录摘要、导出回执或错误，而不是把它写进模型上下文。摘要可能包含内部插件名、段落名和变量名，不应当作完全不敏感。这版捕获写入异常并返回固定错误，避免 Node 在错误消息中把绝对路径写进命令日志。DSH 原本的系统消息留存规则未变。

## 验证与发布边界

- 在精确上游源码上分别检查并应用「完整补丁」以及「原版 + 增量补丁」，比对受影响文件。
- 生成上游 RPC 类型后，`ui-commands` 的 TypeScript 项目编译、实际 tsdown 浏览器包构建通过。
- 380 项针对性 Vitest 通过，涵盖上一版宿主与命令回归、真实 Cordis SlotRegistry 挂载与卸载、Session 命令绑定、错误映射、私有导出和失败路径不泄露。
- Chromium 143 使用实际面板、弹窗、按钮、样式，分别在 390px 和 1440px 验证。覆盖入口发现、无记录、刷新、导出确认与取消、Escape 焦点回归、长摘要折行、将 HTML 当文本显示，以及切换会话时不显示旧结果。此用例使用模拟宿主接口；宿主、SlotRegistry 分开验证。没有把组件级测试当作真机或生产 profile 验收。
- 追加本地验收（2026-12-04）：对发布提交 `5936747` 的完整补丁，逐阶段串行构建 Host、Desktop bundle、Client 与 Web 产物，限制 Rolldown 的 Rayon 线程数为 2；没有修改补丁。环境缺 Node 开发头文件，原生 flock addon 用已安装的 Node-API 头文件按上游编译参数单独构建。常规开发环境可从上游的 `pnpm run build:artifacts --serial` 开始；本次通过的是逐阶段构建，并非原样执行该命令。
- 启动真实 `dsh web --patch <overlay> --no-open --port 0`，使用临时 DSH home、临时工作区和本地模拟 SSE provider。Chromium 143 完成实际 token 登录；创建会话并运行一轮，模拟 provider 收到测试用首段。打开会话标题栏的检查器，确认摘要显示段落归因而不显示测试用提示词正文；取消导出不产生文件，确认后仅宿主写入一份 Unix `0600` JSON，浏览器不下载也不显示宿主目录。
- 上游在空白会话隐藏标题栏工具区，因此新会话的空状态仍以组件用例验证。没有使用真实模型服务、运行打包后的桌面版、验证 Safari 或对接 Persona Agent。

复验命令（在 DSH 源码根目录）：

```sh
node --import tsx scripts/compile-referenced-projects.ts host-contracts
pnpm exec tsc -b packages/client/ui-commands/tsconfig.json
pnpm --filter @deepseek-ai/dsh-client-ui-commands exec tsdown --config-loader native
pnpm exec vitest run -c vitest.prompt-inspector.local.ts packages/core/system-prompt/tests packages/interaction/commands/tests/commands.spec.ts packages/client/ui-commands/tests
pnpm exec vitest run -c vitest.web.config.ts apps/web/tests/prompt-inspector.e2e.ts
```

浏览器用例需要 Playwright Chromium；可用 `DSH_TEST_CHROMIUM` 指定已有 Chromium 可执行文件。

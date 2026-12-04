# WebUI 提示词正文阅读器

基线仍为 DeepSeek Harness `0.2.3-alpha.3` / `841f76d3c51966375ebed9b25512ebce4ac02079`。

## 安装

- 干净的上游 checkout：应用 [完整补丁](../patches/dsh-prompt-inspector-reader.patch)。
- 已应用仓库之前的完整 Web 补丁：仅应用 [阅读器增量补丁](../patches/dsh-prompt-inspector-reader-upgrade.patch)。如果只装了最早的命令版，先应用旧版 Web 升级补丁，再应用阅读器增量补丁。
- 已安装 `08fe145` 的首个正文阅读器：只应用[导出和导航修补](../patches/dsh-prompt-inspector-reader-followup.patch)。
- 应用前执行 `git apply --check <patch>`，随后 `git apply <patch>`。[SHA-256 校验](../patches/SHA256SUMS-reader.txt)。
- 按 [原版安装说明](install.zh.md) 保留或配置宿主 overlay，重建 Web 资产并重启 `dsh web`；有 Node 开发环境时可先用上游的 `pnpm run build:artifacts --serial`。运行一轮后，在普通会话标题栏打开「系统提示词检查」。

## 交互与来源

- 面板直接显示最近一次组装的只读正文。保留段落顺序、行号和原始文本换行。每个连续来源块有颜色和插件名，重复来源在同一视图用同色；不能可靠归因的内容显示为点线边框和「来源未确定或混合」。
- 参考 [Monaco 的区间装饰、overview ruler 与 minimap](https://microsoft.github.io/monaco-editor/typedoc/interfaces/editor_editor_api.editor.IModelDecorationOptions.html)，这版用现有 React 界面及 CSS 实现。右侧色块可直接跳到对应段落，正文滚动时更新当前段落；长文档的导航条可以独立滚动，并自动把当前标记带回可见区域。另有可键盘操作的段落选择器，触屏优先使用选择器。不加载 Monaco、编辑器 worker 或 CDN 资源。
- 行来源沿用原有模板 diff。插值后只继承可可靠匹配的原始行；变量展开或无法区分的内容不归给某个插件。退役通知和空段落不算组装正文。浏览器展示有 256K 字符、8192 行和 256 段的上限，超限或捕获中断时提示不完整。这里不是最终模型请求，也不回放模型。
- `/prompt-inspect` 仍给元数据摘要，逐 hook 的前后差异仍通过明确确认后的宿主 JSON 导出。此面板不编辑提示词。

## 数据边界

点击打开或刷新时，一次性读取同一份组装快照的正文与归因，不拼接不同轮次的结果。Web 确认导出时用短期捕获 ID 核对当前仍是同一次组装。若已出现新组装，拒绝写文件，刷新正文后可重新确认。命令行 `/prompt-inspect export` 继续导出当前最新捕获。内部精确只读路由 `GET /api/prompt-inspector.document` 复用当前上游 Connection 鉴权，非所有者在进入处理器前即被拒绝。宿主只查找该 ID 当前存活的普通 Session / Agent，不加载旧会话；既不触发模型，也不通过 slash command 返回正文，因此不会新增含正文的 `command/done`。路由响应设置 `Cache-Control: no-store`，浏览器切换 Session、断开或关闭面板时丢弃旧数据并中止读取。DSH 既有系统消息、会话日志和模型请求路径不受影响。正文按纯文本渲染，无 Markdown/HTML 执行。

## 验证

- 三种安装路径均通过 `git apply --check` 并逐文件比对相同。
- UI 类型检查和 Client bundle 通过。386 项针对性 Vitest 通过，包括模板到正文的归因、捕获不完整、私有导出、Connection 的非所有者拒绝及读正文不经命令。Chromium 390 / 1440px 通过高亮、两种跳转、文本转义和切换隔离。
- 真实本地 `dsh web` 使用临时工作区和模拟 SSE 模型：Chromium 登录、显示有来源的首尾正文并跳转；未登录请求无正文、不存在的会话返回 404、另一个未捕获会话返回 204；刷新不跑模型，取消导出无文件，确认后 JSON 只在宿主。未验证 Safari、打包后桌面版或生产模型。

补充回归：40 段正文混合 200 行长段落与无空格 CJK 长行，Chromium 桌面测试向末尾滚动时当前标记仍可见，并能从下拉跳回开头。真实本地双回合验收：面板显示快照 A 后，会话产生 B；旧面板导出被拒且无文件，刷新后生成的宿主 JSON 序号与 B 一致。

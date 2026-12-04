# DSH System Prompt Inspector

DeepSeek Harness 的系统提示词组装检查器。可定位段落由哪个插件注册、由哪些 hook 修改，支持在提示词首尾补充文字，并提供本地 Web 检查面板。此分支增加只读正文、来源高亮与段落导航。

当前以源码补丁交付，基于 DeepSeek Harness `0.2.3-alpha.3`（`841f76d3c51966375ebed9b25512ebce4ac02079`），不是可以直接安装的 npm 插件。

- [正文阅读器：安装与技术备案](docs/web-prompt-reader.zh.md)
- [已安装首个正文阅读器：导出与导航修补](patches/dsh-prompt-inspector-reader-followup.patch)
- [原版安装说明](docs/install.zh.md)
- [Web UI 技术备案](docs/web-ui.zh.md)
- [正文阅读器完整源码补丁](patches/dsh-prompt-inspector-reader.patch)
- [已安装原 Web 版：阅读器增量补丁](patches/dsh-prompt-inspector-reader-upgrade.patch)
- [从首版升级的补丁](patches/dsh-prompt-inspector-web-upgrade.patch)

Web 面板可读最近一次捕获的组装正文；`/prompt-inspect` 仍返回摘要。逐 hook 差异仍经明确导出写入 DSH 主机配置的私有目录。首尾追加由宿主配置管理，面板不修改既有会话历史。

本地真实 DSH Web 已通过 Chromium 和模拟模型服务联调；未使用生产模型服务或部署。

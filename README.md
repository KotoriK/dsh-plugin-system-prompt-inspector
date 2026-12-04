# DSH System Prompt Inspector

DeepSeek Harness 的系统提示词组装检查器。可定位段落由哪个插件注册、由哪些 hook 修改，支持在提示词首尾补充文字，并提供本地 Web 检查面板。

当前以源码补丁交付，基于 DeepSeek Harness `0.2.3-alpha.3`（`841f76d3c51966375ebed9b25512ebce4ac02079`），不是可以直接安装的 npm 插件。

- [安装](docs/install.zh.md)
- [Web UI 技术备案](docs/web-ui.zh.md)
- [完整源码补丁](patches/dsh-prompt-inspector-web.patch)
- [从首版升级的补丁](patches/dsh-prompt-inspector-web-upgrade.patch)

摘要可在 Web 面板或通过 `/prompt-inspect` 查看；完整提示词和差异只在明确导出时写入 DSH 主机配置的私有目录。首尾追加由宿主配置管理，面板不修改既有会话历史。

宿主与前端针对性测试通过；完整 DSH Web profile 启动尚未验证。

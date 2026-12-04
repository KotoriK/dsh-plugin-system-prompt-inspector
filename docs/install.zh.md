# DeepSeek Harness 提示词检查器 · Web UI 扩展

目标：DeepSeek Harness `0.2.3-alpha.3`，上游提交 `841f76d3c51966375ebed9b25512ebce4ac02079`。这是源码补丁，不是原版发行包可直接安装的 npm 插件，也不适用于 Persona Agent 的旧 DSH pin。

## 安装

- 干净的目标版本 checkout：使用 `dsh-prompt-inspector-web.patch`，它已经含首版检查器。
- 已应用首版补丁：使用 `dsh-prompt-inspector-web-upgrade.patch`；不要重复应用完整补丁。
- 在 DSH checkout 根目录先运行 `git apply --check /绝对路径/对应补丁.patch`，检查通过后再 `git apply /绝对路径/对应补丁.patch`。在独立分支操作，保留现有配置和改动。
- 按 DSH 的开发说明安装依赖、重建本地 DSH 和 Web 客户端。旧版已经构建的 Web 资产不会凭 YAML 多出面板。
- 复制补丁生成的 `scratch-plugin/prompt-inspector/cordis.example.yml` 到自己的本地 overlay，填写插件入口的绝对路径。之前已经挂载检查器的 overlay 可以继续用，不需再注册一次。首尾文字建议先留空，直到你确定要修改提示词。
- 以本地 Web profile 启动，例如 `pnpm dsh web --patch ./scratch-plugin/prompt-inspector/cordis.local.yml`。登录后打开普通会话，在标题栏右侧找「系统提示词检查」。先运行一个回合，再点「刷新摘要」。导出须在宿主配置私有 `exportDirectory` 后使用，默认关闭。

斜杠命令仍可使用：`/prompt-inspect` 和 `/prompt-inspect export`。更多实现、权限边界和验证记录见《DSH 提示词检查器 Web UI 技术备案》。

# DSH 原生提示词检查插件

适用：DeepSeek Harness `0.2.3-alpha.3`，在官方源码 `841f76d3c51966375ebed9b25512ebce4ac02079` 的真实 Web profile 验证。未发布到 npm 或插件市场。

## 安装和卸载

1. 下载 [预编译插件包](../artifacts/kotorik-dsh-plugin-system-prompt-inspector-0.1.0.tgz)，可核对 [SHA-256](../artifacts/SHA256SUMS.txt)。
2. 安装到 Web profile：

   ```sh
   dsh plugin --profile web add /绝对路径/kotorik-dsh-plugin-system-prompt-inspector-0.1.0.tgz
   ```

3. 把 [示例](../plugin/cordis.example.yml) 保存到 Web profile 的目录（默认 `~/.dsh/profiles/web/`），再加载：

   ```sh
   dsh web --patch ~/.dsh/profiles/web/prompt-inspector.yml
   ```

   保留原有配置和启动参数。如果以前加载过源码补丁版的 overlay，不要同时挂载两个检查器。普通会话至少运行一轮后，点标题栏的「系统提示词检查」。首尾追加仍由宿主配置。导出默认关闭，只能写到宿主预先配置的私有目录。
4. 停用时去掉这份 overlay；完全卸载再运行 `dsh plugin --profile web remove @kotorik/dsh-plugin-system-prompt-inspector`，然后重启 Web。

## 两档能力

| 环境 | 正文 | 归因 |
|---|---|---|
| 原版 DSH | 最近一次已提交的系统提示词，支持段落跳转、首尾配置、私有导出 | 只显示原生日志里的段落名；没有插件或 hook 证据时明确显示未知 |
| 增加宿主观察接口 | 最近一次实际组装的捕获 | 恢复逐插件来源颜色、按行归因、可导出 hook diff |

任选增强模式时只应用 [Host 观察接口补丁](../artifacts/dsh-prompt-inspector-host-observer.patch)，再按上游流程重建宿主。不要应用旧的前端源码补丁。普通安装不修改 DSH 源码、不需要重建宿主或 Web，也不需要运行 postinstall。原版 DSH 的公开组装钩子没有可靠的逐监听者来源观测；插件不通过遍历内部监听器或重复运行来猜测。

## 结构、构建与验证

宿主入口和独立浏览器包通过 `package.json` 的主入口、`dsh.client` 和 `exports["./client"]` 被原生加载器发现。浏览器包只在现有标题栏插槽注册控件，通过宿主专属的只读鉴权路由取数据。读操作不进入命令日志；导出确认核对当前捕获 ID。

源码在 [plugin](../plugin)。复建使用上述精确版本的 DSH 开发工作区作为构建工具：将 `plugin/` 复制到其 `packages/client/prompt-inspector-standalone/`，在此目录执行 `../../../node_modules/.bin/tsdown --config-loader native` 再 `npm pack`。这是**发布者**的构建步骤，不是安装插件的前置条件。

已用两个本地真实 Web profile 验证。原版宿主和原版内置 Web 命令组件下，CLI 本地包安装、登录、正文、追加、跳转、仅宿主导出、卸载后重新启动均通过。保留原版 Web 组件、只启用宿主观察接口时，同一插件包也能显示组装归因，并拒绝导出过期捕获。两条链路均用模拟模型服务和临时会话；未验证 Safari、打包桌面版或其它 DSH 版本。

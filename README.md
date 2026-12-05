# DSH System Prompt Inspector

DeepSeek Harness 的系统提示词检查器。通过 **DSH 原生插件系统**安装，不用修改或重建 Web。

- [下载预编译插件](artifacts/kotorik-dsh-plugin-system-prompt-inspector-0.2.0.tgz)
- [安装、卸载与技术说明](docs/native-plugin.zh.md)
- [插件源码](plugin/) · [可选的宿主观察补丁](artifacts/dsh-prompt-inspector-host-observer.patch)

已在 DSH `0.2.3-alpha.3` 的实际 Web profile 验证。原版 DSH 可查看已提交的提示词、跳到段落、配置首尾追加和私有导出；可选的宿主观察补丁提供逐插件、逐 hook 的归因。两档使用同一个插件包。

## 界面截图

单版阅读和版本对比均使用只读 Monaco。提示词数据仍只从当前 DSH 宿主读取，不使用 CDN。下图来自安装插件后的 DSH Web 模拟会话。

### 比较两个提示词版本

宽屏并排，窄屏自动改为单列。默认折叠未改的上下文，缩进变动同样会显示。

![Monaco 并排对比缩进变动](docs/screenshots/native-monaco-diff.png)

### 0.1.1 界面存档

#### 原版 DSH · 查看已提交的提示词

没有归因证据的文字会显示为未知来源。

![原版 DSH：已提交提示词和段落导航](docs/screenshots/native-stock.webp)

### 启用宿主观察接口 · 来源高亮

正文和右侧导览共用一个区域，每个色块标题先显示插件来源、再显示段落名。宽屏直接点击右侧颜色跳转；顶部只保留提示词版本选择，打开面板后按需自动更新。

![启用宿主观察接口后，三段正文按贡献插件着色](docs/screenshots/native-attribution.webp)

### 窄屏 · 用下拉菜单跳转段落

<img src="docs/screenshots/native-mobile.webp" width="342" alt="启用宿主观察接口后的窄屏阅读器，通过下拉菜单跳转到目标段落">

[旧版源码补丁与阅读器备案](docs/web-prompt-reader.zh.md)

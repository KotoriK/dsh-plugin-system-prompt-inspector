# DSH System Prompt Inspector

DeepSeek Harness 的系统提示词检查器。这个分支提供**原生安装的 Web 插件包**，不需要修改 DSH 的 Web 源码。

- [安装、卸载与技术说明](docs/native-plugin.zh.md)
- [预编译插件包](artifacts/kotorik-dsh-plugin-system-prompt-inspector-0.1.0.tgz)
- [插件源码](plugin/)
- [可选 Host 观察接口补丁](artifacts/dsh-prompt-inspector-host-observer.patch)
- [旧版源码补丁与阅读器备案](docs/web-prompt-reader.zh.md)

原版 DSH 可看已提交系统提示词；需要逐插件与 hook 的归因时，单独加入宿主观察接口。两档使用同一个插件包。当前验证基线是 DeepSeek Harness 0.2.3-alpha.3。

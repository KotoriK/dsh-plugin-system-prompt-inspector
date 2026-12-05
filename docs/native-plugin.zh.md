# DSH 原生提示词检查插件

适用：DeepSeek Harness `0.2.3-alpha.3`，在官方源码 `841f76d3c51966375ebed9b25512ebce4ac02079` 的真实 Web profile 验证。未发布到 npm 或插件市场。

## 安装和卸载

1. 下载 [预编译插件包](../artifacts/kotorik-dsh-plugin-system-prompt-inspector-0.2.0.tgz)，可核对 [SHA-256](../artifacts/SHA256SUMS.txt)。
2. 安装到 Web profile：

   ```sh
   dsh plugin --profile web add /绝对路径/kotorik-dsh-plugin-system-prompt-inspector-0.2.0.tgz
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

## 阅读区与版本

- 正文和右侧导览放进同一个阅读区，保留来源高亮。同一行先显示来源、再显示较小的段落名，段落起始行号保留。宽屏在右侧导览里选段落，也可用方向键、Home / End；窄屏或触屏用段落下拉。取消常驻颜色图例。
- 面板打开才读取；当前会话的相关系统消息或步骤、回合结束后触发更新。没有定时轮询，也不因读取调用模型。使用「提示词版本」查看已保留的旧版；选中旧版时，最新版本抵达不会替换当前正文。
- 检查器只在当前存活的会话 Agent 内存里保留最多六个相邻去重的版本，并设总量限制。原版 DSH 下只收集检查器已读到的已提交版本，不从历史倒推此前版本；增强模式使用真实组装捕获。DSH 原生会话日志行为不变，插件不另外写历史文件。导出可另存当前选中的保留版本；若已淘汰则拒绝写入。
- 单版正文由只读 Monaco 渲染，原有来源标注和段落导航保留。有两版以上时可打开「对比版本」；左右可选，默认为相邻版本。宽屏并排、窄屏单列，折叠未变区域，比较时不会忽略空白。来源用边栏色线区分，不占用正文。若正文相同但记录的来源不同，或有一版捕获不完整，会单独提示。已经载入的对比不会被新捕获替换。

## 结构、构建与验证

宿主入口和独立浏览器包通过 `package.json` 的主入口、`dsh.client` 和 `exports["./client"]` 被原生加载器发现。浏览器包只在现有标题栏插槽注册控件，通过宿主专属的只读鉴权路由取数据。读操作不进入命令日志；导出确认锁定所选捕获 ID。

源码在 [plugin](../plugin)。复建使用上述精确版本的 DSH 开发工作区作为构建工具：将 `plugin/` 复制到其 `packages/client/prompt-inspector-standalone/`，先在此目录安装 `package.json` 钉住的开发依赖，再按 `npm run build:monaco`、`../../../node_modules/.bin/tsdown --config-loader native`、`npm pack` 的顺序构建。Monaco 的 ESM、CSS、图标字体和 worker 从插件自己的同源鉴权路由提供；打开面板才加载编辑器，不需要 CDN。这是**发布者**的构建步骤，不是安装插件的前置条件。

已用两个本地真实 Web profile 验证。原版宿主和原版内置 Web 命令组件下，CLI 本地包安装、登录、正文、追加、跳转、仅宿主导出、卸载后重新启动均通过。保留原版 Web 组件、只启用宿主观察接口时，同一插件包也能显示组装归因，并拒绝导出不再保留的捕获。两条链路均用模拟模型服务和临时会话；未验证 Safari、打包桌面版或其它 DSH 版本。

0.1.1 的双模式 Chromium 验证覆盖连续三轮、自动更新、旧版停留、切回最新、导出正确的旧版。增强模式补验同一行的来源/段落层级、右侧键盘跳转和 390px 触屏下拉。

0.2.0 的 Chromium 测试使用本地模拟服务，覆盖单版阅读与来源标记、真实 worker 和图标资源、仅缩进变化、折叠未改上下文、窄屏布局，以及新捕获抵达时维持当前对比。
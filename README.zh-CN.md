# Workspace Extensions（DeepSeek Harness 工作区扩展）

[English](./README.md) · **简体中文**

一个 DeepSeek Harness（DSH）Web UI 插件，为侧栏工作区列表提供可配置的扩展。当前只有一个功能——**「最近更新」模式下工作区分组按最新会话时间排序**——但结构按「以后继续加功能」搭好：新功能 = 新的配置字段 + 设置页开关 + 客户端 bundle 扩展。

它是内置 `@deepseek-ai/dsh-client-ui-workspace` 客户端插件（`0.3.0-rc.4`）的 fork，以 profile bundle 形式发布，替换内置的 `ui-workspace` 行。Host 半边只提供同步的 `Config` schema；Client 半边是完整的工作区浏览器加扩展。

## 解决什么问题

内置插件里，**最近更新**只对每个工作区内部的**会话行**排序，工作区分组本身始终按 Host 注册表顺序渲染（手动拖拽保存的顺序）。因此在一个工作区里对话后，该工作区不会自动排到第一位。

启用本插件后，当侧栏排序为 **最近更新** 时：

- 每个工作区按它**可见的顶层非空白会话**中最新的 `updatedAt`（最近一次用户提示词或 steer 的时间）排名。
- 空白占位会话、`subagent` / `side` 会话、被当前归档筛选隐藏的会话不计入；「显示已归档」「仅显示已归档」下实际可见的归档行才计入。
- 分组按时间降序排列；时间相同（包括没有可见会话的工作区）保持 Host 顺序，没有可见会话的工作区排在后面。
- **按工作区树** 模式下，一个工作区取它注册子树内的最新时间，活跃的子工作区会把祖先一起带到前面；同级按子树时间排。
- **手动排序** 不变；在最近更新模式下拖拽工作区会先切到手动排序，再持久化拖放结果。
- 会话更新、归档筛选变化、分组方式变化都会立即重算。

## 设置页

打开 **DSH 设置**，左侧导航点 **工作区扩展**。页面上有两个开关：

| 开关 | 配置字段 | 类型 | 默认 | 作用 |
|---|---|---|---|---|
| 「最近更新」时按会话时间排序工作区 | `workspaceRecencySort` | boolean | `true` | 关闭即恢复内置行为：分组按 Host 顺序，只有组内会话按最近更新排序。 |
| 工作区树中由活跃子工作区带动祖先上移 | `treeLiftAncestors` | boolean | `true` | 关闭后每个工作区只按自己的会话排名。 |
| 放大缩小控制整个界面 | `wholeAppZoom` | boolean | `true` | 开启后，主修饰键 + 加减号缩放整个 DSH 界面，不再只调整字号；关闭恢复内置字号快捷键。 |
| 界面缩放级别 | `appZoomPercent` | natural 50–200 | `100` | 当前整页缩放百分比；每次按快捷键或点设置页按钮调整 10。 |

设置页还会显示当前缩放百分比，并提供 − / + 与重置为 100% 按钮。

### 整页缩放（放大缩小控制整体）

内置 `ui-theme` 把主修饰键 + 加减号绑定为字号调整，实际观感上只放大了对话文字。开启 **放大缩小控制整个界面**（默认开启）后，本插件在 window 的捕获阶段、早于内置冒泡阶段的快捷键分发器拦截同一组按键，用 `document.documentElement` 上的 CSS `zoom` 缩放整个文档：

- 主修饰键 + `=` / `+`（Shift+Equal）或小键盘加号：放大 10%。
- 主修饰键 + `-` 或小键盘减号：缩小 10%。
- 主修饰键 + `0`：重置为 100%。
- 范围 50%–200%；侧栏、对话区、面板和页面内弹窗一起缩放。
- 终端区域保留自己的按键；Alt/AltGr 组合、输入法组合正常透传，按键重复只消费不连续步进。
- 主修饰键在 macOS 上是 Meta（同时兼容 Control），其它平台是 Control，与内置快捷键一致。
- 缩放百分比通过共享 settings 表单写入 `appZoomPercent`，持久化到 profile 并跟随实时配置变化；Host 拒绝写入时回滚到 Host 当前值。
- 关闭开关会清除已应用的缩放并让内置字号快捷键恢复工作；重新打开会恢复已保存的百分比。

沿用内置的 `recentViewLimit` 字段（natural，默认 `10`）保留在 schema 里以保持与内置插件一致，设置页不显示。

所有字段都是 `.volatile()`：Host 把变化推给浏览器，侧栏就地重算，同时写入当前 profile（或被更高优先级 home patch 覆盖）。无需重启。设置页通过 DSH 自己的 `configForms` / `settings.mutate` 通道写入；写入被拒绝时会回读 Host 当前值并显示「保存失败」。

也可以在 profile 的 `cordis.patch.yml` 里按行 id 覆盖（`config` 整体替换，只写要改的字段即可）：

```yaml
- id: workspace-extensions
  config:
    workspaceRecencySort: false
    treeLiftAncestors: true
```

## 安装

插件通过 bundle 补丁替换内置 `ui-workspace` 行，请不要再同时启用另一份工作区浏览器 fork。

> **重要：启用、停用或更新本插件后，请完全退出并重新打开 DeepSeek Harness。** 它是内置 `ui-workspace` 插件的 fork，替换了 `ui-conversation` 依赖的 `uiWorkspace` 服务。DSH 0.3.0-rc.4 的热重载在运行时替换这个服务时可能让 `ui-conversation` 重启不完整（`conversation` 服务缺失，消息输入框消失）。全新启动会按正确顺序加载所有插件。如果安装、更新或切换后输入框消失，请完全退出 DeepSeek Harness 再打开。

- **桌面版**：Plugins → Add plugin → 选择包目录；或用 `plugin_manager install_bundle`，target 传目录。本地 checkout：

  ```sh
  dsh plugin --profile desktop add /absolute/path/to/dsh-advanced-provider-settings
  ```

- **从 GitHub 安装**（包名是 `dsh-workspace-extensions`，仓库沿用历史 URL）：

  ```sh
  dsh plugin --profile desktop add github:misswell/dsh-advanced-provider-settings
  ```

- 拉取新版本后先 `npm run build` 让 `lib/` 与源码一致。`lib/` 已提交，直接从 Git 安装即可用。

停用或移除：在 Plugins 里关闭或移除 **工作区扩展 / Workspace extensions** bundle，补丁层随之移除，内置 `ui-workspace` 行自动恢复。

## 兼容性

- 基于 DeepSeek Harness **0.3.0-rc.4**（桌面版内置运行时）构建并验证。
- 浏览器半边是内置 `ui-workspace` bundle 的 fork。DSH 升级若改了该 bundle 的代码或客户端 API，需要重新 vendor（见下）。在此之前可以在 Plugins 里停用本 bundle 回到内置侧栏。

## 仓库结构

```
cordis.patch.yml          禁用 ui-workspace，插入 workspace-extensions 行
src/host/index.js         Host 半边：schemastery Config schema（所有字段 volatile）
src/client/settings-section.js
                          设置页组件与注册代码，构建时注入 bundle
src/client/whole-app-zoom.js
                          整页缩放控制器（按键拦截、CSS zoom、持久化），构建时注入 bundle
scripts/build.mjs         构建：vendor bundle + 精确单次替换 -> lib/client.js；
                          src/host/index.js -> lib/index.js
vendor/dsh-client-ui-workspace-0.3.0-rc.4/
                          原始内置客户端 bundle、清单与许可证（MIT）
lib/                      构建产物（已提交）
tests/recency-sort.test.mjs
                          从构建产物抽取排序函数做断言
tests/config-gating.test.mjs
                          Config schema 默认值/校验、开关管道、门控、设置页注册
tests/whole-app-zoom.test.mjs
                          用假的 window/document 运行构建产物中的缩放控制器：按键、CSS zoom、开关/配置同步、持久化回退
locale/                   插件管理器元数据（en、zh）
icon.svg                  插件图标
```

### 扩展是怎么接上的

- `apply(ctx, config)` 收到 Host 同步下来的配置引用（`config.<field>.getSnapshot()` / `.subscribe()`）。
- 一个 `createSnapshotStore` 快照 store `extensionOptions` 保存映射后的布尔值；`syncExtensionOptions()` 刷新它，配置订阅回调调用它。它通过 `browserInjected.hooks.extensionOptions` 暴露，渲染器绑定为 `useExtensionOptions` 选择器 hook。
- `orderedWorkspaces` 读取 `extensionOptions.workspaceRecencySort` / `treeLiftAncestors`，并把 `extensionOptions` 放进 `useMemo` 依赖，所以切换开关立即重排。
- 设置页通过可选的 `ctx.inject(['configForms'], …)` 子级注册到 `settings.section`（`id: workspace-extensions`，`order: 60`）。它读 `configForms.get('workspace-extensions')`（Host settings 命名空间等于行 id），用 `form.set(field, value)` 写入。
- `workspace-extensions-marker` 是一个无渲染的槽位条目，用于在线检查确认侧栏由哪个插件接管。

### 增加下一个功能

1. 在 `src/host/index.js` 的 `Config` 里加字段（`z.boolean().default(...).volatile().description(...)` 或其它类型）。
2. 在 `scripts/build.mjs` 里映射它：`extensionOptions` 初始值、`syncExtensionOptions()`、以及字典注册后面那个 `ctx.effect` 的订阅数组。
3. 在客户端 bundle 里读 `extensionOptions.<字段>`；需要 UI 时改 `src/client/settings-section.js`。
4. 要加设置开关：在 `extLocale` 加文案，并在 `WorkspaceExtensionsSettings` 里加一行 `row('<字段>', t('…Title'), t('…Desc'))`。
5. `npm run build && npm test`。`lib/client.js` 变化由 DSH 客户端 HMR 热重载；Host 半边变化在 Plugins 里重新启用本行（或重启应用）后生效。

### 跟随新版 DSH 重新 vendor

1. 把新版本 `@deepseek-ai/dsh-client-ui-workspace` 的客户端 bundle 和清单复制到 `vendor/dsh-client-ui-workspace-<version>/`，更新 `scripts/build.mjs` 里的路径。
2. 运行 `npm run build`。不再匹配的锚点会明确报 `anchor not found` / `anchor not unique`，按新 bundle 文本更新 `scripts/build.mjs` 里对应的替换。
3. `npm test`。

## 开发

```sh
npm install          # 安装 @deepseek-ai/schemastery（Host Config）及其两个小依赖
npm run build        # 生成 lib/index.js 与 lib/client.js
npm test             # recency-sort + config-gating 两组断言
```

需要 Node.js 20+。

## 仓库历史

本仓库此前是 **dsh-advanced-provider-settings**（`v0.4.8`）。旧项目保留在 Git 历史中：标签 `v0.4.8`（提交 `a081aac`）和分支 `backup/provider-settings-v0.4.8`。当前 `main` 已替换为 workspace-extensions 插件。

## 许可证

MIT。vendored 的 `@deepseek-ai/dsh-client-ui-workspace` bundle 由 DeepSeek 以 MIT 许可发布，许可证保留在 `vendor/` 中。

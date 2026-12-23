# Workspace Extensions（DeepSeek Harness 工作区扩展）

[English](./README.md) · **简体中文**

这个 DeepSeek Harness 插件提供工作区最近更新排序和整体缩放。两项功能都能在「设置 → 工作区扩展」中调整。

插件保留内置工作区和对话服务，只调整侧栏显示顺序，保留原来的手动排序。

## 解决什么问题

内置插件里，**最近更新**只对每个工作区内部的**会话行**排序，工作区分组本身始终按 Host 注册表顺序渲染（手动拖拽保存的顺序）。因此在一个工作区里对话后，该工作区不会自动排到第一位。

启用本插件后，当侧栏排序为 **最近更新** 时：

- 每个工作区按它**可见的顶层非空白会话**中最新的 `updatedAt`（最近一次用户提示词或 steer 的时间）排名。
- 空白占位会话、`subagent` / `side` 会话、被当前归档筛选隐藏的会话不计入；「显示已归档」「仅显示已归档」下实际可见的归档行才计入。
- 分组按时间降序排列；时间相同（包括没有可见会话的工作区）保持 Host 顺序，没有可见会话的工作区排在后面。
- **按工作区树** 模式下，一个工作区取它注册子树内的最新时间，活跃的子工作区会把祖先一起带到前面；同级按子树时间排。
- 要保存自定义顺序，请先选择**手动排序**，再拖拽工作区。
- 会话更新、归档筛选变化、分组方式变化都会立即重算。

## 设置页

打开 **DSH 设置**，左侧导航点 **工作区扩展**。页面上有两个开关：

| 开关 | 配置字段 | 类型 | 默认 | 作用 |
|---|---|---|---|---|
| 「最近更新」时按会话时间排序工作区 | `workspaceRecencySort` | boolean | `true` | 关闭即恢复内置行为：分组按 Host 顺序，只有组内会话按最近更新排序。 |
| 工作区树中由活跃子工作区带动祖先上移 | `treeLiftAncestors` | boolean | `true` | 关闭后每个工作区只按自己的会话排名。 |
| 对话区全宽显示 | `fullWidthConversation` | boolean | `true` | 消息和输入框随主对话区宽度调整，关闭后恢复内置宽度。 |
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

请保持内置 ui-workspace 插件启用。

从曾停用内置工作区的版本升级时，请完整退出并重新打开 DeepSeek Harness 一次。

- **桌面版**：Plugins → Add plugin → 选择包目录；或用 `plugin_manager install_bundle`，target 传目录。本地 checkout：

  ```sh
  dsh plugin --profile desktop add /absolute/path/to/dsh-advanced-provider-settings
  ```

- **从 GitHub 安装**（包名是 `dsh-workspace-extensions`，仓库沿用历史 URL）：

  ```sh
  dsh plugin --profile desktop add github:misswell/dsh-advanced-provider-settings
  ```

- 拉取新版本后先 `npm run build` 让 `lib/` 与源码一致。`lib/` 已提交，直接从 Git 安装即可用。

在插件列表中停用「工作区扩展」即可恢复默认行为。

## 兼容性

- 基于 DeepSeek Harness **0.3.0-rc.4**（桌面版内置运行时）构建并验证。
- 排序依赖 DSH 0.3.0-rc.4 侧栏组件接口。升级 DSH 后需重新验证该接口。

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

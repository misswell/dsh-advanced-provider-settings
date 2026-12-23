# Workspace Extensions for DeepSeek Harness

**English** · [简体中文](./README.zh-CN.md)

This DeepSeek Harness plugin adds workspace recency sorting and whole-interface zoom. Both can be configured in Settings → Workspace extensions.

The plugin keeps the bundled workspace and conversation services active. It adapts the sidebar list without writing the sorted order to disk.

## The problem it fixes

In the bundled plugin, **Last updated** sorts only the *session rows inside each group*. Workspace groups themselves always render in the Host registry order (the order saved by dragging). Starting a conversation in a workspace therefore did not move that workspace to the top.

With this plugin enabled, when the sidebar order is **Last updated**:

- Each workspace is ranked by the newest `updatedAt` (latest user prompt or steer) among its **visible top-level, non-blank sessions**.
- Blank placeholders, `subagent` / `side` sessions, and sessions hidden by the current archived filter do not count. Under “show archived” or “archived only”, the archived rows that are actually visible count.
- Groups are sorted newest first. Equal ranks — including workspaces with no visible session — keep the Host order, and workspaces without a visible session follow the ranked ones.
- In **Workspace tree** mode a workspace takes the newest time in its registered subtree, so an active child carries its ancestors up; siblings follow subtree time.
- To persist a custom order, select **Manual** before dragging groups.
- Session updates, archived-filter changes, and grouping changes recompute the order immediately.

## Settings

Open **DSH Settings** and pick **Workspace extensions** in the left navigation. The page has two switches:

| Switch | Config field | Type | Default | Effect |
|---|---|---|---|---|
| Sort workspace groups by session time under Last updated | `workspaceRecencySort` | boolean | `true` | Off restores the bundled behavior: groups keep the Host order, only sessions inside a group follow recency. |
| Let an active descendant lift its ancestors in the workspace tree | `treeLiftAncestors` | boolean | `true` | Off ranks each workspace only by its own sessions. |
| Full-width conversation | `fullWidthConversation` | boolean | `true` | Fit messages and composer to the pane. Turn off to restore native width. |
| Zoom controls the whole interface | `wholeAppZoom` | boolean | `true` | Primary + plus/minus scales the entire DSH interface instead of only changing font sizes; off restores the bundled font-size shortcut. |
| Interface zoom level | `appZoomPercent` | natural 50–200 | `100` | Current whole-interface zoom; each shortcut press or settings button changes it by 10. |

The Settings page also shows the current zoom percentage with − / + buttons and a reset-to-100% button.

### Whole-interface zoom

The bundled `ui-theme` plugin binds the primary-modifier plus/minus shortcuts to font-size changes, which in practice only grows the conversation text. With **Zoom controls the whole interface** on (the default), this plugin intercepts the same keys in the window capture phase, before the bundled bubble-phase shortcut dispatcher, and scales the whole document with CSS `zoom` on `document.documentElement`:

- primary + `=` / `+` (Shift+Equal) or NumpadAdd: zoom in by 10%.
- primary + `-` or NumpadSubtract: zoom out by 10%.
- primary + `0`: reset to 100%.
- Range 50%–200%; the sidebar, conversation, panels and in-page dialogs all scale together.
- The terminal region keeps its own keys; Alt/AltGr combinations, IME composition and key repeats pass through or are consumed without stepping.
- "Primary" is Meta on macOS (Control is also accepted there) and Control elsewhere — the same primary modifier the bundled shortcut uses.
- The factor is stored in `appZoomPercent` through the shared settings form, so it persists in the profile and follows live config changes. A refused Host write rolls the zoom back to the Host value.
- Turning the switch off clears the applied zoom and lets the bundled font-size shortcut work again; turning it back on reapplies the stored percentage.

The inherited `recentViewLimit` field (natural, default `10`) is kept in the schema for parity with the bundled plugin; it is not shown on the settings page.

Every field is `.volatile()`: the Host pushes changes to the browser, the sidebar recomputes in place, and the write is persisted to the active profile (or to a home patch that overrides it). No restart is needed. The page writes through DSH's own `configForms` / `settings.mutate` transport; a refused write reloads the Host value and shows “Save failed”.

You can also override the row in the profile's `cordis.patch.yml` (the whole `config` is replaced, so write only the fields you want to change):

```yaml
- id: workspace-extensions
  config:
    workspaceRecencySort: false
    treeLiftAncestors: true
```

## Install

Keep the built-in ui-workspace plugin enabled.

When upgrading from a version that disabled ui-workspace, quit and reopen DeepSeek Harness once.

- **Desktop app**: Plugins → Add plugin → the package directory, or `plugin_manager install_bundle` with the directory as target. For a local checkout:

  ```sh
  dsh plugin --profile desktop add /absolute/path/to/dsh-advanced-provider-settings
  ```

- **From GitHub** (package name `dsh-workspace-extensions`; the repository keeps its historical URL):

  ```sh
  dsh plugin --profile desktop add github:misswell/dsh-advanced-provider-settings
  ```

- After pulling a new version, rebuild (`npm run build`) so `lib/` matches the sources. `lib/` is committed so a Git install works without a build step.

Disable Workspace extensions under Plugins to restore the default behavior.

## Compatibility

- Built and verified against DeepSeek Harness **0.3.0-rc.4** (the desktop app's bundled runtime).
- Sorting uses the live sidebar slot entry in DSH 0.3.0-rc.4. Check the slot API after upgrading DSH.

## Development

```sh
npm install          # installs @deepseek-ai/schemastery (Host Config) and its two small dependencies
npm run build        # writes lib/index.js and lib/client.js
npm test             # recency-sort + config-gating assertions
```

Requires Node.js 20+.

## History of this repository

This repository previously hosted **dsh-advanced-provider-settings** (`v0.4.8`). That project is preserved in the Git history: tag `v0.4.8` (commit `a081aac`) and branch `backup/provider-settings-v0.4.8`. The current `main` replaces its files with the workspace-extensions plugin.

## License

MIT. The vendored `@deepseek-ai/dsh-client-ui-workspace` bundle is MIT-licensed by DeepSeek; its license is kept in `vendor/`.

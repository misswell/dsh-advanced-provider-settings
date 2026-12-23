# Workspace Extensions for DeepSeek Harness

**English** · [简体中文](./README.zh-CN.md)

A DeepSeek Harness (DSH) Web UI plugin that adds configurable extensions to the workspace sidebar. Today it ships one feature — **workspace groups follow the latest session update under “Last updated”** — and it is structured so more workspace features can be added as new config fields, settings rows, and bundle extensions.

It is a fork of the bundled `@deepseek-ai/dsh-client-ui-workspace` client plugin (`0.3.0-rc.4`), shipped as a profile bundle that replaces the bundled `ui-workspace` row. The Host half contributes a synced `Config` schema; the Client half carries the full workspace browser plus the extensions.

## The problem it fixes

In the bundled plugin, **Last updated** sorts only the *session rows inside each group*. Workspace groups themselves always render in the Host registry order (the order saved by dragging). Starting a conversation in a workspace therefore did not move that workspace to the top.

With this plugin enabled, when the sidebar order is **Last updated**:

- Each workspace is ranked by the newest `updatedAt` (latest user prompt or steer) among its **visible top-level, non-blank sessions**.
- Blank placeholders, `subagent` / `side` sessions, and sessions hidden by the current archived filter do not count. Under “show archived” or “archived only”, the archived rows that are actually visible count.
- Groups are sorted newest first. Equal ranks — including workspaces with no visible session — keep the Host order, and workspaces without a visible session follow the ranked ones.
- In **Workspace tree** mode a workspace takes the newest time in its registered subtree, so an active child carries its ancestors up; siblings follow subtree time.
- **Manual** order is unchanged. Dragging a workspace while in Last updated switches to Manual first and then persists the drop.
- Session updates, archived-filter changes, and grouping changes recompute the order immediately.

## Settings

Open **DSH Settings** and pick **Workspace extensions** in the left navigation. The page has two switches:

| Switch | Config field | Type | Default | Effect |
|---|---|---|---|---|
| Sort workspace groups by session time under Last updated | `workspaceRecencySort` | boolean | `true` | Off restores the bundled behavior: groups keep the Host order, only sessions inside a group follow recency. |
| Let an active descendant lift its ancestors in the workspace tree | `treeLiftAncestors` | boolean | `true` | Off ranks each workspace only by its own sessions. |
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

The plugin replaces the bundled `ui-workspace` row through its bundle patch, so do not enable a second workspace-browser fork at the same time.

> **Important — restart the whole app after enabling, disabling or updating this plugin.** It is a fork of the bundled `ui-workspace` plugin and replaces the `uiWorkspace` service that `ui-conversation` injects. DSH 0.3.0-rc.4's hot reload can leave `ui-conversation` half-restarted when that service is swapped at runtime (the `conversation` service goes missing and the message composer disappears). A fresh start loads everything in the right order. If the composer disappears after an install, update or toggle, quit DeepSeek Harness completely and reopen it.

- **Desktop app**: Plugins → Add plugin → the package directory, or `plugin_manager install_bundle` with the directory as target. For a local checkout:

  ```sh
  dsh plugin --profile desktop add /absolute/path/to/dsh-advanced-provider-settings
  ```

- **From GitHub** (package name `dsh-workspace-extensions`; the repository keeps its historical URL):

  ```sh
  dsh plugin --profile desktop add github:misswell/dsh-advanced-provider-settings
  ```

- After pulling a new version, rebuild (`npm run build`) so `lib/` matches the sources. `lib/` is committed so a Git install works without a build step.

To disable or remove it, turn off or remove the **Workspace extensions** bundle in Plugins. Its patch layer goes away and the bundled `ui-workspace` row comes back automatically.

## Compatibility

- Built and verified against DeepSeek Harness **0.3.0-rc.4** (the desktop app's bundled runtime).
- The browser half is a fork of the bundled `ui-workspace` client bundle. A DSH upgrade that changes that bundle's code or the client APIs may require re-vendoring (see below). Until then, disable the bundle to return to the bundled sidebar.

## Repository layout

```
cordis.patch.yml          disables ui-workspace and inserts the workspace-extensions row
src/host/index.js         Host half: schemastery Config schema (all fields volatile)
src/client/settings-section.js
                          Settings page component + registration code, injected into the bundle
src/client/whole-app-zoom.js
                          whole-interface zoom controller (key interception, CSS zoom, persistence), injected into the bundle
scripts/build.mjs         build: vendor bundle + exact single-occurrence edits -> lib/client.js;
                          src/host/index.js -> lib/index.js
vendor/dsh-client-ui-workspace-0.3.0-rc.4/
                          pristine bundled client bundle + manifest + license (MIT)
lib/                      built artifacts (committed)
tests/recency-sort.test.mjs
                          extracted ordering helpers against the built bundle
tests/config-gating.test.mjs
                          Config schema defaults/validation, flag plumbing, gating, settings registration
tests/whole-app-zoom.test.mjs
                          the shipped zoom controller against a fake window/document: key handling, CSS zoom, switch/config sync, persistence fallback
locale/                   plugin-manager metadata (en, zh)
icon.svg                  plugin icon
```

### How the extension is wired

- `apply(ctx, config)` receives the Host-synced config refs (`config.<field>.getSnapshot()` / `.subscribe()`).
- A `createSnapshotStore` named `extensionOptions` holds the mapped booleans; `syncExtensionOptions()` refreshes it and the config subscriptions call it. It is exposed through `browserInjected.hooks.extensionOptions`, which the renderer binds as the `useExtensionOptions` selector hook.
- `orderedWorkspaces` reads `extensionOptions.workspaceRecencySort` / `treeLiftAncestors` and is memoized on `extensionOptions`, so flipping a switch re-sorts immediately.
- The settings page is registered into `settings.section` (`id: workspace-extensions`, `order: 60`) through an optional `ctx.inject(['configForms'], …)` child. It reads `configForms.get('workspace-extensions')` (the Host settings namespace equals the row id) and writes with `form.set(field, value)`.
- `workspace-extensions-marker` is a renderless slot entry used by live inspection to confirm which plugin owns the sidebar.

### Add another feature

1. Add a field to `Config` in `src/host/index.js` (`z.boolean().default(...).volatile().description(...)` or another type).
2. Map it in `scripts/build.mjs`: the `extensionOptions` initial value, `syncExtensionOptions()`, and the subscription list in the `ctx.effect` that follows the dictionaries registration.
3. Read `extensionOptions.<field>` in the client bundle (or extend `src/client/settings-section.js` when the feature has UI).
4. For a settings row, add copy to `extLocale` and one `row('<field>', t('…Title'), t('…Desc'))` line in `WorkspaceExtensionsSettings`.
5. `npm run build && npm test`. `lib/client.js` changes hot-reload through DSH's client HMR; Host-half changes are picked up after re-enabling the row in Plugins (or restarting the app).

### Re-vendoring for a newer DSH

1. Copy the new `@deepseek-ai/dsh-client-ui-workspace` client bundle and manifest into `vendor/dsh-client-ui-workspace-<version>/` and update the path in `scripts/build.mjs`.
2. Run `npm run build`. Anchors that no longer match fail loudly with `anchor not found` / `anchor not unique`; update the corresponding replacement in `scripts/build.mjs` for the new bundle text.
3. `npm test`.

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

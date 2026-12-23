# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.3.0] — 2026-12-23

### Added

**Full-width conversation layout, behind a switch.**

- New volatile config `fullWidthConversation` (boolean, default `true`): messages and the composer fit the available conversation pane (including split views); turn it off in Settings → Workspace extensions to restore the previous fixed width and drag handles.
- New `src/client/full-width.js` injects a scoped stylesheet driven by the live config and removes it when the switch is off or the plugin unloads; wired into the additive plugin's apply and included in the build and config-gating tests. README (English and Chinese) updated.

## [0.2.2] — 2026-12-23

### Fixed

**Rebuilt as an additive plugin: the message composer no longer disappears.**

- The plugin no longer disables the bundled `ui-workspace` row and no longer forks/replaces the `uiWorkspace` service. The bundled plugin, its service and `ui-conversation` stay active and untouched; the previous `conversation service unavailable` / missing input box could be triggered by the fork's service swap during startup or hot reload.
- The bundle patch only inserts the `workspace-extensions` row. That row registers its own settings page, zoom controller and a live wrapper around the existing `sidebar.workspaces` slot entry component. The wrapper sorts the workspace groups by recency only when the sidebar order is “Last updated” and never writes the order to the Host registry.
- New `src/client/sidebar.js` and `src/client/recency.js`; the build script now emits a small standalone client bundle instead of patching the vendored `ui-workspace` bundle. README (English and Chinese), package metadata and tests were updated to the additive design.

## [0.2.1] — 2026-12-23

### Fixed

**Documented and guarded the runtime hot-reload hazard that could hide the message composer.**

- Root cause: this plugin replaces the bundled `ui-workspace` plugin and therefore the `uiWorkspace` service that `ui-conversation` injects. When the plugin is installed, updated, enabled or disabled through client HMR on DSH 0.3.0-rc.4, `ui-conversation` is restarted and can be left with its `conversation` service missing, so the composer slot renders an empty placeholder ("conversation service unavailable") and the input box disappears. A clean application start loads the plugins in the correct order and the composer works.
- README (English and Chinese) now states prominently that the whole DeepSeek Harness app must be fully quit and reopened after enabling, disabling or updating this plugin; the CHANGELOG records the root cause. No runtime behavior changed from 0.2.0.

## [0.2.0] — 2026-12-22

### Added

**Whole-interface zoom: the zoom shortcuts now scale the entire DSH interface, behind a switch.**

- New volatile config fields `wholeAppZoom` (boolean, default `true`) and `appZoomPercent` (natural 50–200, default `100`).
- While `wholeAppZoom` is on, primary + `=`/`+`/NumpadAdd and primary + `-`/NumpadSubtract step the whole interface by 10%, and primary + `0` resets to 100%. The keys are intercepted in the window capture phase before the bundled `ui-theme` bubble-phase font-size shortcut, and the whole document is scaled with CSS `zoom` on `document.documentElement` (sidebar, conversation, panels and in-page dialogs together). Terminal focus, Alt/AltGr, IME composition and repeats are handled safely.
- The zoom percentage is persisted through the shared settings form (`appZoomPercent`), follows live Host config changes, and rolls back to the Host value when a write is refused.
- Settings → Workspace extensions gains the switch, a zoom-level row with − / + and reset-to-100% buttons, and the current percentage.
- Turning the switch off clears the applied zoom and restores the bundled font-size-only shortcut behavior.
- New test `tests/whole-app-zoom.test.mjs` runs the shipped controller against a fake window/document; `tests/config-gating.test.mjs` covers the two new fields.

## [0.1.0] — 2026-12-22

### Added

**Workspace extensions: configurable recency ordering of workspace groups in the DSH sidebar, with its own Settings page.**

- Fork of the bundled `@deepseek-ai/dsh-client-ui-workspace@0.3.0-rc.4` client plugin, shipped as a profile bundle (`dsh-workspace-extensions`). Its patch layer disables the bundled `ui-workspace` row and inserts `workspace-extensions`; disabling or removing the bundle restores the bundled row.
- **Last updated** now orders workspace groups by the newest `updatedAt` among each workspace's visible top-level non-blank sessions. Equal ranks keep the Host order; workspaces without a visible session follow. In Workspace tree mode a workspace takes the newest time in its registered subtree. Manual order is unchanged; dragging a workspace from Last updated switches to Manual first.
- Host half exports a schemastery `Config` with volatile fields `workspaceRecencySort` (default `true`), `treeLiftAncestors` (default `true`) and the inherited `recentViewLimit` (default `10`). Changes reach the browser live and re-sort in place.
- Settings page **Settings → Workspace extensions** (`settings.section`, id `workspace-extensions`, order 60) with two switches. It reads and writes the `workspace-extensions` settings namespace through DSH's shared `configForms` transport, shows a loading/unavailable state, and reports refused writes.
- Build is reproducible from the repository: `npm run build` applies the documented single-occurrence edits to the vendored bundle in `vendor/dsh-client-ui-workspace-0.3.0-rc.4/` and copies the Host half into `lib/`.
- Tests: `npm test` runs the ordering assertions against the built bundle and checks the Config schema, flag plumbing, gating and settings-page registration.

### Changed

- This repository previously hosted **dsh-advanced-provider-settings** up to `v0.4.8` (commit `a081aac`). That project is preserved in the history at tag `v0.4.8` and branch `backup/provider-settings-v0.4.8`; `main` now carries the workspace-extensions plugin. The GitHub repository keeps its historical name and URL; the npm package name is `dsh-workspace-extensions`.

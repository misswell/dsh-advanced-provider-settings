/** Host half of the workspace extensions bundle: the synced Config schema. */
import z from "@deepseek-ai/schemastery";

/** Volatile fields reach the browser and apply without reloading the plugin. */
export const Config = z.object({
  recentViewLimit: z.natural().default(10).volatile().description("Recently viewed Sessions kept loaded besides the main-view Session."),
  workspaceRecencySort: z.boolean().default(true).volatile().description("Last updated: order workspace groups by their latest visible Session update. Off restores the bundled Host order."),
  treeLiftAncestors: z.boolean().default(true).volatile().description("Workspace tree: let an active descendant lift its ancestors. Off ranks each Workspace only by its own Sessions."),
  fullWidthConversation: z.boolean().default(true).volatile().description("Fit messages and composer to the main conversation pane."),
  wholeAppZoom: z.boolean().default(true).volatile().description("Zoom shortcuts (primary + plus/minus, primary + 0 to reset) scale the whole interface. Off keeps the bundled behavior: only font sizes change."),
  appZoomPercent: z.natural().min(50).max(200).default(100).volatile().description("Whole-interface zoom percentage used while wholeAppZoom is on (50-200, step 10 per shortcut press)."),
});

/** No Host behavior; the Client module owns the sidebar UI. */
export function apply() {}

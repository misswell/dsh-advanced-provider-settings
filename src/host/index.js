/** Host half of the workspace extensions bundle: the synced Config schema. */
import z from "@deepseek-ai/schemastery";

/** Volatile fields reach the browser and apply without reloading the plugin. */
export const Config = z.object({
  recentViewLimit: z.natural().default(10).volatile().description("Recently viewed Sessions kept loaded besides the main-view Session."),
  workspaceRecencySort: z.boolean().default(true).volatile().description("Last updated: order workspace groups by their latest visible Session update. Off restores the bundled Host order."),
  treeLiftAncestors: z.boolean().default(true).volatile().description("Workspace tree: let an active descendant lift its ancestors. Off ranks each Workspace only by its own Sessions."),
});

/** No Host behavior; the Client module owns the sidebar UI. */
export function apply() {}

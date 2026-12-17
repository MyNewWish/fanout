// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/**
 * The Activity entry each state-changing MCP tool records, with the same actions and detail a
 * dashboard action records, so both read alike. The runner in mcp-handler.ts adds the outcome.
 */
import type { JsonObject } from "../../shared/domain";
import type { ActivityInput } from "../activity/activity-log";
import type { McpInput, McpResults, McpToolName } from "./tools";

/** What a tool call did, without its outcome. */
export type ToolActivityInput = Omit<ActivityInput, "outcome" | "failure">;

/** The entry for one call; result is null when the call failed. */
type ToolActivity<K extends McpToolName> = (input: McpInput<K>, result: McpResults[K] | null) => ToolActivityInput;

type McpSchedule = McpInput<"create_post">["schedule"];

/** The Post mode and, when scheduled, its time: as the dashboard records them. */
function describeSchedule(schedule: McpSchedule): JsonObject {
  return schedule.kind === "at" ? { mode: "at", scheduledAt: Date.parse(schedule.at) } : { mode: schedule.kind };
}

/** The Post a result is about, when the call made or changed one. */
function findPostId(result: object | null): string | undefined {
  return (result as { post?: { id: string } } | null)?.post?.id;
}

/**
 * Every tool whose annotation isn't read-only. create_media_upload stores nothing itself: its entry,
 * media_upload, is recorded when the file arrives at the upload link, attributed to this client.
 */
export const TOOL_ACTIVITY: { [K in McpToolName]?: ToolActivity<K> } = {
  create_post: (input, result) => ({
    action: "post_create",
    target: { kind: "post", id: findPostId(result) },
    detail: { ...describeSchedule(input.schedule), accountIds: input.accountIds },
  }),
  update_post: (input) => ({
    action: "post_update",
    target: { kind: "post", id: input.postId },
    detail: input.schedule ? describeSchedule(input.schedule) : undefined,
  }),
  delete_post: (input) => ({ action: "post_delete", target: { kind: "post", id: input.postId } }),
  retry_delivery: (input) => ({
    action: "post_retry",
    target: { kind: "post", id: input.postId },
    detail: input.deliveryId ? { deliveryId: input.deliveryId } : undefined,
  }),
};

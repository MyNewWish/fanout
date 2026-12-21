// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/**
 * The posting code both Instagram Connectors share: content rules, the Reel cover option, the checks,
 * the live publishing limit, and a photo, Reel or carousel through Meta's container flow. The two differ
 * only in the Graph host: graph.instagram.com (Instagram login) or graph.facebook.com (Facebook Login).
 */
import { z } from "zod";
import type { JsonObject } from "../../../shared/domain";
import type { Connector, MediaHandle } from "../../connector";
import { ALLOWANCE_REREAD_MS, callGraph, continueContainerPost, type ContainerPlan } from "../meta/graph";

const PUBLISHING_SOURCE = "https://developers.facebook.com/docs/instagram-platform/content-publishing";
/** https://developers.facebook.com/docs/instagram-platform/content-publishing */
const MAX_CAROUSEL_COUNT = 20;
/** Feed images must be between 4:5 and 1.91:1 (Instagram's media reference). */
const MIN_ASPECT_RATIO = 4 / 5;
const MAX_ASPECT_RATIO = 1.91;

const optionsSchema = z.object({
  coverAtSeconds: z
    .number()
    .min(0)
    .optional()
    .meta({ title: "Reel cover", description: "The second of the video to show as the Reel's cover. Empty: Instagram picks." }),
});
type InstagramOptions = z.infer<typeof optionsSchema>;

/** The containers for a post: one photo, a Reel, or a carousel. */
function planInstagramPost(caption: string, media: MediaHandle[], options: InstagramOptions): ContainerPlan {
  const withCaption = (body: Record<string, string>) => (caption ? { ...body, caption } : body);
  if (media.length > 1) {
    const children = media.map((m): Record<string, string> => (m.kind === "video" ? { media_type: "VIDEO", video_url: m.url, is_carousel_item: "true" } : { image_url: m.url, is_carousel_item: "true" }));
    return { children, buildMain: (ids) => withCaption({ media_type: "CAROUSEL", children: ids.join(",") }) };
  }
  const only = media[0]!;
  const main: Record<string, string> =
    only.kind === "video"
      ? withCaption({ media_type: "REELS", video_url: only.url, ...(options.coverAtSeconds !== undefined ? { thumb_offset: String(Math.round(options.coverAtSeconds * 1000)) } : {}) })
      : withCaption({ image_url: only.url });
  return { children: [], buildMain: () => main };
}

/** The parts of an Instagram Connector that post, for the Graph API at `api` (host and version). */
export function createInstagramPosting(api: string): Pick<Connector<typeof optionsSchema>, "content" | "rateLimits" | "options" | "validatePost" | "readAllowance" | "publish"> {
  return {
    content: {
      maxChars: 2200,
      charCount: "graphemes",
      needsMedia: true,
      images: { maxCount: MAX_CAROUSEL_COUNT, types: ["image/jpeg"], maxBytes: 8 * 1024 * 1024 },
      videos: { maxCount: MAX_CAROUSEL_COUNT, types: ["video/mp4", "video/quicktime"], maxBytes: 300 * 1024 * 1024, maxDurationMs: 15 * 60_000 },
      allowsMixedMedia: true,
    },
    // The page gives both 100 and 50 a day; the live limit is read before each post.
    rateLimits: [{ scope: "account", action: "post", limit: 100, windowMs: 86_400_000, window: { kind: "rolling" }, source: PUBLISHING_SOURCE }],
    options: optionsSchema,
    validatePost(post) {
      const problems: string[] = [];
      if (post.media.length > MAX_CAROUSEL_COUNT) problems.push(`Instagram takes at most ${MAX_CAROUSEL_COUNT} files in one post.`);
      for (const image of post.media.filter((m) => m.kind === "image" && m.width && m.height)) {
        const ratio = image.width! / image.height!;
        if (ratio < MIN_ASPECT_RATIO || ratio > MAX_ASPECT_RATIO) {
          problems.push(`Instagram needs images between 4:5 (portrait) and 1.91:1 (landscape); ${image.filename} is ${image.width}×${image.height}. Crop it first.`);
        }
      }
      return problems;
    },
    async readAllowance(ctx) {
      const data = await callGraph(ctx.fetch, `${api}/${ctx.account.platformUserId}/content_publishing_limit?fields=quota_usage,config`, ctx.account.tokens.accessToken, "Instagram limit check");
      const [row] = Array.isArray(data.data) ? (data.data as JsonObject[]) : [];
      const config = (row?.config ?? {}) as JsonObject;
      const limit = Number(config.quota_total);
      if (!row || !Number.isFinite(limit)) return [];
      // A rolling day with no reset time given: read it again within the hour.
      return [{ action: "post", limit, remainingCount: Math.max(0, limit - Number(row.quota_usage ?? 0)), resetAt: Date.now() + ALLOWANCE_REREAD_MS }];
    },
    publish(ctx, input) {
      const userUrl = `${api}/${ctx.account.platformUserId}`;
      return continueContainerPost(
        ctx,
        {
          name: "Instagram",
          createUrl: `${userUrl}/media`,
          publishUrl: `${userUrl}/media_publish`,
          buildStatusUrl: (id) => `${api}/${id}?fields=status_code`,
          statusField: "status_code",
          async findPermalink(postId) {
            const data = await callGraph(ctx.fetch, `${api}/${postId}?fields=permalink`, ctx.account.tokens.accessToken, "Instagram link lookup");
            if (typeof data.permalink === "string" && data.permalink.startsWith("https://")) return data.permalink;
            return ctx.account.username ? `https://www.instagram.com/${ctx.account.username}/` : null;
          },
        },
        planInstagramPost(input.text, input.media, input.options),
        input.state,
      );
    },
  };
}

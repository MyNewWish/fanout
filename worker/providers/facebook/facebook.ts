// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/**
 * Facebook Pages: one connect adds every Page the user manages, each its own Account with a Page login
 * that doesn't expire. Facebook fetches media from Fanout's signed links. Creating the post has no
 * idempotency key, so it goes through runOnce; extra photos are uploaded unpublished first.
 */
import { z } from "zod";
import type { JsonObject } from "../../../shared/domain";
import { defineProvider, ProviderError, type StepContext, type StepResult } from "../../provider";
import { callGraph, GRAPH_VERSION, readGraphId, sendGraph, toGraphError } from "../meta/graph";

const API = `https://graph.facebook.com/${GRAPH_VERSION}`;
const VIDEO_API = `https://graph-video.facebook.com/${GRAPH_VERSION}`;
// business_management: without it, Meta leaves Pages owned by a Business portfolio out of the Page list.
const SCOPES = ["pages_show_list", "pages_manage_posts", "pages_read_engagement", "business_management"];
const MAX_IMAGE_COUNT = 10;

/** Where an attempt is: the unpublished photos uploaded so far. */
interface FacebookState extends JsonObject {
  photoIds: string[];
}

const optionsSchema = z.object({
  link: z.url({ protocol: /^https?$/ }).optional().meta({ title: "Link", description: "Shown as a preview card under the text. For posts without photos or video." }),
});

/** `{pageId}_{postId}`, the way Graph addresses a post. */
function toPostId(pageId: string, data: JsonObject): string | null {
  const raw = typeof data.post_id === "string" ? data.post_id : readGraphId(data);
  if (!raw) return null;
  return raw.includes("_") ? raw : `${pageId}_${raw}`;
}

/** Sends the call that creates the post, once; returns the post id. */
function createOnce(ctx: StepContext, url: string, form: Record<string, string>): Promise<string> {
  const pageId = ctx.account.platformUserId;
  return ctx.runOnce("create", async () => {
    const answer = await sendGraph(ctx.fetch, url, ctx.account.tokens.accessToken, form);
    // Facebook's own failure: the post may exist. A plain error makes runOnce report it as unconfirmed.
    if (answer.response.status >= 500) throw new Error(`HTTP ${answer.response.status}`);
    if (!answer.response.ok) throw toGraphError(answer.response.status, answer.data, answer.response, "Facebook refused the post");
    const postId = toPostId(pageId, answer.data);
    if (!postId) throw new Error("no post id in the answer");
    return postId;
  });
}

async function findPermalink(ctx: StepContext, postId: string): Promise<string> {
  const fallback = `https://www.facebook.com/${postId}`;
  try {
    const data = await callGraph(ctx.fetch, `${API}/${encodeURIComponent(postId)}?fields=permalink_url`, ctx.account.tokens.accessToken, "Facebook link lookup");
    const link = typeof data.permalink_url === "string" ? data.permalink_url : "";
    if (link.startsWith("https://")) return link;
    return link.startsWith("/") ? `https://www.facebook.com${link}` : fallback;
  } catch {
    return fallback;
  }
}

export const facebookProvider = defineProvider({
  id: "facebook",
  name: "Facebook Pages",
  icon: "facebook",
  guide: {
    summary: "Posts to the Facebook Pages you manage through your own Meta app; free.",
    portalUrl: "https://developers.facebook.com/apps",
    docsUrl: "https://developers.facebook.com/docs/pages-api",
    estimatedMinutes: 15,
    steps: [
      {
        title: "Create a Meta app for Pages",
        body: "In **Meta for Developers › My Apps › Create app**, choose the use case **Manage everything on your Page**. Name it **Fanout**.",
        link: { label: "Open Meta for Developers", url: "https://developers.facebook.com/apps/creation/" },
      },
      {
        title: "Add the permissions",
        body: "Under **Use cases › Manage everything on your Page › Customize**, add **pages_show_list**, **pages_manage_posts**, **pages_read_engagement** and **business_management**. Fanout needs business_management to see Pages that a Business portfolio (Meta Business Suite) owns.",
      },
      {
        title: "Add the redirect URL",
        body: "Under **Facebook Login › Settings**, paste this into **Valid OAuth Redirect URIs** and save.",
        copy: "callbackUrl",
      },
      {
        title: "Copy the app keys",
        body: "Under **App settings › Basic**, copy the **App ID** and **App secret** into the form below.",
      },
    ],
    testModeNotes: [
      "While the app is in Development mode, it posts only to Pages of people with a role on the app. Your own Pages are fine.",
      "If you added the app before business_management was asked for, connect again and choose your Pages and Business portfolio.",
    ],
  },
  appFields: [
    { key: "appId", label: "App ID", help: "Under App settings › Basic.", pattern: "^[0-9]{6,}$" },
    { key: "appSecret", label: "App secret", isSecret: true },
  ],
  connect: {
    kind: "oauth",
    scopes: SCOPES,
    pkce: "none",
    buildAuthorizeUrl({ app, redirectUri, state }) {
      const url = new URL(`https://www.facebook.com/${GRAPH_VERSION}/dialog/oauth`);
      url.search = new URLSearchParams({ client_id: app.appId ?? "", redirect_uri: redirectUri, scope: SCOPES.join(","), response_type: "code", state }).toString();
      return url.toString();
    },
    async exchangeCode({ app, redirectUri, code, fetch }) {
      if (!app.appId || !app.appSecret) throw new ProviderError("Add your Facebook App ID and secret first.");
      const query = (params: Record<string, string>) => `${API}/oauth/access_token?${new URLSearchParams({ client_id: app.appId!, client_secret: app.appSecret!, ...params })}`;
      const short = await fetch(query({ redirect_uri: redirectUri, code }));
      const shortData = (await short.json().catch(() => ({}))) as JsonObject;
      if (!short.ok || typeof shortData.access_token !== "string") throw toGraphError(short.status, shortData, short, "Facebook sign-in failed");
      const long = await fetch(query({ grant_type: "fb_exchange_token", fb_exchange_token: shortData.access_token }));
      const longData = (await long.json().catch(() => ({}))) as JsonObject;
      // Page logins made from a long-lived user login don't expire.
      const userToken = long.ok && typeof longData.access_token === "string" ? longData.access_token : shortData.access_token;
      const pages = await callGraph(fetch, `${API}/me/accounts?fields=id,name,access_token,picture.type(large){url}&limit=100`, userToken, "Facebook Page list");
      const list = (Array.isArray(pages.data) ? pages.data : []) as JsonObject[];
      const connected = list.flatMap((page) => {
        const id = readGraphId(page);
        if (!id || typeof page.access_token !== "string") return [];
        const picture = ((page.picture as JsonObject | undefined)?.data ?? {}) as JsonObject;
        return [
          {
            platformUserId: id,
            username: null,
            displayName: typeof page.name === "string" ? page.name : null,
            avatarUrl: typeof picture.url === "string" ? picture.url : null,
            tokens: { accessToken: page.access_token, refreshToken: null, expiresAt: null, refreshExpiresAt: null, secret: null },
            meta: {},
          },
        ];
      });
      if (connected.length === 0) throw new ProviderError("Facebook found no Pages. Make sure you manage a Page and chose it when signing in, and that your Meta app has the business_management permission.");
      return connected;
    },
  },
  content: {
    maxChars: 63_206,
    charCount: "graphemes",
    needsMedia: false,
    // https://developers.facebook.com/docs/graph-api/reference/page/photos
    images: { maxCount: MAX_IMAGE_COUNT, types: ["image/jpeg", "image/png", "image/gif"], maxBytes: 4 * 1024 * 1024 },
    videos: { maxCount: 1, types: ["video/mp4", "video/quicktime"], maxBytes: 1024 * 1024 * 1024 },
    allowsMixedMedia: false,
  },
  // Meta publishes no posting limit for Pages; Graph's own rate limits answer 429 or code 32 when hit.
  rateLimits: [],
  options: optionsSchema,
  validatePost(post) {
    if (post.options.link && post.media.length > 0) return ["Facebook shows a link preview only on posts without photos or video. Remove the link or the files."];
    return [];
  },
  async publish(ctx, input): Promise<StepResult> {
    const state = { photoIds: [], ...input.state } as FacebookState;
    const pageId = ctx.account.platformUserId;
    const token = ctx.account.tokens.accessToken;
    const message = input.text.trim();
    const images = input.media.filter((m) => m.kind === "image");
    const video = input.media.find((m) => m.kind === "video");
    const done = async (postId: string, url?: string): Promise<StepResult> => ({ kind: "done", platformPostId: postId, url: url ?? (await findPermalink(ctx, postId)), spent: {} });

    if (video) {
      const postId = await createOnce(ctx, `${VIDEO_API}/${pageId}/videos`, { file_url: video.url, description: message });
      // A video's id isn't a post id; its page is the address.
      return done(postId, `https://www.facebook.com/${pageId}/videos/${postId.split("_").pop()}/`);
    }
    if (images.length === 1) return done(await createOnce(ctx, `${API}/${pageId}/photos`, { url: images[0]!.url, caption: message }));
    if (images.length > 1) {
      // Unpublished photos show nowhere until attached, so uploading one again is harmless.
      if (state.photoIds.length < images.length) {
        const photoIds = [...state.photoIds];
        for (const image of images.slice(photoIds.length)) {
          const id = readGraphId(await callGraph(ctx.fetch, `${API}/${pageId}/photos`, token, "Facebook photo upload", { url: image.url, published: "false" }));
          if (!id) throw new ProviderError("Facebook didn't return a photo id.", { isRetryable: true });
          photoIds.push(id);
        }
        return { kind: "wait", afterMs: 1000, state: { photoIds }, spent: {} };
      }
      const attached = state.photoIds.map((id, index) => [`attached_media[${index}]`, JSON.stringify({ media_fbid: id })]);
      return done(await createOnce(ctx, `${API}/${pageId}/feed`, { message, ...Object.fromEntries(attached) }));
    }
    return done(await createOnce(ctx, `${API}/${pageId}/feed`, { message, ...(input.options.link ? { link: input.options.link } : {}) }));
  },
});

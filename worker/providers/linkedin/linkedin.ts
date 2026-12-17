// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/**
 * LinkedIn: posts on the member's own profile through the user's "Share on LinkedIn" app. Images and
 * video upload in their own Steps; the post is created through runOnce, because LinkedIn has no
 * idempotency key and an app with only w_member_social can't list the member's posts to check.
 */
import { z } from "zod";
import type { JsonObject, Tokens } from "../../../shared/domain";
import { defineProvider, ProviderError, type AppCredentials, type Fetch, type MediaHandle, type StepContext, type StepResult } from "../../provider";
import { readRetryAfterMs } from "../http";

const API = "https://api.linkedin.com";
const TOKEN_URL = "https://www.linkedin.com/oauth/v2/accessToken";
/** Versions are supported for at least a year: https://learn.microsoft.com/en-us/linkedin/marketing/versioning */
const LINKEDIN_VERSION = "202611";
const SCOPES = ["openid", "profile", "w_member_social"];
const MAX_CHARS = 3000;
/** A multiImage post takes 2 to 20 images. */
const MAX_IMAGE_COUNT = 20;
/** https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/videos-api */
const MIN_VIDEO_BYTES = 75 * 1024;
const MAX_VIDEO_BYTES = 500 * 1024 * 1024;
const MIN_VIDEO_DURATION_MS = 3000;
const MAX_VIDEO_DURATION_MS = 30 * 60_000;
/** Each image is an initialize and a PUT: ten keep one Step well inside a Worker's subrequest limit. */
const IMAGES_PER_STEP = 10;
/** LinkedIn hands out 4 MB parts; twenty per Step. */
const PARTS_PER_STEP = 20;
const MAX_STATUS_CHECK_COUNT = 120;
/** Without a refresh token (most apps), a login lasts this long: the programmatic-refresh-tokens page. */
const DEFAULT_TOKEN_LIFETIME_MS = 60 * 86_400_000;
const RATE_LIMITS_SOURCE = "https://learn.microsoft.com/en-us/linkedin/consumer/integrations/self-serve/share-on-linkedin";

/** A video upload in progress. */
interface VideoUpload extends JsonObject {
  urn: string;
  uploadToken: string;
  parts: { url: string; firstByte: number; lastByte: number }[];
  etags: string[];
  isProcessing: boolean;
  checkCount: number;
}

/** Where an attempt is. */
interface LinkedInState extends JsonObject {
  imageUrns: string[];
  video: VideoUpload | null;
}

// ---------- errors and calls ----------

function readErrorDetail(data: JsonObject, status: number): string {
  const code = typeof data.code === "string" ? ` [${data.code}]` : "";
  return `${typeof data.message === "string" ? data.message : `LinkedIn answered ${status}`}${code}`;
}

/** Maps a failed LinkedIn answer to a ProviderError. */
function toProviderError(status: number, data: JsonObject, response: Response | null, what: string): ProviderError {
  const detail = readErrorDetail(data, status);
  if (status === 401 || /EXPIRED_ACCESS_TOKEN|REVOKED_ACCESS_TOKEN|INVALID_ACCESS_TOKEN/.test(detail)) {
    return new ProviderError("LinkedIn refused the login. Reconnect the account.", { needsReconnect: true });
  }
  // 409: "A write conflict occurred. Retry the request."
  if (status === 409 || status === 429 || status >= 500) {
    return new ProviderError(`${what}: ${detail}`, { isRetryable: true, retryAfterMs: response ? readRetryAfterMs(response) : null });
  }
  if (status === 403) return new ProviderError(`${what}: ${detail}. Check that your LinkedIn app has the "Share on LinkedIn" product.`);
  return new ProviderError(`${what}: ${detail}`);
}

async function readBody(response: Response): Promise<JsonObject> {
  const text = await response.text().catch(() => "");
  try {
    return text ? (JSON.parse(text) as JsonObject) : {};
  } catch {
    return { message: text.slice(0, 200) };
  }
}

function createHeaders(token: string): Record<string, string> {
  return { authorization: `Bearer ${token}`, "linkedin-version": LINKEDIN_VERSION, "x-restli-protocol-version": "2.0.0", "content-type": "application/json" };
}

async function callLinkedIn(fetch: Fetch, url: string, init: RequestInit, what: string): Promise<{ response: Response; data: JsonObject }> {
  const response = await fetch(url, init);
  const data = await readBody(response);
  if (!response.ok) throw toProviderError(response.status, data, response, what);
  return { response, data };
}

/** PUTs bytes to an upload address. Images take the login; video parts are pre-signed and must not. */
async function putBytes(fetch: Fetch, url: string, bytes: ArrayBuffer, type: string, what: string, token?: string): Promise<Response> {
  const response = await fetch(url, { method: "PUT", headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), "content-type": type }, body: bytes });
  if (!response.ok) throw toProviderError(response.status, await readBody(response), response, what);
  return response;
}

async function readBytes(media: MediaHandle, range?: { offset: number; length: number }): Promise<ArrayBuffer> {
  return new Response(await media.open(range)).arrayBuffer();
}

// ---------- logins ----------

async function requestTokens(fetch: Fetch, app: AppCredentials, params: Record<string, string>, what: string, previous: Tokens | null): Promise<Tokens> {
  if (!app.clientId || !app.clientSecret) throw new ProviderError("Add your LinkedIn Client ID and Client Secret first.");
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ ...params, client_id: app.clientId, client_secret: app.clientSecret }),
  });
  const data = await readBody(response);
  if (!response.ok || typeof data.access_token !== "string") {
    const reason = String(data.error_description ?? data.error ?? response.status);
    if (response.status === 429 || response.status >= 500) throw new ProviderError(`${what}: ${reason}`, { isRetryable: true });
    throw new ProviderError(`${what}: ${reason}`, { needsReconnect: true });
  }
  const now = Date.now();
  const refreshToken = typeof data.refresh_token === "string" ? data.refresh_token : (previous?.refreshToken ?? null);
  return {
    accessToken: data.access_token,
    refreshToken,
    expiresAt: now + (Number(data.expires_in) * 1000 || DEFAULT_TOKEN_LIFETIME_MS),
    // A refresh token lasts a year and isn't extended by use, so keep the first deadline.
    refreshExpiresAt: typeof data.refresh_token_expires_in === "number" ? now + data.refresh_token_expires_in * 1000 : (previous?.refreshExpiresAt ?? null),
    secret: null,
  };
}

// ---------- media ----------

async function uploadImage(ctx: StepContext, owner: string, image: MediaHandle): Promise<string> {
  const token = ctx.account.tokens.accessToken;
  const { data } = await callLinkedIn(
    ctx.fetch,
    `${API}/rest/images?action=initializeUpload`,
    { method: "POST", headers: createHeaders(token), body: JSON.stringify({ initializeUploadRequest: { owner } }) },
    "LinkedIn image upload",
  );
  const value = (data.value ?? {}) as JsonObject;
  if (typeof value.uploadUrl !== "string" || typeof value.image !== "string") throw new ProviderError("LinkedIn didn't return an image upload address.", { isRetryable: true });
  await putBytes(ctx.fetch, value.uploadUrl, await readBytes(image), image.type, "LinkedIn image upload", token);
  return value.image;
}

/** One Step of the video upload: initialize, a batch of parts, finalize, then status checks. */
async function continueVideoUpload(ctx: StepContext, owner: string, video: MediaHandle, current: VideoUpload | null): Promise<{ urn: string } | { afterMs: number; upload: VideoUpload }> {
  const headers = createHeaders(ctx.account.tokens.accessToken);
  let upload = current;
  if (!upload) {
    const { data } = await callLinkedIn(
      ctx.fetch,
      `${API}/rest/videos?action=initializeUpload`,
      { method: "POST", headers, body: JSON.stringify({ initializeUploadRequest: { owner, fileSizeBytes: video.sizeBytes, uploadCaptions: false, uploadThumbnail: false } }) },
      "LinkedIn video upload",
    );
    const value = (data.value ?? {}) as JsonObject;
    const instructions = Array.isArray(value.uploadInstructions) ? (value.uploadInstructions as JsonObject[]) : [];
    if (typeof value.video !== "string" || instructions.length === 0) throw new ProviderError("LinkedIn didn't return video upload instructions.", { isRetryable: true });
    upload = {
      urn: value.video,
      uploadToken: typeof value.uploadToken === "string" ? value.uploadToken : "",
      parts: instructions.map((part) => ({ url: String(part.uploadUrl), firstByte: Number(part.firstByte), lastByte: Number(part.lastByte) })),
      etags: [],
      isProcessing: false,
      checkCount: 0,
    };
    // Saved before any part is sent, so a retry continues this upload rather than starting another.
    return { afterMs: 0, upload };
  }
  if (!upload.isProcessing) {
    for (const part of upload.parts.slice(upload.etags.length, upload.etags.length + PARTS_PER_STEP)) {
      const length = part.lastByte - part.firstByte + 1;
      const response = await putBytes(ctx.fetch, part.url, await readBytes(video, { offset: part.firstByte, length }), "application/octet-stream", "LinkedIn video upload");
      const etag = response.headers.get("etag");
      if (!etag) throw new ProviderError("LinkedIn didn't confirm a video part.", { isRetryable: true });
      upload = { ...upload, etags: [...upload.etags, etag] };
    }
    if (upload.etags.length < upload.parts.length) return { afterMs: 1000, upload };
    await callLinkedIn(
      ctx.fetch,
      `${API}/rest/videos?action=finalizeUpload`,
      { method: "POST", headers, body: JSON.stringify({ finalizeUploadRequest: { video: upload.urn, uploadToken: upload.uploadToken, uploadedPartIds: upload.etags } }) },
      "LinkedIn video upload",
    );
    upload = { ...upload, isProcessing: true };
  }
  const { data } = await callLinkedIn(ctx.fetch, `${API}/rest/videos/${encodeURIComponent(upload.urn)}`, { headers }, "LinkedIn video status");
  if (data.status === "AVAILABLE") return { urn: upload.urn };
  if (data.status === "PROCESSING_FAILED") throw new ProviderError("LinkedIn couldn't process the video. Try a different file.");
  if (upload.checkCount >= MAX_STATUS_CHECK_COUNT) throw new ProviderError("LinkedIn took too long to process the video.", { isRetryable: true });
  return { afterMs: 5000, upload: { ...upload, checkCount: upload.checkCount + 1 } };
}

// ---------- the post ----------

/** Escapes the characters LinkedIn's commentary format treats as markup; unescaped, they cut the post short. */
export function escapeCommentary(text: string): string {
  return text.replace(/[\\|{}@[\]()<>#*_~]/g, "\\$&");
}

/** Sends the create once; returns the post's URN. */
async function createPost(ctx: StepContext, body: JsonObject): Promise<string> {
  return ctx.runOnce("create", async () => {
    const response = await ctx.fetch(`${API}/rest/posts`, { method: "POST", headers: createHeaders(ctx.account.tokens.accessToken), body: JSON.stringify(body) });
    const data = await readBody(response);
    // LinkedIn's own failure: the post may exist. A plain error makes runOnce report it as unconfirmed.
    if (response.status >= 500) throw new Error(`HTTP ${response.status}`);
    if (!response.ok) throw toProviderError(response.status, data, response, "LinkedIn refused the post");
    const urn = response.headers.get("x-restli-id") ?? response.headers.get("x-linkedin-id") ?? (typeof data.id === "string" ? data.id : null);
    if (!urn) throw new Error("no post id in the answer");
    return urn;
  });
}

export const linkedinProvider = defineProvider({
  id: "linkedin",
  name: "LinkedIn",
  icon: "linkedin",
  guide: {
    summary: "Posts to your own profile through your LinkedIn app with the free Share on LinkedIn product.",
    portalUrl: "https://www.linkedin.com/developers/apps",
    docsUrl: "https://learn.microsoft.com/en-us/linkedin/consumer/integrations/self-serve/share-on-linkedin",
    estimatedMinutes: 10,
    steps: [
      {
        title: "Create a LinkedIn app",
        body: "Open **LinkedIn Developers › Create app**. LinkedIn asks for a Company Page: pick yours, or create a simple one. The app only posts to *your own* profile.",
        link: { label: "Create a LinkedIn app", url: "https://www.linkedin.com/developers/apps/new" },
      },
      {
        title: "Add the products",
        body: "On the app's **Products** tab, request **Share on LinkedIn** and **Sign In with LinkedIn using OpenID Connect**. Both are approved at once.",
      },
      {
        title: "Add the redirect URL",
        body: "On the **Auth** tab, under **OAuth 2.0 settings**, add this **Authorized redirect URL**.",
        copy: "callbackUrl",
      },
      {
        title: "Copy the keys",
        body: "On the same **Auth** tab, copy the **Client ID** and the **Primary Client Secret** into the form below.",
      },
    ],
    testModeNotes: ["LinkedIn logins last about 60 days and most apps can't renew them: Fanout warns you a week before, and you reconnect in one click."],
  },
  appFields: [
    { key: "clientId", label: "Client ID", help: "On the app's Auth tab.", pattern: "^[A-Za-z0-9]{8,}$" },
    { key: "clientSecret", label: "Primary Client Secret", help: "On the app's Auth tab.", isSecret: true },
  ],
  connect: {
    kind: "oauth",
    scopes: SCOPES,
    pkce: "none",
    buildAuthorizeUrl({ app, redirectUri, state }) {
      const url = new URL("https://www.linkedin.com/oauth/v2/authorization");
      url.search = new URLSearchParams({ response_type: "code", client_id: app.clientId ?? "", redirect_uri: redirectUri, state, scope: SCOPES.join(" ") }).toString();
      return url.toString();
    },
    async exchangeCode({ app, redirectUri, code, fetch }) {
      const tokens = await requestTokens(fetch, app, { grant_type: "authorization_code", code, redirect_uri: redirectUri }, "LinkedIn sign-in failed", null);
      const { data: me } = await callLinkedIn(fetch, `${API}/v2/userinfo`, { headers: { authorization: `Bearer ${tokens.accessToken}` } }, "LinkedIn profile lookup");
      if (typeof me.sub !== "string") throw new ProviderError("LinkedIn didn't say which member signed in. Try again.", { isRetryable: true });
      const name = typeof me.name === "string" ? me.name : [me.given_name, me.family_name].filter((part) => typeof part === "string").join(" ");
      return [{ platformUserId: me.sub, username: null, displayName: name || null, avatarUrl: typeof me.picture === "string" ? me.picture : null, tokens, meta: {} }];
    },
  },
  // Only approved partner apps get refresh tokens; others reconnect when the 60-day login ends.
  tokenRefresh: {
    refreshAheadMs: 7 * 86_400_000,
    isRenewedInBackground: false,
    canRefresh: (tokens) => tokens.refreshToken !== null,
    refreshTokens: (ctx) =>
      requestTokens(ctx.fetch, ctx.app, { grant_type: "refresh_token", refresh_token: ctx.account.tokens.refreshToken ?? "" }, "LinkedIn login renewal failed", ctx.account.tokens),
  },
  content: {
    maxChars: MAX_CHARS,
    charCount: "graphemes",
    needsMedia: false,
    images: { maxCount: MAX_IMAGE_COUNT, types: ["image/jpeg", "image/png", "image/gif"] },
    videos: { maxCount: 1, types: ["video/mp4"], maxBytes: MAX_VIDEO_BYTES, maxDurationMs: MAX_VIDEO_DURATION_MS },
    allowsMixedMedia: false,
  },
  rateLimits: [
    { scope: "account", action: "post", limit: 150, windowMs: 86_400_000, window: { kind: "fixed", resetsAt: "utc_midnight" }, source: RATE_LIMITS_SOURCE },
    { scope: "app", action: "post", limit: 100_000, windowMs: 86_400_000, window: { kind: "fixed", resetsAt: "utc_midnight" }, source: RATE_LIMITS_SOURCE },
  ],
  options: z.object({}),
  validatePost(post) {
    const video = post.media.find((m) => m.kind === "video");
    if (!video) return [];
    const problems: string[] = [];
    if (video.sizeBytes < MIN_VIDEO_BYTES) problems.push("LinkedIn needs a video of at least 75 KB.");
    if (video.durationMs !== null && video.durationMs < MIN_VIDEO_DURATION_MS) problems.push("LinkedIn needs a video of at least 3 seconds.");
    return problems;
  },
  async publish(ctx, input): Promise<StepResult> {
    const state = { imageUrns: [], video: null, ...input.state } as LinkedInState;
    const owner = `urn:li:person:${ctx.account.platformUserId}`;
    const images = input.media.filter((m) => m.kind === "image");
    const video = input.media.find((m) => m.kind === "video");

    let content: JsonObject | null = null;
    if (video) {
      const progress = await continueVideoUpload(ctx, owner, video, state.video);
      if ("afterMs" in progress) return { kind: "wait", afterMs: progress.afterMs, state: { ...state, video: progress.upload }, spent: {} };
      content = { media: { id: progress.urn } };
    } else if (images.length > 0) {
      const urns = [...state.imageUrns];
      for (const image of images.slice(urns.length, urns.length + IMAGES_PER_STEP)) urns.push(await uploadImage(ctx, owner, image));
      if (urns.length < images.length) return { kind: "wait", afterMs: 1000, state: { ...state, imageUrns: urns }, spent: {} };
      content = urns.length === 1 ? { media: { id: urns[0]! } } : { multiImage: { images: urns.map((id) => ({ id })) } };
    }

    const urn = await createPost(ctx, {
      author: owner,
      commentary: escapeCommentary(input.text),
      visibility: "PUBLIC",
      distribution: { feedDistribution: "MAIN_FEED", targetEntities: [], thirdPartyDistributionChannels: [] },
      ...(content ? { content } : {}),
      lifecycleState: "PUBLISHED",
      isReshareDisabledByAuthor: false,
    });
    return { kind: "done", platformPostId: urn, url: `https://www.linkedin.com/feed/update/${urn}`, spent: {} };
  },
});

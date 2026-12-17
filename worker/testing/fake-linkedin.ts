// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/** A fake LinkedIn: the login, image and video uploads (4 MB pre-signed parts), and posts. */
import type { Routes } from "./provider-contract";

export const LINKEDIN_API = "https://api.linkedin.com";
export const LINKEDIN_CREATE_POST = `POST ${LINKEDIN_API}/rest/posts`;
/** Where video parts go; pre-signed, so no login. */
export const LINKEDIN_PART_UPLOAD = "PUT https://www.linkedin.com/dms-uploads/*";
export const LINKEDIN_MEMBER_ID = "yrZCpj2Z12";
const PART_BYTES = 4 * 1024 * 1024;

/** The fake LinkedIn: its routes and the posts it holds. */
export interface FakeLinkedIn {
  routes: Routes;
  posts: { urn: string; body: Record<string, unknown> }[];
  reset(): void;
}

export function createFakeLinkedIn(): FakeLinkedIn {
  let imageCount = 0;
  const fake: FakeLinkedIn = {
    routes: {},
    posts: [],
    reset: () => {
      fake.posts.length = 0;
      imageCount = 0;
    },
  };
  fake.routes = {
    "POST https://www.linkedin.com/oauth/v2/accessToken": async (request) => {
      const params = new URLSearchParams(await request.text());
      if (!params.get("client_secret")) return Response.json({ error: "invalid_client" }, { status: 401 });
      if (params.get("refresh_token") === "revoked") return Response.json({ error: "invalid_grant", error_description: "The token has been revoked" }, { status: 400 });
      return Response.json({ access_token: "li-access", expires_in: 5_184_000, refresh_token: "li-refresh", refresh_token_expires_in: 31_536_000, scope: "openid,profile,w_member_social" });
    },
    [`GET ${LINKEDIN_API}/v2/userinfo`]: () => Response.json({ sub: LINKEDIN_MEMBER_ID, name: "Ana Rye", picture: "https://media.licdn.com/a.jpg" }),
    [`POST ${LINKEDIN_API}/rest/images`]: () => {
      imageCount++;
      return Response.json({ value: { uploadUrl: `https://www.linkedin.com/dms-uploads/image-${imageCount}`, image: `urn:li:image:C4D${imageCount}` } });
    },
    [`POST ${LINKEDIN_API}/rest/videos`]: async (request) => {
      if (new URL(request.url).searchParams.get("action") === "finalizeUpload") return new Response(null, { status: 200 });
      const { initializeUploadRequest } = (await request.json()) as { initializeUploadRequest: { fileSizeBytes: number } };
      const size = initializeUploadRequest.fileSizeBytes;
      const uploadInstructions = Array.from({ length: Math.ceil(size / PART_BYTES) }, (_, index) => ({
        uploadUrl: `https://www.linkedin.com/dms-uploads/video-part-${index}`,
        firstByte: index * PART_BYTES,
        lastByte: Math.min(size, (index + 1) * PART_BYTES) - 1,
      }));
      return Response.json({ value: { video: "urn:li:video:C5F10", uploadToken: "", uploadInstructions } });
    },
    [LINKEDIN_PART_UPLOAD]: (request) => new Response(null, { status: 201, headers: { etag: `/etag-${new URL(request.url).pathname.split("/").at(-1)}` } }),
    [`GET ${LINKEDIN_API}/rest/videos/*`]: () => Response.json({ status: "AVAILABLE" }),
    [LINKEDIN_CREATE_POST]: async (request) => {
      const urn = `urn:li:share:7${String(fake.posts.length + 1).padStart(18, "0")}`;
      fake.posts.push({ urn, body: (await request.json()) as Record<string, unknown> });
      return new Response(null, { status: 201, headers: { "x-restli-id": urn } });
    },
  };
  return fake;
}

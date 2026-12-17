// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/** A fake Bluesky for Worker-level tests: logins, profiles and posts, with a log of created posts. */
import type { FakeHandler, FakeNetwork } from "./fake-network";

/** The Bluesky server the fakes answer for. */
export const BLUESKY_PDS = "https://bsky.social";
/** The route that creates a post. */
export const BLUESKY_CREATE_RECORD = `POST ${BLUESKY_PDS}/xrpc/com.atproto.repo.createRecord`;
/** The app password every fake account accepts. */
export const BLUESKY_APP_PASSWORD = "good-app-password";

/** A post the fake Bluesky accepted. */
export interface CreatedBlueskyPost {
  repo: string;
  rkey: string;
  text: string;
}

/** A JWT with an `exp` an hour ahead, so the Provider doesn't renew the session. */
function createAccessJwt(): string {
  const payload = btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).replace(/=+$/, "");
  return `eyJhbGciOiJIUzI1NiJ9.${payload}.sig`;
}

/** The fake Bluesky: the posts it holds, and its normal answer to a create. */
export interface FakeBluesky {
  posts: CreatedBlueskyPost[];
  /** The normal create, for an onCreate handler that lets a request through. */
  create: FakeHandler;
}

/**
 * Answers Bluesky logins for any handle (its DID is `did:plc:<first part of the handle>`) and creates
 * posts, keeping each record key once as the real server does. `onCreate` can replace the answer.
 */
export function answerBluesky(network: FakeNetwork, { onCreate }: { onCreate?: FakeHandler } = {}): FakeBluesky {
  const posts: CreatedBlueskyPost[] = [];
  network.on(`POST ${BLUESKY_PDS}/xrpc/com.atproto.server.createSession`, async (request) => {
    const { identifier, password } = (await request.json()) as { identifier: string; password: string };
    if (password !== BLUESKY_APP_PASSWORD) return Response.json({ error: "AuthenticationRequired", message: "Invalid identifier or password" }, { status: 401 });
    return Response.json({ accessJwt: createAccessJwt(), refreshJwt: "r.e30.s", did: `did:plc:${identifier.split(".")[0]}`, handle: identifier });
  });
  network.on(`POST ${BLUESKY_PDS}/xrpc/com.atproto.server.refreshSession`, () => Response.json({ accessJwt: createAccessJwt(), refreshJwt: "r.e30.s" }));
  network.on(`GET ${BLUESKY_PDS}/xrpc/app.bsky.actor.getProfile`, () => Response.json({ displayName: "Someone" }));
  const create: FakeHandler = async (request) => {
    const body = (await request.json()) as { repo: string; rkey: string; record: { text: string } };
    const uri = `at://${body.repo}/app.bsky.feed.post/${body.rkey}`;
    if (posts.some((p) => p.repo === body.repo && p.rkey === body.rkey)) return Response.json({ error: "InvalidRequest", message: "Record already exists" }, { status: 400 });
    posts.push({ repo: body.repo, rkey: body.rkey, text: body.record.text });
    return Response.json({ uri, cid: "cid" });
  };
  network.on(BLUESKY_CREATE_RECORD, async (request) => (onCreate ? onCreate(request) : create(request)));
  network.on(`GET ${BLUESKY_PDS}/xrpc/com.atproto.repo.getRecord`, (request) => {
    const query = new URL(request.url).searchParams;
    const found = posts.find((p) => p.repo === query.get("repo") && p.rkey === query.get("rkey"));
    return found ? Response.json({ uri: `at://${found.repo}/app.bsky.feed.post/${found.rkey}` }) : Response.json({ error: "RecordNotFound" }, { status: 400 });
  });
  return { posts, create };
}

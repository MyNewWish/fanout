// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/**
 * Signed, expiring links to media and thumbnails. Networks that fetch media themselves (Instagram,
 * Threads, Facebook) get one; nothing else can read the files.
 */
import type { MediaId } from "../../shared/domain";
import { signText, verifySignature } from "../crypto";

/** How long a link works; long enough for a network that processes slowly. */
const LINK_LIFETIME_MS = 24 * 3_600_000;

/** What a link opens: the file itself or its thumbnail. */
export const MEDIA_LINK_PURPOSES = ["media", "thumbnail"] as const;
/** What a link opens. */
export type MediaLinkPurpose = (typeof MEDIA_LINK_PURPOSES)[number];

function buildPath(mediaId: MediaId, purpose: MediaLinkPurpose): string {
  return purpose === "media" ? `/media/${mediaId}` : `/media/${mediaId}/thumbnail`;
}

/** A signed link that works for a day. */
export async function createMediaLink(secret: string, origin: string, mediaId: MediaId, purpose: MediaLinkPurpose, now = Date.now()): Promise<string> {
  const expiresAt = now + LINK_LIFETIME_MS;
  const signature = await signText(secret, `${purpose}-link`, `${mediaId}.${expiresAt}`);
  return `${origin}${buildPath(mediaId, purpose)}?exp=${expiresAt}&sig=${signature}`;
}

/** Whether a link is genuine and unexpired. */
export async function isMediaLinkValid(secret: string, mediaId: MediaId, purpose: MediaLinkPurpose, url: URL, now = Date.now()): Promise<boolean> {
  const expiresAt = Number(url.searchParams.get("exp"));
  const signature = url.searchParams.get("sig");
  if (!signature || !Number.isFinite(expiresAt) || expiresAt < now) return false;
  return verifySignature(secret, `${purpose}-link`, `${mediaId}.${expiresAt}`, signature).catch(() => false);
}

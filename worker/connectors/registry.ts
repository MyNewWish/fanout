// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/** The only place that lists Connectors. Adding a network is one module plus one line here. */
import type { ConnectorId } from "../../shared/domain";
import type { AnyConnector } from "../connector";
import { blueskyConnector } from "./bluesky/bluesky";
import { facebookConnector } from "./facebook/facebook";
import { facebookBusinessConnector } from "./facebook/facebook-business";
import { instagramConnector } from "./instagram/instagram";
import { instagramFacebookConnector } from "./instagram/instagram-facebook";
import { linkedinConnector } from "./linkedin/linkedin";
import { linkedinPagesConnector } from "./linkedin/linkedin-pages";
import { threadsConnector } from "./threads/threads";
import { tiktokConnector } from "./tiktok/tiktok";
import { xConnector } from "./x/x";

/** Every Connector, in the order the dashboard shows them. */
export const CONNECTORS: readonly AnyConnector[] = [blueskyConnector as unknown as AnyConnector, xConnector as unknown as AnyConnector, linkedinConnector as unknown as AnyConnector, linkedinPagesConnector as unknown as AnyConnector, threadsConnector as unknown as AnyConnector, instagramConnector as unknown as AnyConnector, instagramFacebookConnector as unknown as AnyConnector, facebookConnector as unknown as AnyConnector, facebookBusinessConnector as unknown as AnyConnector, tiktokConnector as unknown as AnyConnector];

/** The Connector with this id, or null. */
export function findConnector(id: ConnectorId): AnyConnector | null {
  return CONNECTORS.find((connector) => connector.id === id) ?? null;
}

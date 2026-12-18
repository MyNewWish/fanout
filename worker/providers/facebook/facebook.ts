// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/** Facebook Pages: the Pages a person manages, connected through their own Meta app. */
import { createFacebookPageProvider } from "./facebook-pages";

// business_management: without it, Meta leaves Pages owned by a Business portfolio out of the Page list.
const SCOPES = ["pages_show_list", "pages_manage_posts", "pages_read_engagement", "business_management"];

/** The Facebook Pages Provider. */
export const facebookProvider = createFacebookPageProvider({
  id: "facebook",
  name: "Facebook Pages",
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
  scopes: SCOPES,
  noPagesMessage: "Facebook found no Pages. Make sure you manage a Page and chose it when signing in, and that your Meta app has the business_management permission.",
});

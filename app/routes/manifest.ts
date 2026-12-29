import { getLocale } from "~/middleware/i18next";
import {
  BACKGROUND_COLOR,
  siteIdForHost,
  SITES,
  THEME_COLOR,
} from "~/site/site-config";
import type { Route } from "./+types/manifest";

/**
 * Web app manifest for the site and language of the request. Installing from
 * gef.bedrock.engineer gives the GEF viewer's name, from bro.* the BRO one.
 */
export function loader({ request, context }: Route.LoaderArgs) {
  const site = SITES[siteIdForHost(new URL(request.url).hostname)];
  const locale = getLocale(context) === "en" ? "en" : "nl";
  const copy = site.copy[locale];

  const manifest = {
    id: "/",
    name: copy.siteName,
    short_name: copy.shortName,
    description: copy.description,
    start_url: "/",
    display: "standalone",
    background_color: BACKGROUND_COLOR,
    theme_color: THEME_COLOR,
    lang: locale === "nl" ? "nl-NL" : "en-US",
    categories: ["utilities", "productivity", "business"],
    icons: [
      {
        src: "/favicon-192x192.png",
        type: "image/png",
        sizes: "192x192",
        purpose: "any maskable",
      },
      {
        src: "/favicon-512x512.png",
        type: "image/png",
        sizes: "512x512",
        purpose: "any maskable",
      },
    ],
    // Opening a file with the installed app hands it to the launch queue
    // consumer in components/app.tsx.
    file_handlers: [
      {
        action: "/",
        accept: {
          "application/xml": [".xml"],
          "application/octet-stream": [".gef"],
        },
      },
    ],
  };

  return Response.json(manifest, {
    headers: {
      "Content-Type": "application/manifest+json",
      "Cache-Control": "public, max-age=3600",
      Vary: "Cookie, Accept-Language",
    },
  });
}

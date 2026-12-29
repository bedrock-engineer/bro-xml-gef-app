import { type Locale, type SiteConfig, SITES } from "./site-config";

interface RootMatch {
  loaderData?: unknown;
}

/**
 * Site and locale for a route's `meta` function, from the root loader (the
 * first match). Falls back to the BRO site in Dutch when the root loader
 * has no data, as in an error response.
 */
export function siteAndLocale(matches: ReadonlyArray<RootMatch | undefined>): {
  site: SiteConfig;
  locale: Locale;
} {
  const data = matches[0]?.loaderData as
    { siteId?: keyof typeof SITES; locale?: string } | undefined;
  return {
    site: SITES[data?.siteId ?? "bro"],
    locale: data?.locale === "en" ? "en" : "nl",
  };
}

/**
 * Canonical, language alternates, Open Graph and Twitter tags for a page.
 * `path` is the page's path on the site, starting with a slash.
 */
export function socialMeta({
  site,
  locale,
  title,
  description,
  path,
}: {
  site: SiteConfig;
  locale: Locale;
  title: string;
  description: string;
  path: string;
}) {
  const metadata = site.copy[locale];
  const url = `${site.origin}${path}`;
  const ogImage = `${site.origin}${site.ogImage}`;
  const ogLocale = locale === "nl" ? "nl_NL" : "en_US";
  const altLocale = locale === "nl" ? "en_US" : "nl_NL";

  return [
    { title },
    { name: "description", content: description },
    { name: "robots", content: "index, follow" },
    { name: "application-name", content: metadata.siteName },
    { tagName: "link", rel: "canonical", href: url },
    // Language alternates
    { tagName: "link", rel: "alternate", hrefLang: "nl", href: url },
    { tagName: "link", rel: "alternate", hrefLang: "en", href: url },
    { tagName: "link", rel: "alternate", hrefLang: "x-default", href: url },
    // Open Graph
    { property: "og:site_name", content: metadata.siteName },
    { property: "og:url", content: url },
    { property: "og:type", content: "website" },
    { property: "og:title", content: title },
    { property: "og:description", content: description },
    { property: "og:locale", content: ogLocale },
    { property: "og:locale:alternate", content: altLocale },
    { property: "og:image:type", content: "image/png" },
    { property: "og:image", content: ogImage },
    { property: "og:image:width", content: "1200" },
    { property: "og:image:height", content: "630" },
    { property: "og:image:alt", content: metadata.imageAlt },
    // Twitter
    { name: "twitter:card", content: "summary_large_image" },
    { property: "twitter:domain", content: new URL(site.origin).hostname },
    { property: "twitter:url", content: url },
    { name: "twitter:title", content: title },
    { name: "twitter:description", content: description },
    { name: "twitter:creator", content: "@Mega_Jules" },
    { name: "twitter:image", content: ogImage },
    { name: "twitter:image:alt", content: metadata.imageAlt },
  ];
}

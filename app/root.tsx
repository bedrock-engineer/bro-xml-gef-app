import * as Sentry from "@sentry/react-router/cloudflare";
import { useEffect, useRef, useState } from "react";
import { I18nProvider } from "react-aria-components";
import { useTranslation } from "react-i18next";
import {
  data,
  isRouteErrorResponse,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  useRouteLoaderData,
} from "react-router";
import {
  getLocale,
  i18nextMiddleware,
  localeCookie,
} from "~/middleware/i18next";
import { CookieBanner } from "~/components/cookie-banner";
import { posthogMiddleware } from "~/middleware/posthog";
import {
  type Locale,
  type SiteConfig,
  siteIdForHost,
  SITES,
  THEME_COLOR,
} from "~/site/site-config";
import { useNonce } from "~/util/nonce";
import type { Route } from "./+types/root";
import "./app.css";
// Body text and headings, so the first paint doesn't wait for the CSS to
// discover them
import plexSans400 from "@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-400-normal.woff2?url";
import plexCondensed400 from "@fontsource/ibm-plex-sans-condensed/files/ibm-plex-sans-condensed-latin-400-normal.woff2?url";

export const middleware = [posthogMiddleware, i18nextMiddleware];

export async function loader({ request, context }: Route.LoaderArgs) {
  // Detection only yields a supported language; this narrows the type
  const locale: Locale = getLocale(context) === "en" ? "en" : "nl";
  const siteId = siteIdForHost(new URL(request.url).hostname);
  return data(
    { locale, siteId },
    { headers: { "Set-Cookie": await localeCookie.serialize(locale) } },
  );
}

export const links: Route.LinksFunction = () => {
  const fontPreload = {
    rel: "preload",
    as: "font",
    type: "font/woff2",
    crossOrigin: "anonymous",
  } as const;
  return [
    { ...fontPreload, href: plexSans400 },
    { ...fontPreload, href: plexCondensed400 },
    { rel: "icon", href: "/favicon.ico", sizes: "32x32" },
    { rel: "icon", href: "/favicon-512x512.png", sizes: "512x512" },
    { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
    { rel: "apple-touch-icon", href: "/favicon-180x180.png" },
    // Per site and language; served by routes/manifest.ts
    { rel: "manifest", href: "/manifest.webmanifest" },
  ];
};

export function Layout({ children }: { children: React.ReactNode }) {
  const { i18n } = useTranslation();
  // Layout gets no loaderData prop; it is also rendered for errors, when
  // the root loader may not have run.
  const loaderData = useRouteLoaderData<typeof loader>("root");
  const locale = loaderData?.locale ?? i18n.language;
  const site = SITES[loaderData?.siteId ?? "bro"];
  const nonce = useNonce();

  return (
    <html lang={locale}>
      <head>
        {process.env.NODE_ENV === "production" && (
          <script
            id="counterscale-script"
            data-site-id={site.counterscaleId}
            src="https://counterscale.bedrock-engineer.workers.dev/tracker.js"
            defer
          ></script>
        )}
        <meta charSet="utf-8" />
        <meta name="author" content="Jules Blom @ Bedrock.engineer" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="format-detection" content="telephone=no" />
        <meta name="theme-color" content={THEME_COLOR} />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta
          name="apple-mobile-web-app-status-bar-style"
          content="black-translucent"
        />
        {/* Title, description and social tags come from each route's meta */}
        <Meta />
        <Links />
        <script
          type="application/ld+json"
          nonce={nonce}
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd(site)) }}
        />
      </head>
      <body>
        {children}
        <ScrollRestoration nonce={nonce} />
        <Scripts nonce={nonce} />
      </body>
    </html>
  );
}

/** schema.org description of the app, for search engines */
function jsonLd(site: SiteConfig) {
  return {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: site.copy.en.siteName,
    url: site.origin,
    description: site.copy.en.description,
    applicationCategory: "UtilityApplication",
    operatingSystem: "Any",
    browserRequirements: "Requires JavaScript",
    inLanguage: ["nl-NL", "en-US"],
    audience: {
      "@type": "ProfessionalAudience",
      audienceType: "Geotechnical Engineers",
    },
    featureList: site.featureList,
    offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" },
    keywords: site.keywords,
    creator: {
      "@type": "Organization",
      name: "Bedrock.engineer",
      url: "https://bedrock.engineer",
    },
  };
}

export default function App({ loaderData: { locale } }: Route.ComponentProps) {
  const { i18n } = useTranslation();

  useEffect(
    function syncLanguage() {
      if (i18n.language !== locale) {
        void i18n.changeLanguage(locale);
      }
    },
    [locale, i18n],
  );

  return (
    <I18nProvider locale={i18n.language}>
      <Outlet />
      <CookieBanner />
    </I18nProvider>
  );
}

function ErrorFeedbackButton() {
  const { t } = useTranslation();
  const buttonRef = useRef<HTMLButtonElement>(null);
  // Hidden until Sentry's feedback integration is attached (client-side,
  // production only), so SSR and non-Sentry builds render no dead button.
  const [attached, setAttached] = useState(false);

  useEffect(
    function attachFeedbackForm() {
      const feedback = Sentry.getFeedback();
      if (!feedback || !buttonRef.current) {
        return;
      }
      const unsubscribe = feedback.attachTo(buttonRef.current, {
        formTitle: t("errorFeedbackFormTitle"),
        nameLabel: t("errorFeedbackNameLabel"),
        namePlaceholder: t("errorFeedbackNamePlaceholder"),
        emailLabel: t("errorFeedbackEmailLabel"),
        emailPlaceholder: t("errorFeedbackEmailPlaceholder"),
        messageLabel: t("errorFeedbackMessageLabel"),
        messagePlaceholder: t("errorFeedbackMessagePlaceholder"),
        submitButtonLabel: t("errorFeedbackSubmitButtonLabel"),
        cancelButtonLabel: t("errorFeedbackCancelButtonLabel"),
        confirmButtonLabel: t("errorFeedbackConfirmButtonLabel"),
        successMessageText: t("errorFeedbackSuccessMessageText"),
        isRequiredLabel: t("errorFeedbackIsRequiredLabel"),
        addScreenshotButtonLabel: t("errorFeedbackAddScreenshotButtonLabel"),
        removeScreenshotButtonLabel: t(
          "errorFeedbackRemoveScreenshotButtonLabel",
        ),
      });
      setAttached(true);
      return unsubscribe;
    },
    [t],
  );

  return (
    <button
      ref={buttonRef}
      type="button"
      hidden={!attached}
      className="cta-button-secondary mbs-4"
    >
      {t("reportProblem")}
    </button>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  let message = "Error";
  let details = "An unexpected error occurred.";
  let stack: string | undefined;

  const isNotFound = isRouteErrorResponse(error) && error.status === 404;

  if (isRouteErrorResponse(error)) {
    message = error.status === 404 ? "404" : "Error";
    details =
      error.status === 404
        ? "The requested page could not be found."
        : error.statusText || details;
  } else if (import.meta.env.DEV && error && error instanceof Error) {
    details = error.message;
    stack = error.stack;
  }

  return (
    <main className="pbs-16 p-4 container mx-auto">
      <h1 className="heading-3">{message}</h1>
      <p>{details}</p>
      {!isNotFound && <ErrorFeedbackButton />}
      {stack && (
        <pre className="w-full p-4 overflow-x-auto">
          <code>{stack}</code>
        </pre>
      )}
    </main>
  );
}

import { Button } from "react-aria-components";
import { useTranslation } from "react-i18next";
import { Link, NavLink, useFetcher } from "react-router";
import type { Locale } from "~/site/site-config";
import { useLocale, useSite } from "~/site/use-site";

interface SiteHeaderProps {
  /**
   * On the home page the app title is the page's h1 and not a link. Other
   * pages have their own h1, so there the title is a link home.
   */
  isHome?: boolean;
}

const languages: Array<{ locale: Locale; label: string }> = [
  { locale: "nl", label: "NL" },
  { locale: "en", label: "EN" },
];

/**
 * Logo, app title, page links and language switch, shared by every page.
 * Modelled on the bedrock.engineer navbar.
 */
export function SiteHeader({ isHome = false }: SiteHeaderProps) {
  const { t } = useTranslation();
  const site = useSite();
  const locale = useLocale();
  const fetcher = useFetcher();

  const appTitle = site.copy[locale].appTitle;

  return (
    <header className="sticky inset-bs-0 z-[100] border-be border-gray-4 bg-gray-1">
      <div className="mx-auto flex max-w-[1800px] items-center gap-2 px-2 py-(--space-xs)">
        <div className="flex min-w-0 me-auto items-center gap-2 font-condensed text-xl leading-tight">
          {/* The company mark goes to the company site */}
          <a
            href="https://bedrock.engineer"
            className="flex shrink-0 items-center gap-2 text-gray-12 transition-colors hover:text-green-11"
          >
            <img src="/bedrock.svg" width={24} height={24} alt="" />
            <span className="sr-only sm:not-sr-only">Bedrock.engineer</span>
          </a>
          <span aria-hidden="true" className="hidden sm:inline text-gray-7">
            /
          </span>
          {/* The app title is the home page's h1; elsewhere it leads back
              there. On the home page it is not a link to itself. */}
          {isHome ? (
            <h1 className="truncate text-gray-11">{appTitle}</h1>
          ) : (
            <Link
              to="/"
              prefetch="intent"
              className="truncate text-gray-11 transition-colors hover:text-green-11"
            >
              {appTitle}
            </Link>
          )}
        </div>

        <nav
          aria-label={t("siteNavigation")}
          className="hidden md:flex items-center gap-2"
        >
          <NavLink to="/info" prefetch="intent" className="nav-link">
            {t("info")}
          </NavLink>
        </nav>

        <div
          role="group"
          aria-label={t("language")}
          className="flex shrink-0 items-center gap-1 md:ms-4"
        >
          {languages.map((language) => (
            <Button
              key={language.locale}
              className="nav-link"
              aria-pressed={language.locale === locale}
              onPress={() => {
                if (language.locale === locale) {
                  return;
                }
                fetcher
                  .submit(
                    { locale: language.locale },
                    { method: "post", action: "/set-language" },
                  )
                  .catch((error: unknown) => {
                    console.error("Language change error:", error);
                  });
              }}
            >
              <span lang={language.locale}>{language.label}</span>
            </Button>
          ))}
        </div>
      </div>
    </header>
  );
}

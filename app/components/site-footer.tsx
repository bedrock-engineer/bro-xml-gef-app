import { InfoIcon, MailIcon } from "lucide-react";
import { Suspense } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { useLocale, useSite } from "~/site/use-site";
import { GithubIcon, LinkedinIcon } from "./brand-icons";
import { InstallInstructions } from "./install-instructions";

/**
 * About, contact and links footer shared by every page. Always dark, on the
 * granite texture, like the bedrock.engineer footer.
 */
export function SiteFooter() {
  const { t } = useTranslation();
  const site = useSite();
  const locale = useLocale();

  return (
    <footer className="site-footer">
      <div className="site-footer-texture">
        <div className="site-footer-content">
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(220px,100%),1fr))] gap-(--space-xl) mbe-(--space-l)">
            <div className="space-y-3">
              <h2>{t("about")}</h2>
              <p>{site.copy[locale].description}</p>
              <p>
                {t("privacyNote")} {t("offlineNote")}{" "}
                {/* Suspends until the browser is known (it reads the UA) */}
                <Suspense fallback={null}>
                  <InstallInstructions />
                </Suspense>
              </p>
            </div>

            <div>
              <h2>{t("contact")}</h2>
              <p className="mbe-3">
                {t("needSimilarApp")} {t("contactUs")}:
              </p>
              <ul className="space-y-1">
                <li>
                  <a href="mailto:info@bedrock.engineer">
                    <MailIcon size={14} aria-hidden="true" />
                    info@bedrock.engineer
                  </a>
                </li>
                <li>
                  <a href="https://www.linkedin.com/company/bedrock-engineer/">
                    <LinkedinIcon /> LinkedIn
                  </a>
                </li>
              </ul>

              <p className="mbs-4 mbe-3">{t("feedbackOrRequests")}</p>
              <ul className="space-y-1">
                <li>
                  <a href="https://github.com/bedrock-engineer/bro-xml-app/issues">
                    <GithubIcon /> GitHub Issues
                  </a>
                </li>
                <li>
                  <a href="mailto:jules.blom@bedrock.engineer">
                    <MailIcon size={14} aria-hidden="true" />
                    jules.blom@bedrock.engineer
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <h2>{t("explore")}</h2>
              <ul className="space-y-1">
                <li>
                  <Link to="/info" prefetch="intent">
                    <InfoIcon size={14} aria-hidden="true" /> {t("info")}
                  </Link>
                </li>
                <li>
                  <a href="https://bedrock.engineer" className="font-condensed">
                    <img src="/bedrock.svg" width={16} height={16} alt="" />
                    Bedrock.engineer
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="border-bs border-(--color-footer-border) pbs-6 space-y-2 text-xs">
            <p>{t("disclaimer")}</p>
            <p>© {new Date().getFullYear()} Bedrock Technologies B.V.</p>
          </div>
        </div>
      </div>
    </footer>
  );
}

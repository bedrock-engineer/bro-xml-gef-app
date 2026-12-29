import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import type { Route } from "./+types/info";
import { PageShell } from "~/components/page-shell";
import { siteAndLocale, socialMeta } from "~/site/route-meta";
import { documentHeaders } from "~/util/cache";
import { useLocale, useSite } from "~/site/use-site";

export const meta: Route.MetaFunction = ({ matches }) => {
  const { site, locale } = siteAndLocale(matches);
  const { siteName } = site.copy[locale];
  const title = locale === "nl" ? "Over – " + siteName : "About – " + siteName;
  const description =
    locale === "nl"
      ? "Informatie over de " + siteName
      : "Information about the " + siteName;

  return socialMeta({ site, locale, title, description, path: "/info" });
};

export function headers() {
  return documentHeaders();
}

export default function InfoPage() {
  const { t } = useTranslation();
  const { siteName } = useSite().copy[useLocale()];

  return (
    <PageShell width="sections">
      <header className="section-wrapper texture-607">
        <section className="section">
          <h1 className="heading-2 mbe-(--space-s)">
            {t("infoPageTitle", { siteName })}
          </h1>
          <p className="paragraph-xl">
            {t("whatIsBroViewerDescription", { siteName })}
          </p>

          <div className="mbs-(--space-m) flex flex-wrap gap-3">
            <Link to="/" prefetch="intent" className="cta-button">
              {t("backToViewer")}
            </Link>
          </div>
        </section>
      </header>

      <div className="section-wrapper">
        <section className="section prose-column">
          <h2 className="heading-2 mbe-(--space-m)">
            {t("supportedDataTitle")}
          </h2>
          <ul className="feature-list">
            <li>
              <a
                className="link"
                href="https://basisregistratieondergrond.nl/inhoud-bro/registratieobjecten/bodem-grondonderzoek/geotechnisch-sondeeronderzoek-cpt/"
              >
                {t("featureCpt")}
              </a>
            </li>
            <li>
              <a
                className="link"
                href="https://basisregistratieondergrond.nl/inhoud-bro/registratieobjecten/bodem-grondonderzoek/booronderzoek-bhr/geotechnisch-booronderzoek-bhr-gt/"
              >
                {t("featureBhrGt")}
              </a>
            </li>
            <li>
              <a
                className="link"
                href="https://basisregistratieondergrond.nl/inhoud-bro/registratieobjecten/bodem-grondonderzoek/booronderzoek-bhr/geotechnisch-booronderzoek-bhr-gt#hb5f1738c-99a2-4abb-b7d1-07b33d853fe7"
              >
                {t("featureLab")}
              </a>
            </li>
            <li>
              <a
                className="link"
                href="https://basisregistratieondergrond.nl/inhoud-bro/registratieobjecten/bodem-grondonderzoek/booronderzoek-bhr/geologisch-booronderzoek-bhr/"
              >
                {t("featureBhrG")}
              </a>
            </li>
            <li>
              <a
                className="link"
                href="https://basisregistratieondergrond.nl/inhoud-bro/registratieobjecten/grondwatermonitoring/grondwatermonitoringput-gmw/"
              >
                {t("featureGmw")}
              </a>
            </li>
            <li>
              <a
                className="link"
                href="https://basisregistratieondergrond.nl/inhoud-bro/registratieobjecten/grondwatermonitoring/grondwaterstandonderzoek-gld/"
              >
                {t("featureGld")}
              </a>
            </li>
            <li>{t("featureGef")}</li>
          </ul>
          <p className="mbs-(--space-s) text-sm text-gray-11 italic">
            {t("otherBroTypesNote")}
          </p>

          <h3>{t("loadDataTitle")}</h3>
          <ul className="feature-list">
            <li>{t("loadDataUpload")}</li>
            <li>
              {t("loadDataBroId")}{" "}
              <Link to="/CPT000000000029" className="link font-mono">
                CPT000000000029
              </Link>
              {t("loadDataBroIdSuffix")}
            </li>
          </ul>

          <h3>{t("moreFeaturesTitle")}</h3>
          <ul className="feature-list">
            <li>{t("featureMap")}</li>
            <li>{t("featureExport")}</li>
          </ul>
        </section>
      </div>

      <div className="section-wrapper texture-232-k">
        <section className="section prose-column">
          <h2 className="heading-2 mbe-(--space-m)">{t("privacyTitle")}</h2>
          <p>{t("privacyDescription")}</p>
          <ul className="feature-list">
            <li>{t("privacyBullet1")}</li>
            <li>{t("privacyBullet3")}</li>
            <li>{t("privacyBullet4")}</li>
            <li>{t("privacyBullet2")}</li>
          </ul>
        </section>
      </div>

      <div className="section-wrapper">
        <section className="section prose-column">
          <h2 className="heading-2 mbe-(--space-m)">{t("aboutBro")}</h2>
          <p>
            <a
              target="_blank"
              rel="noopener noreferrer"
              className="link"
              href="https://basisregistratieondergrond.nl/"
            >
              {t("bro")}
            </a>{" "}
            {t("aboutBroDescription")}
          </p>

          <h3>{t("getBroXmlTitle")}</h3>
          <ul className="feature-list">
            <li>{t("getBroXmlLoket")}</li>
            <li>{t("getBroXmlDirect")}</li>
          </ul>
          <p>
            <a
              href="https://www.broloket.nl"
              target="_blank"
              rel="noopener noreferrer"
              className="link"
            >
              {t("visitBroLoket")}
            </a>
          </p>
        </section>
      </div>

      <div className="section-wrapper">
        <section className="section prose-column">
          <h2 className="heading-2 mbe-(--space-m)">{t("aboutGef")}</h2>
          <p>{t("aboutGefDescription")}</p>
          <ul className="feature-list">
            <li>
              <a
                href="https://bedrock.engineer/docs/concepts/formats/gef-cpt/"
                target="_blank"
                rel="noopener noreferrer"
                className="link"
              >
                {t("readAboutGefCpt")}
              </a>
            </li>
            <li>
              <a
                href="https://bedrock.engineer/docs/concepts/formats/gef-bore/"
                target="_blank"
                rel="noopener noreferrer"
                className="link"
              >
                {t("readAboutGefBore")}
              </a>
            </li>
          </ul>
        </section>
      </div>

      <div className="section-wrapper texture-620">
        <section className="section prose-column">
          <h2 className="heading-2 mbe-(--space-m) flex items-center gap-[0.4em]">
            <img
              src="/bedrock.svg"
              width={44}
              height={48}
              alt=""
              className="h-[1.2em] w-auto flex-none"
            />
            {t("aboutBedrock")}
          </h2>
          <p>{t("aboutBedrockDescription")}</p>
          <ul className="feature-list">
            <li>{t("customWebApps")}</li>
            <li>{t("bimCadIntegrations")}</li>
            <li>{t("pythonAutomation")}</li>
          </ul>
          <p className="mbs-(--space-m)">
            <a
              href="https://bedrock.engineer"
              target="_blank"
              rel="noopener noreferrer"
              className="cta-button-secondary"
            >
              Bedrock.engineer
            </a>
          </p>
        </section>
      </div>
    </PageShell>
  );
}

/**
 * One app, two front doors: bro.bedrock.engineer and gef.bedrock.engineer
 * serve the same app with the same capabilities (both open BRO XML and GEF
 * files). The host only picks branding and defaults: title and copy, sample
 * files, which map layers start visible, and analytics and SEO identity.
 */

/** Browser chrome colour: --green-9, as hex for the meta tag and manifest */
export const THEME_COLOR = "#627e5d";
/** --color-background as hex, for the installed app's splash screen */
export const BACKGROUND_COLOR = "#fcfefb";

export type SiteId = "bro" | "gef";
export type Locale = "nl" | "en";

interface SiteCopy {
  /** App name in the header, after the "Bedrock.engineer" wordmark */
  appTitle: string;
  /** Document title of the home page */
  title: string;
  description: string;
  /** Full name, e.g. for og:site_name and the manifest */
  siteName: string;
  /** Short name for the installed app's icon label */
  shortName: string;
  imageAlt: string;
}

export interface SiteConfig {
  id: SiteId;
  origin: string;
  /** Counterscale site id (pageview analytics) */
  counterscaleId: string;
  /** Files under public/ offered by "load sample files", in table order */
  sampleFiles: ReadonlyArray<string>;
  /** Whether the BRO registry point layers start visible on the map */
  showRegistryLayers: boolean;
  ogImage: string;
  copy: Record<Locale, SiteCopy>;
  /** Extra schema.org WebApplication fields */
  featureList: ReadonlyArray<string>;
  keywords: string;
}

const bro: SiteConfig = {
  id: "bro",
  origin: "https://bro.bedrock.engineer",
  counterscaleId: "broxml-app",
  sampleFiles: [
    "example_cpt.xml",
    "example_bhr_gt.xml",
    "example_bhr_g.xml",
    "example_gmw.xml",
    "example_gld.xml",
    "example_bhr_gt_triaxial.xml",
    "example_bhr_gt_vol_mass_density_solids.xml",
    "example_bhr_gt_max_undrained_shear_strength.xml",
  ],
  showRegistryLayers: true,
  ogImage: "/og-image.png",
  copy: {
    en: {
      appTitle: "Geotechnical BRO/XML viewer",
      title:
        "BRO XML Viewer - CPT, BHR-G, BHR-GT & Boormonsteranalyses (BHR-GT-BMA) | Bedrock.engineer",
      description:
        "Free online BRO XML viewer for geotechnical engineers. View and analyze CPT, BHR-GT, geotechnical borehole sample analyses (BHR-GT-BMA), BHR-G, GMW and GLD data from the Basisregistratie Ondergrond, and GEF files (CPTs, boreholes and dissipation tests). Works directly in your browser.",
      siteName: "Bedrock.engineer Geotechnical BRO/XML viewer",
      shortName: "BRO/XML viewer",
      imageAlt:
        "Bedrock.engineer Geotechnical BRO/XML viewer - Geotechnical data visualization",
    },
    nl: {
      appTitle: "Geotechniek BRO/XML viewer",
      title:
        "BRO XML Viewer - Sonderingen (CPT), Boringen (BHR-GT, BHR-G) & Boormonsteranalyses (BHR-GT-BMA) | Bedrock.engineer",
      description:
        "Gratis online BRO XML viewer voor geotechnisch ingenieurs. Bekijk en analyseer CPT, BHR-GT, geotechnische boormonsteranalyses (BHR-GT-BMA), BHR-G, GMW en GLD gegevens van de Basisregistratie Ondergrond, en GEF-bestanden (sonderingen, boringen en dissipatieproeven). Werkt direct in je browser zonder installatie.",
      siteName: "Bedrock.engineer geotechniek BRO/XML viewer",
      shortName: "BRO/XML viewer",
      imageAlt:
        "Bedrock.engineer geotechniek BRO/XML viewer - Geotechnische data visualisatie",
    },
  },
  featureList: [
    "View BRO/XML CPT files",
    "View BRO/XML BHR-GT files (geotechnical boreholes)",
    "View BRO/XML BHR-GT-BMA data (geotechnische boormonsteranalyses / borehole sample lab analyses)",
    "View BRO/XML BHR-G files (geological boreholes)",
    "View BRO/XML GMW files (groundwater monitoring wells)",
    "View BRO/XML GLD files (groundwater level data)",
    "View GEF files (CPT, borehole, dissipation test)",
    "Load BRO objects from the map or by BRO ID",
    "CPT data visualization",
    "Bore log visualization",
    "Well schematic visualization (grondwatermonitoringput)",
    "Groundwater level time series visualization (grondwaterstandonderzoek)",
    "Laboratory analysis visualization (boormonsteranalyse)",
    "Export charts as SVG and PNG",
    "Export GEF data as CSV",
    "Export locations to GeoJSON",
    "Browser-based viewer",
  ],
  keywords:
    "BRO, Basisregistratie Ondergrond, BRO XML, sondering, CPT, grondonderzoek, boringen, BHR-GT, BHR-GT-BMA, BRO BHR-GT-BMA, boormonsteranalyse, geotechnische boormonsteranalyses, laboratoriumonderzoek, BHR-G, GMW, grondwatermonitoringput, GLD, grondwaterstandonderzoek, grondwaterstand, geotechniek, geotechnical engineering, sondeergegevens, boorprofielen, GEF",
};

const gef: SiteConfig = {
  id: "gef",
  origin: "https://gef.bedrock.engineer",
  counterscaleId: "gef-app",
  sampleFiles: ["example_cpt.gef", "example_bore.gef", "example_diss.gef"],
  showRegistryLayers: false,
  ogImage: "/og-image-gef.png",
  copy: {
    en: {
      appTitle: "GEF viewer",
      title:
        "GEF File Viewer - Free CPT Data Visualization Tool | Bedrock.engineer",
      description:
        "Free online GEF viewer for geotechnical engineers. View and analyze GEF CPTs, borehole logs and dissipation tests, and BRO XML registrations. Works directly in your browser.",
      siteName: "Bedrock.engineer GEF Viewer",
      shortName: "GEF Viewer",
      imageAlt: "Bedrock.engineer GEF Viewer - Geotechnical data visualization",
    },
    nl: {
      appTitle: "GEF viewer",
      title:
        "GEF Bestand Viewer - Gratis Sondering Visualisatie | Bedrock.engineer",
      description:
        "Gratis online GEF viewer voor geotechnisch ingenieurs. Bekijk en analyseer GEF-sonderingen, boorstaten en dissipatieproeven, en BRO XML registraties. Werkt direct in je browser zonder installatie.",
      siteName: "Bedrock.engineer GEF Viewer",
      shortName: "GEF Viewer",
      imageAlt: "Bedrock.engineer GEF Viewer - Geotechnische data visualisatie",
    },
  },
  featureList: [
    "View GEF-CPT files",
    "View GEF-BORE files (borehole logs, NEN 5104)",
    "View GEF-DISS files (dissipation tests)",
    "View BRO/XML files (CPT, BHR-GT, BHR-G, GMW, GLD)",
    "CPT data visualization",
    "Bore log visualization",
    "Export data as CSV",
    "Export charts as SVG and PNG",
    "Export locations to GeoJSON",
    "Browser-based viewer",
  ],
  keywords:
    "GEF, gef bestand, gef file, sondering, CPT, boring, boorstaat, dissipatieproef, NEN 5104, grondonderzoek, BRO, DOV, geotechniek, geotechnical engineering, sondeergegevens",
};

export const SITES: Record<SiteId, SiteConfig> = { bro, gef };

/**
 * The site a host serves: gef.* is the GEF front door, everything else
 * (bro.bedrock.engineer, workers.dev previews, localhost) the BRO one.
 * In development, open gef.localhost:<port> for the GEF site.
 */
export function siteIdForHost(hostname: string): SiteId {
  return hostname.startsWith("gef.") ? "gef" : "bro";
}

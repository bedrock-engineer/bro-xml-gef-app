import { BHRG_UNITS } from "@bedrock-engineer/bro-xml-parser";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import type { HeaderItem, HeaderSection } from "~/types/header-types";
import {
  type BHRGData,
  getDescriptiveLog,
  getFinalDepth,
  getLayers,
  getLocation,
  getSurfaceLevel,
  getVerticalDatum,
} from "~/types/bro-data";
import {
  codeItem,
  describeCode,
  formatCode,
  formatCodes,
  formatIndication,
  formatQuantity,
  uniqueCodes,
} from "~/util/format";
import { formatDate, knownDate } from "~/util/format-date";
import { getLocationItems } from "~/util/location-info";
import { getRegistrationItems } from "~/util/registration-info";
import { formatKvkParty } from "~/util/bronhouders";
import { CardTitle } from "~/components/card";
import {
  BroIdRow,
  BronhouderRow,
  OperatorRow,
  CompactHeaderWrapper,
  DepthRow,
  FilenameRow,
  HeaderColumn,
  HeaderRow,
  LocationDisplay,
  QualityRegimeRow,
  ReportDateRow,
  SurfaceLevelRow,
} from "~/components/compact-header-parts";
import { HeaderSections } from "~/components/header-section";
import { CsvDownloadButton } from "~/components/csv-download-button";
import { broToCsv } from "~/util/bro-csv";

interface CompactBHRGHeaderProps {
  filename: string;
  data: BHRGData;
}

export function CompactBHRGHeader({ filename, data }: CompactBHRGHeaderProps) {
  const { t } = useTranslation();

  return (
    <CompactHeaderWrapper
      testId={data.broId}
      actions={
        <CsvDownloadButton
          filename={filename}
          fileType="BHR-G"
          getCsv={() => broToCsv(data)}
        />
      }
    >
      {/* Left column - Basic info */}
      <HeaderColumn>
        <FilenameRow filename={filename} />
        <BroIdRow broId={data.broId} />
        <QualityRegimeRow qualityRegime={data.qualityRegime} />
        <BronhouderRow kvkNumber={data.deliveryAccountableParty} />
        <OperatorRow
          kvkNumber={data.researchOperator?.chamberOfCommerceNumber}
        />
        <ReportDateRow date={data.researchReportDate} />
        <HeaderRow label={t("dataType")} value={t("geologicalBorehole")} />
      </HeaderColumn>

      {/* Right column - Location and bore info */}
      <HeaderColumn>
        <LocationDisplay location={getLocation(data)} />
        <SurfaceLevelRow
          offset={getSurfaceLevel(data)}
          datum={getVerticalDatum(data)}
        />
        <DepthRow label={t("finalBoreDepth")} depth={getFinalDepth(data)} />
        <HeaderRow
          label={t("classificationStandard")}
          value={formatCode(
            data.boreholeSampleDescription?.descriptionProcedure,
          )}
        />
      </HeaderColumn>
    </CompactHeaderWrapper>
  );
}

const BORING_UNITS = BHRG_UNITS.boring;

function getBHRGSurveyInfo(data: BHRGData, t: TFunction): Array<HeaderItem> {
  const items: Array<HeaderItem> = [];
  const boring = data.boring;
  const descriptionProcedure =
    data.boreholeSampleDescription?.descriptionProcedure;

  if (descriptionProcedure) {
    items.push(codeItem(t("descriptionProcedure"), descriptionProcedure));
  }
  items.push({
    label: t("finalBoreDepth"),
    value: formatQuantity(
      boring.finalDepthBoring,
      BORING_UNITS.finalDepthBoring,
      2,
    ),
  });
  if (boring.finalDepthSampling !== null) {
    items.push({
      label: t("finalSampleDepth"),
      value: formatQuantity(
        boring.finalDepthSampling,
        BORING_UNITS.finalDepthSampling,
        2,
      ),
    });
  }
  items.push(
    {
      label: t("rockReached"),
      value: formatIndication(boring.rockReached, t),
    },
    {
      label: t("boreholeCompleted"),
      value: formatIndication(boring.boreholeCompleted, t),
    },
    codeItem(t("stopCriterion"), boring.stopCriterion),
  );
  if (data.nitgCode) {
    items.push({ label: t("nitgCode"), value: data.nitgCode });
  }

  return items;
}

function getBHRGBoringInfo(data: BHRGData, t: TFunction): Array<HeaderItem> {
  const items: Array<HeaderItem> = [];
  const boring = data.boring;
  const boringProcedure = formatCodes(boring.boringProcedure);
  const boringTechnique = formatCodes(
    uniqueCodes(
      boring.boredInterval.map((interval) => interval.boringTechnique),
    ),
  );

  const startDate = knownDate(boring.boringStartDate);
  const endDate = knownDate(boring.boringEndDate);
  if (startDate) {
    items.push({ label: t("boringStartDate"), value: formatDate(startDate) });
  }
  if (endDate) {
    items.push({ label: t("boringEndDate"), value: formatDate(endDate) });
  }
  if (boringProcedure) {
    items.push({ label: t("boringProcedure"), value: boringProcedure });
  }
  if (boringTechnique) {
    items.push({ label: t("boringTechnique"), value: boringTechnique });
  }
  items.push({
    label: t("trajectoryExcavated"),
    value: formatIndication(boring.trajectoryExcavated, t),
  });
  if (boring.subsurfaceContaminated !== null) {
    items.push({
      label: t("subsurfaceContaminated"),
      value: formatIndication(boring.subsurfaceContaminated, t),
    });
  }
  if (boring.boringOperator?.chamberOfCommerceNumber) {
    items.push({
      label: t("boringOperator"),
      value: formatKvkParty(boring.boringOperator.chamberOfCommerceNumber),
    });
  }

  return items;
}

function getBHRGSamplingInfo(data: BHRGData, t: TFunction): Array<HeaderItem> {
  const items: Array<HeaderItem> = [];
  const boring = data.boring;
  // Sampling details are recorded per sampled interval; show the first
  // interval's, as the header summarises the borehole as a whole.
  const interval = boring.sampledInterval[0];
  const continuouslySampled = getDescriptiveLog(data)?.continuouslySampled;

  items.push(codeItem(t("samplingProcedure"), boring.samplingProcedure));
  if (interval?.samplingMethod) {
    items.push(codeItem(t("samplingMethod"), interval.samplingMethod));
  }
  if (interval?.samplingQuality) {
    items.push(codeItem(t("samplingQuality"), interval.samplingQuality));
  }
  if (continuouslySampled) {
    items.push({
      label: t("continuouslySampled"),
      value: formatIndication(continuouslySampled, t),
    });
  }

  return items;
}

function getBHRGDescriptionInfo(
  data: BHRGData,
  t: TFunction,
): Array<HeaderItem> {
  const items: Array<HeaderItem> = [];
  const description = data.boreholeSampleDescription;
  const log = getDescriptiveLog(data);

  if (log?.descriptionQuality) {
    items.push(codeItem(t("descriptionQuality"), log.descriptionQuality));
  }
  if (log?.describedSamplesQuality) {
    items.push(
      codeItem(t("describedSamplesQuality"), log.describedSamplesQuality),
    );
  }
  if (log?.descriptionLocation) {
    items.push(codeItem(t("descriptionLocation"), log.descriptionLocation));
  }
  const descriptionReportDate = knownDate(description?.descriptionReportDate);
  if (descriptionReportDate) {
    items.push({
      label: t("descriptionReportDate"),
      value: formatDate(descriptionReportDate),
    });
  }
  if (log?.describedMaterial) {
    items.push(codeItem(t("describedMaterial"), log.describedMaterial));
  }
  if (log?.sampleMoistness) {
    items.push(codeItem(t("sampleMoistness"), log.sampleMoistness));
  }
  if (description?.descriptionOperator?.chamberOfCommerceNumber) {
    items.push({
      label: t("descriptionOperator"),
      value: formatKvkParty(
        description.descriptionOperator.chamberOfCommerceNumber,
      ),
    });
  }

  return items;
}

function getBHRGSurveyContext(data: BHRGData, t: TFunction): Array<HeaderItem> {
  const items: Array<HeaderItem> = [
    codeItem(t("deliveryContext"), data.deliveryContext),
    codeItem(t("surveyPurpose"), data.surveyPurpose),
    codeItem(t("discipline"), data.discipline),
    codeItem(t("surveyProcedure"), data.surveyProcedure),
  ];
  if (data.siteCharacteristicDetermined !== null) {
    items.push({
      label: t("siteCharacteristicDetermined"),
      value: formatIndication(data.siteCharacteristicDetermined, t),
    });
  }

  return items;
}

function getBHRGSiteCharacteristics(
  data: BHRGData,
  t: TFunction,
): Array<HeaderItem> {
  const items: Array<HeaderItem> = [];
  const site = data.siteCharacteristic;
  const mud = data.fluidMudLayer;

  if (site?.soilUse) {
    items.push(codeItem(t("soilUse"), site.soilUse));
  }
  if (site?.positionOnGroundBody) {
    items.push(codeItem(t("positionOnGroundBody"), site.positionOnGroundBody));
  }
  if (site?.temporaryChange) {
    items.push(codeItem(t("temporaryChange"), site.temporaryChange));
  }
  if (site?.landscapeElement) {
    items.push(codeItem(t("landscapeElement"), site.landscapeElement));
  }
  if (site?.hydrologicalSetting) {
    items.push(codeItem(t("hydrologicalSetting"), site.hydrologicalSetting));
  }
  if (site?.currentProcess) {
    items.push(codeItem(t("currentProcess"), site.currentProcess));
  }
  if (mud?.thickness != null) {
    items.push({
      label: t("fluidMudLayerThickness"),
      value: formatQuantity(
        mud.thickness,
        BHRG_UNITS.fluidMudLayer.thickness,
        2,
      ),
    });
  }
  if (mud?.colour) {
    items.push(codeItem(t("fluidMudLayerColour"), mud.colour));
  }
  if (mud?.upperBoundaryPositioningMethod) {
    items.push(
      codeItem(
        t("fluidMudUpperBoundaryMethod"),
        mud.upperBoundaryPositioningMethod,
      ),
    );
  }
  if (mud?.lowerBoundaryPositioningMethod) {
    items.push(
      codeItem(
        t("fluidMudLowerBoundaryMethod"),
        mud.lowerBoundaryPositioningMethod,
      ),
    );
  }

  return items;
}

function getBHRGAnalysisInfo(data: BHRGData, t: TFunction): Array<HeaderItem> {
  const items: Array<HeaderItem> = [];
  const analysis = data.boreholeSampleAnalysis;

  if (!analysis) {
    return items;
  }

  items.push(
    {
      label: t("analysisReportDate"),
      value: formatDate(analysis.analysisReportDate),
    },
    codeItem(t("analysisProcedure"), analysis.analysisProcedure),
  );
  if (analysis.analysisOperator?.chamberOfCommerceNumber) {
    items.push({
      label: t("analysisOperator"),
      value: formatKvkParty(analysis.analysisOperator.chamberOfCommerceNumber),
    });
  }
  if (analysis.investigatedInterval.length > 0) {
    items.push({
      label: t("investigatedIntervals"),
      value: analysis.investigatedInterval.length,
    });
  }

  return items;
}

function getBHRGIntervalData(data: BHRGData, t: TFunction): Array<HeaderItem> {
  const items: Array<HeaderItem> = [];
  const boring = data.boring;

  if (boring.boredInterval.length > 0) {
    items.push({
      label: t("boredIntervals"),
      value: boring.boredInterval.length,
    });
  }
  if (boring.sampledInterval.length > 0) {
    items.push({
      label: t("sampledIntervals"),
      value: boring.sampledInterval.length,
    });
  }

  return items;
}

function getBHRGRegistrationInfo(
  data: BHRGData,
  t: TFunction,
): Array<HeaderItem> {
  const items: Array<HeaderItem> = getRegistrationItems(data, t);

  // BHR-G reports its history as dated events (e.g. "volledig gerapporteerd")
  for (const event of data.reportHistory.event) {
    const date = knownDate(event.date);
    if (date) {
      items.push({
        label: formatCode(event.name) ?? event.name.code,
        value: formatDate(date),
        description: describeCode(event.name),
      });
    }
  }

  return items;
}

function getBHRGLocationInfo(data: BHRGData, t: TFunction): Array<HeaderItem> {
  return getLocationItems(data, t);
}

function getBHRGLayerInfo(data: BHRGData, t: TFunction): Array<HeaderItem> {
  const layers = getLayers(data);
  const items: Array<HeaderItem> = [
    {
      label: t("numberOfLayers"),
      value: layers.length,
    },
  ];

  if (layers.length > 0) {
    const firstLayer = layers[0];
    const lastLayer = layers.at(-1);

    items.push({
      label: t("depthRange"),
      value: `${firstLayer?.upperBoundary.toFixed(2)} - ${lastLayer?.lowerBoundary.toFixed(2)} m`,
    });

    // List unique soil names (NEN5104)
    const soilNames = [
      ...new Set(
        layers
          .map((l) => formatCode(l.soil?.soilNameNEN5104))
          .filter((name) => name !== null),
      ),
    ];
    if (soilNames.length > 0) {
      items.push({
        label: t("soilTypesNEN5104"),
        value:
          soilNames.slice(0, 5).join(", ") +
          (soilNames.length > 5 ? "..." : ""),
      });
    }

    // Count anthropogenic layers
    const anthropogenicCount = layers.filter(
      (l) => l.anthropogenic === "ja",
    ).length;
    if (anthropogenicCount > 0) {
      items.push({
        label: t("anthropogenicLayers"),
        value: anthropogenicCount,
      });
    }

    // Count rooted layers
    const rootedCount = layers.filter((l) => l.rooted === "ja").length;
    if (rootedCount > 0) {
      items.push({
        label: t("rootedLayers"),
        value: rootedCount,
      });
    }
  }

  return items;
}

interface DetailedBHRGHeadersProps {
  data: BHRGData;
}

export function DetailedBHRGHeaders({ data }: DetailedBHRGHeadersProps) {
  const { t } = useTranslation();

  const sections: Array<HeaderSection> = [
    {
      id: "survey",
      title: t("boreholeInformation"),
      items: getBHRGSurveyInfo(data, t),
    },
    {
      id: "location",
      title: t("locationInformation"),
      items: getBHRGLocationInfo(data, t),
    },
    {
      id: "boring",
      title: t("boringInformation"),
      items: getBHRGBoringInfo(data, t),
    },
    {
      id: "sampling",
      title: t("samplingInformation"),
      items: getBHRGSamplingInfo(data, t),
    },
    {
      id: "description",
      title: t("descriptionInformation"),
      items: getBHRGDescriptionInfo(data, t),
    },
    {
      id: "context",
      title: t("surveyContext"),
      items: getBHRGSurveyContext(data, t),
    },
    {
      id: "site",
      title: t("siteCharacteristics"),
      items: getBHRGSiteCharacteristics(data, t),
    },
    {
      id: "analysis",
      title: t("laboratoryAnalysis"),
      items: getBHRGAnalysisInfo(data, t),
    },
    {
      id: "intervals",
      title: t("intervalData"),
      items: getBHRGIntervalData(data, t),
    },
    {
      id: "layers",
      title: t("geologicalLayerData"),
      items: getBHRGLayerInfo(data, t),
    },
    {
      id: "registration",
      title: t("registrationInformation"),
      items: getBHRGRegistrationInfo(data, t),
    },
  ].filter((section) => section.items.length > 0);

  return (
    <div className="space-y-2">
      <CardTitle>{t("technicalDetails")}</CardTitle>
      <HeaderSections sections={sections} />
    </div>
  );
}

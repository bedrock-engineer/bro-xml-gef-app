import { BHRGT_UNITS } from "@bedrock-engineer/bro-xml-parser";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { getUniqueDeterminationTypes } from "./determination-types";
import type { HeaderItem, HeaderSection } from "~/types/header-types";
import {
  type BHRGTData,
  getDescriptiveLog,
  getFinalDepth,
  getLayers,
  getLocation,
  getSurfaceLevel,
  getVerticalDatum,
} from "~/types/bro-data";
import {
  codeItem,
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
  WaterLevelRow,
} from "~/components/compact-header-parts";
import { HeaderSections } from "~/components/header-section";
import { CsvDownloadButton } from "~/components/csv-download-button";
import { broToCsv } from "~/util/bro-csv";

const BORING_UNITS = BHRGT_UNITS.boring;
const SAMPLER_UNITS = BHRGT_UNITS.boring.sampledInterval.sampler;

interface CompactBHRGTHeaderProps {
  filename: string;
  data: BHRGTData;
}

export function CompactBHRGTHeader({
  filename,
  data,
}: CompactBHRGTHeaderProps) {
  const { t } = useTranslation();

  return (
    <CompactHeaderWrapper
      testId={data.broId}
      actions={
        <CsvDownloadButton
          filename={filename}
          fileType="BHR-GT"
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
        <HeaderRow label={t("dataType")} value={t("geotechnicalBorehole")} />
      </HeaderColumn>

      {/* Right column - Location and bore info */}
      <HeaderColumn>
        <LocationDisplay location={getLocation(data)} />
        <SurfaceLevelRow
          offset={getSurfaceLevel(data)}
          datum={getVerticalDatum(data)}
        />
        <DepthRow label={t("finalBoreDepth")} depth={getFinalDepth(data)} />
        <WaterLevelRow level={data.boring.groundwaterLevel} />
        {data.boreholeSampleAnalysis && (
          <HeaderRow label={t("laboratoryAnalysis")} value={t("available")} />
        )}
      </HeaderColumn>
    </CompactHeaderWrapper>
  );
}

function getBHRGTSurveyInfo(data: BHRGTData, t: TFunction): Array<HeaderItem> {
  const items: Array<HeaderItem> = [];
  const boring = data.boring;
  const descriptionProcedure = formatCodes(
    data.boreholeSampleDescription?.descriptionProcedure,
  );

  if (descriptionProcedure) {
    items.push({
      label: t("descriptionProcedure"),
      value: descriptionProcedure,
    });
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
  if (boring.groundwaterLevel !== null) {
    items.push({
      label: t("waterLevel"),
      value: formatQuantity(
        boring.groundwaterLevel,
        BORING_UNITS.groundwaterLevel,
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

  return items;
}

function getBHRGTInfo(data: BHRGTData, t: TFunction): Array<HeaderItem> {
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

function getSamplingInfo(data: BHRGTData, t: TFunction): Array<HeaderItem> {
  const items: Array<HeaderItem> = [];
  const boring = data.boring;
  // Sampling details are recorded per sampled interval; show the first
  // interval's, as the header summarises the borehole as a whole.
  const interval = boring.sampledInterval[0];
  const sampler = boring.sampledInterval.find(
    (sampled) => sampled.sampler,
  )?.sampler;
  const continuouslySampled = getDescriptiveLog(data)?.continuouslySampled;

  if (sampler) {
    items.push(codeItem(t("samplerType"), sampler.samplerType));
  }
  items.push(codeItem(t("samplingProcedure"), boring.samplingProcedure));
  if (interval?.samplingMethod) {
    items.push(codeItem(t("samplingMethod"), interval.samplingMethod));
  }
  if (interval?.samplingQuality) {
    items.push(codeItem(t("samplingQuality"), interval.samplingQuality));
  }
  if (interval?.orientatedSampled != null) {
    items.push({
      label: t("orientatedSampled"),
      value: formatIndication(interval.orientatedSampled, t),
    });
  }
  if (continuouslySampled) {
    items.push({
      label: t("continuouslySampled"),
      value: formatIndication(continuouslySampled, t),
    });
  }

  if (!sampler) {
    return items;
  }

  if (sampler.sampleContainerDiameter !== null) {
    items.push({
      label: t("sampleContainerDiameter"),
      value: formatQuantity(
        sampler.sampleContainerDiameter,
        SAMPLER_UNITS.sampleContainerDiameter,
      ),
    });
  }
  if (sampler.sampleContainerLength !== null) {
    items.push({
      label: t("sampleContainerLength"),
      value: formatQuantity(
        sampler.sampleContainerLength,
        SAMPLER_UNITS.sampleContainerLength,
      ),
    });
  }
  if (sampler.pistonPresent !== null) {
    items.push({
      label: t("pistonPresent"),
      value: formatIndication(sampler.pistonPresent, t),
    });
  }
  if (sampler.coreCatcherPresent !== null) {
    items.push({
      label: t("coreCatcherPresent"),
      value: formatIndication(sampler.coreCatcherPresent, t),
    });
  }
  if (sampler.stockingUsed !== null) {
    items.push({
      label: t("stockingUsed"),
      value: formatIndication(sampler.stockingUsed, t),
    });
  }
  if (sampler.lubricationFluidUsed !== null) {
    items.push({
      label: t("lubricationFluidUsed"),
      value: formatIndication(sampler.lubricationFluidUsed, t),
    });
  }
  if (sampler.rightAngledCuttingShoe !== null) {
    items.push({
      label: t("rightAngledCuttingShoe"),
      value: formatIndication(sampler.rightAngledCuttingShoe, t),
    });
  }
  if (sampler.cuttingShoeInsideDiameter !== null) {
    items.push({
      label: t("cuttingShoeInsideDiameter"),
      value: formatQuantity(
        sampler.cuttingShoeInsideDiameter,
        SAMPLER_UNITS.cuttingShoeInsideDiameter,
      ),
    });
  }
  if (sampler.cuttingShoeOutsideDiameter !== null) {
    items.push({
      label: t("cuttingShoeOutsideDiameter"),
      value: formatQuantity(
        sampler.cuttingShoeOutsideDiameter,
        SAMPLER_UNITS.cuttingShoeOutsideDiameter,
      ),
    });
  }
  if (sampler.taperAngle !== null) {
    items.push({
      label: t("taperAngle"),
      value: formatQuantity(sampler.taperAngle, SAMPLER_UNITS.taperAngle),
    });
  }

  return items;
}

function getDescriptionInfo(data: BHRGTData, t: TFunction): Array<HeaderItem> {
  const items: Array<HeaderItem> = [];
  const description = data.boreholeSampleDescription;
  const log = getDescriptiveLog(data);

  if (log?.descriptionQuality) {
    items.push(codeItem(t("descriptionQuality"), log.descriptionQuality));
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
  if (log?.boreholeLogChecked != null) {
    items.push({
      label: t("boreholeLogChecked"),
      value: formatIndication(log.boreholeLogChecked, t),
    });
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

function getSurveyContext(data: BHRGTData, t: TFunction): Array<HeaderItem> {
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

function getSiteCharacteristics(
  data: BHRGTData,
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
  if (mud?.thickness != null) {
    items.push({
      label: t("fluidMudLayerThickness"),
      value: formatQuantity(
        mud.thickness,
        BHRGT_UNITS.fluidMudLayer.thickness,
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

function getIntervalData(data: BHRGTData, t: TFunction): Array<HeaderItem> {
  const items: Array<HeaderItem> = [];
  const boring = data.boring;
  const notDescribed = getDescriptiveLog(data)?.notDescribedInterval ?? [];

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
  if (boring.completedInterval.length > 0) {
    items.push({
      label: t("completedIntervals"),
      value: boring.completedInterval.length,
    });
  }
  if (notDescribed.length > 0) {
    items.push({
      label: t("notDescribedIntervals"),
      value: notDescribed.length,
    });
  }

  return items;
}

function getRegistrationInfo(data: BHRGTData, t: TFunction): Array<HeaderItem> {
  const items: Array<HeaderItem> = getRegistrationItems(data, t);

  const reportStartDate = knownDate(data.reportHistory.reportStartDate);
  const reportEndDate = knownDate(data.reportHistory.reportEndDate);
  if (reportStartDate) {
    items.push({
      label: t("reportStartDate"),
      value: formatDate(reportStartDate),
    });
  }
  if (reportEndDate) {
    items.push({ label: t("reportEndDate"), value: formatDate(reportEndDate) });
  }

  return items;
}

function getBHRGTLayerInfo(data: BHRGTData, t: TFunction): Array<HeaderItem> {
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

    // List unique soil names
    const soilNames = [
      ...new Set(
        layers
          .map((l) => formatCode(l.soil?.geotechnicalSoilName))
          .filter((name) => name !== null),
      ),
    ];
    if (soilNames.length > 0) {
      items.push({
        label: t("soilTypes"),
        value:
          soilNames.slice(0, 5).join(", ") +
          (soilNames.length > 5 ? "..." : ""),
      });
    }
  }

  return items;
}

function getBHRGTAnalysisInfo(
  data: BHRGTData,
  t: TFunction,
): Array<HeaderItem> {
  const items: Array<HeaderItem> = [];

  if (!data.boreholeSampleAnalysis) {
    return items;
  }

  const analysis = data.boreholeSampleAnalysis;

  if (analysis.analysisReportDate) {
    items.push({
      label: t("analysisReportDate"),
      value: formatDate(analysis.analysisReportDate),
    });
  }

  items.push(codeItem(t("analysisProcedure"), analysis.analysisProcedure));

  if (analysis.analysisOperator?.chamberOfCommerceNumber) {
    items.push({
      label: t("analysisOperator"),
      value: formatKvkParty(analysis.analysisOperator.chamberOfCommerceNumber),
    });
  }

  items.push({
    label: t("investigatedIntervals"),
    value: analysis.investigatedInterval.length,
  });

  const uniqueTypes = getUniqueDeterminationTypes(
    analysis.investigatedInterval,
  );

  if (uniqueTypes.length > 0) {
    items.push({
      label: t("determinationTypes"),
      value: uniqueTypes
        .map((type) => t(`determinationType.${type}`))
        .join(", "),
    });
  }

  return items;
}

interface DetailedBoreHeadersProps {
  data: BHRGTData;
}

export function DetailedBoreHeaders({ data }: DetailedBoreHeadersProps) {
  const { t } = useTranslation();

  const sections: Array<HeaderSection> = [
    {
      id: "survey",
      title: t("boreholeInformation"),
      items: getBHRGTSurveyInfo(data, t),
    },
    {
      id: "location",
      title: t("locationInformation"),
      items: getLocationItems(data, t),
    },
    {
      id: "boring",
      title: t("boringInformation"),
      items: getBHRGTInfo(data, t),
    },
    {
      id: "sampling",
      title: t("samplingInformation"),
      items: getSamplingInfo(data, t),
    },
    {
      id: "description",
      title: t("descriptionInformation"),
      items: getDescriptionInfo(data, t),
    },
    {
      id: "context",
      title: t("surveyContext"),
      items: getSurveyContext(data, t),
    },
    {
      id: "site",
      title: t("siteCharacteristics"),
      items: getSiteCharacteristics(data, t),
    },
    {
      id: "intervals",
      title: t("intervalData"),
      items: getIntervalData(data, t),
    },
    {
      id: "layers",
      title: t("layerData"),
      items: getBHRGTLayerInfo(data, t),
    },
    {
      id: "analysis",
      title: t("laboratoryAnalysis"),
      items: getBHRGTAnalysisInfo(data, t),
    },
    {
      id: "registration",
      title: t("registrationInformation"),
      items: getRegistrationInfo(data, t),
    },
  ].filter((section) => section.items.length > 0);

  return (
    <div className="space-y-2">
      <CardTitle>{t("technicalDetails")}</CardTitle>
      <HeaderSections sections={sections} />
    </div>
  );
}

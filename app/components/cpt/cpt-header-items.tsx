import { CPT_UNITS } from "@bedrock-engineer/bro-xml-parser";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import type { HeaderItem, HeaderSection } from "~/types/header-types";
import {
  type CPTData,
  getFinalDepth,
  getLocation,
  getMeasurements,
  getSurfaceLevel,
  getVerticalDatum,
} from "~/types/bro-data";
import {
  codeItem,
  describeCode,
  formatIndication,
  formatMetres,
  formatQualityClass,
  formatQuantity,
} from "~/util/format";
import { formatDate, knownDate } from "~/util/format-date";
import { getLocationItems } from "~/util/location-info";
import { getRegistrationItems } from "~/util/registration-info";
import { CardTitle } from "~/components/card";
import {
  BroIdRow,
  BronhouderRow,
  CompactHeaderWrapper,
  DepthRow,
  FilenameRow,
  HeaderColumn,
  HeaderRow,
  LocationDisplay,
  OperatorRow,
  QualityRegimeRow,
  ReportDateRow,
  SurfaceLevelRow,
  WaterLevelRow,
} from "~/components/compact-header-parts";
import { HeaderSections } from "~/components/header-section";
import { CsvDownloadButton } from "~/components/csv-download-button";
import { broToCsv } from "~/util/bro-csv";

interface CompactCptHeaderProps {
  filename: string;
  data: CPTData;
}

export function CompactCptHeader({ filename, data }: CompactCptHeaderProps) {
  const { t } = useTranslation();

  return (
    <CompactHeaderWrapper
      testId={data.broId}
      actions={
        <CsvDownloadButton
          filename={filename}
          fileType="CPT"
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
        <OperatorRow kvkNumber={data.researchOperator} />
        <ReportDateRow date={data.researchReportDate} />
        <HeaderRow label={t("dataType")} value={t("conePenetrationTest")} />
      </HeaderColumn>

      {/* Right column - Location and test info */}
      <HeaderColumn>
        <LocationDisplay location={getLocation(data)} />
        <SurfaceLevelRow
          offset={getSurfaceLevel(data)}
          datum={getVerticalDatum(data)}
        />
        <DepthRow label={t("finalDepth")} depth={getFinalDepth(data)} />
        <WaterLevelRow
          level={data.additionalInvestigation?.groundwaterLevel ?? null}
        />
        <HeaderRow
          label={t("qualityClass")}
          value={formatQualityClass(data.conePenetrometerSurvey.qualityClass)}
        />
      </HeaderColumn>
    </CompactHeaderWrapper>
  );
}

/** Columns named in the "available columns" summary */
const SUMMARY_COLUMNS = [
  "coneResistance",
  "localFriction",
  "frictionRatio",
  "porePressureU2",
  "inclinationResultant",
] as const;

function getCptSurveyInfo(data: CPTData, t: TFunction): Array<HeaderItem> {
  const survey = data.conePenetrometerSurvey;
  const investigation = data.additionalInvestigation;
  const investigationDate = knownDate(investigation?.investigationDate);
  const items: Array<HeaderItem> = [
    codeItem(t("deliveryContext"), data.deliveryContext),
    codeItem(t("surveyPurpose"), data.surveyPurpose),
    codeItem(t("cptStandard"), data.cptStandard),
    codeItem(t("cptMethod"), survey.cptMethod),
    {
      label: t("qualityClass"),
      value: formatQualityClass(survey.qualityClass),
      description: describeCode(survey.qualityClass),
    },
  ];

  if (survey.trajectory.predrilledDepth !== null) {
    items.push({
      label: t("predrilledDepth"),
      value: formatMetres(survey.trajectory.predrilledDepth, 2),
    });
  }
  items.push({
    label: t("finalDepth"),
    value: formatMetres(survey.trajectory.finalDepth, 2),
  });
  if (investigation?.groundwaterLevel != null) {
    items.push({
      label: t("waterLevel"),
      value: formatMetres(investigation.groundwaterLevel, 2),
    });
  }
  items.push(codeItem(t("stopCriterion"), survey.stopCriterion), {
    label: t("dissipationTest"),
    value: formatIndication(survey.dissipationTestPerformed, t),
  });
  if (survey.sensorAzimuth !== null) {
    items.push({
      label: t("sensorAzimuth"),
      value: formatQuantity(
        survey.sensorAzimuth,
        CPT_UNITS.conePenetrometerSurvey.sensorAzimuth,
      ),
    });
  }
  items.push({
    label: t("additionalInvestigationPerformed"),
    value: formatIndication(data.additionalInvestigationPerformed, t),
  });
  if (investigationDate) {
    items.push({
      label: t("investigationDate"),
      value: formatDate(investigationDate),
    });
  }
  if (investigation?.conditions) {
    items.push({
      label: t("investigationConditions"),
      value: investigation.conditions,
    });
  }
  if (investigation?.surfaceDescription) {
    items.push({
      label: t("surfaceDescription"),
      value: investigation.surfaceDescription,
    });
  }

  return items;
}

function getCptLocationInfo(data: CPTData, t: TFunction): Array<HeaderItem> {
  return getLocationItems(data, t);
}

/** The cone's dimensions, and the digits shown for each. */
const CONE_DIMENSIONS = [
  { key: "coneSurfaceArea", digits: undefined },
  { key: "coneDiameter", digits: undefined },
  { key: "coneSurfaceQuotient", digits: 3 },
  { key: "coneToFrictionSleeveDistance", digits: undefined },
  { key: "frictionSleeveSurfaceArea", digits: undefined },
  { key: "frictionSleeveSurfaceQuotient", digits: 3 },
] as const;

const CONE_UNITS = CPT_UNITS.conePenetrometerSurvey.conePenetrometer;

function getCptEquipmentInfo(data: CPTData, t: TFunction): Array<HeaderItem> {
  const cone = data.conePenetrometerSurvey.conePenetrometer;
  const items: Array<HeaderItem> = [
    { label: t("description"), value: cone.description },
    { label: t("cptType"), value: cone.conePenetrometerType },
  ];

  for (const { key, digits } of CONE_DIMENSIONS) {
    const value = cone[key];
    if (value !== null) {
      items.push({
        label: t(key),
        value: formatQuantity(value, CONE_UNITS[key], digits),
      });
    }
  }

  return items;
}

function getZeroLoadMeasurements(
  data: CPTData,
  t: TFunction,
): Array<HeaderItem> {
  const zlm = data.conePenetrometerSurvey.conePenetrometer.zeroLoadMeasurement;
  if (!zlm) {
    return [];
  }

  // Each quantity before and after the test, in the order BRO gives them.
  const units = CONE_UNITS.zeroLoadMeasurement;
  const items: Array<HeaderItem> = [];
  for (const key of Object.keys(units) as Array<keyof typeof units>) {
    const value = zlm[key];
    if (value !== null) {
      items.push({
        label: t(key),
        value: formatQuantity(value, units[key], 4),
      });
    }
  }

  return items;
}

function getProcessingInfo(data: CPTData, t: TFunction): Array<HeaderItem> {
  const survey = data.conePenetrometerSurvey;
  const procedure = survey.procedure;
  const finalProcessingDate = knownDate(survey.finalProcessingDate);
  const items: Array<HeaderItem> = [];

  if (finalProcessingDate) {
    items.push({
      label: t("finalProcessingDate"),
      value: formatDate(finalProcessingDate),
    });
  }
  items.push(
    {
      label: t("signalProcessingPerformed"),
      value: formatIndication(procedure.signalProcessingPerformed, t),
    },
    {
      label: t("interruptionProcessingPerformed"),
      value: formatIndication(procedure.interruptionProcessingPerformed, t),
    },
    {
      label: t("expertCorrectionPerformed"),
      value: formatIndication(procedure.expertCorrectionPerformed, t),
    },
  );

  return items;
}

function getMeasurementInfo(data: CPTData, t: TFunction): Array<HeaderItem> {
  const measurements = getMeasurements(data);
  const test = data.conePenetrometerSurvey.conePenetrationTest;
  const items: Array<HeaderItem> = [
    { label: t("numberOfMeasurements"), value: measurements.length },
    {
      label: t("measurementStartTime"),
      value: formatDate(test.phenomenonTime.timePosition),
    },
    {
      label: t("resultTime"),
      value: formatDate(test.resultTime.timePosition),
    },
  ];

  const lengths = measurements
    .map((row) => row.penetrationLength)
    .filter((length) => length != null);
  if (lengths.length > 0) {
    items.push({
      label: t("depthRange"),
      value: `${Math.min(...lengths).toFixed(2)} - ${Math.max(...lengths).toFixed(2)} m`,
    });
  }

  // The main columns that have values
  const availableColumns = SUMMARY_COLUMNS.filter((key) =>
    measurements.some((row) => row[key] != null),
  ).map((key) => t(`cptColumn.${key}`));
  if (availableColumns.length > 0) {
    items.push({
      label: t("availableColumns"),
      value: availableColumns.join(", "),
    });
  }

  return items;
}

interface DetailedCptHeadersProps {
  data: CPTData;
}

export function DetailedCptHeaders({ data }: DetailedCptHeadersProps) {
  const { t } = useTranslation();

  const sections: Array<HeaderSection> = [
    {
      id: "survey",
      title: t("surveyInformation"),
      items: getCptSurveyInfo(data, t),
    },
    {
      id: "location",
      title: t("locationInformation"),
      items: getCptLocationInfo(data, t),
    },
    {
      id: "equipment",
      title: t("equipmentSpecifications"),
      items: getCptEquipmentInfo(data, t),
    },
    {
      id: "processing",
      title: t("processingInformation"),
      items: getProcessingInfo(data, t),
    },
    {
      id: "zero_load",
      title: t("zeroLoadMeasurements"),
      items: getZeroLoadMeasurements(data, t),
    },
    {
      id: "measurements",
      title: t("measurementData"),
      items: getMeasurementInfo(data, t),
    },
    {
      id: "registration",
      title: t("registrationInformation"),
      items: getRegistrationItems(data, t),
    },
  ].filter((section) => section.items.length > 0);

  return (
    <div className="space-y-2">
      <CardTitle>{t("technicalDetails")}</CardTitle>
      <HeaderSections sections={sections} />
    </div>
  );
}

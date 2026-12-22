import { prettifyBroCode } from "@bedrock-engineer/bro-xml-parser/reference-codes";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import type { Coded } from "@bedrock-engineer/bro-xml-parser";
import type { GLDData } from "~/types/bro-data";
import {
  getObservationStatus,
  getObservationType,
  getProcessParameter,
} from "~/util/gld";
import type { HeaderItem, HeaderSection } from "~/types/header-types";
import { formatDate } from "~/util/format-date";
import { getRegistrationItems } from "~/util/registration-info";
import { CardTitle } from "~/components/card";
import {
  BroIdRow,
  BronhouderRow,
  CompactHeaderWrapper,
  FilenameRow,
  HeaderColumn,
  HeaderRow,
  QualityRegimeRow,
} from "~/components/compact-header-parts";
import { HeaderSections } from "~/components/header-section";
import { CsvDownloadButton } from "~/components/csv-download-button";
import { broToCsv } from "~/util/bro-csv";

/** The readable labels of the distinct codes among `codes`, in first-seen order. */
function distinctCodes(codes: ReadonlyArray<Coded | null>): Array<string> {
  return [
    ...new Set(
      codes
        .filter((coded) => coded !== null)
        .map((coded) => prettifyBroCode(coded.code)),
    ),
  ];
}

/** Total number of measurement points across every observation series. */
function countPoints(data: GLDData): number {
  return data.observation.reduce(
    (total, observation) => total + observation.result.point.length,
    0,
  );
}

interface CompactGldHeaderProps {
  filename: string;
  data: GLDData;
}

export function CompactGldHeader({ filename, data }: CompactGldHeaderProps) {
  const { t } = useTranslation();

  return (
    <CompactHeaderWrapper
      testId={data.broId}
      actions={
        <CsvDownloadButton
          filename={filename}
          fileType="GLD"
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
        <HeaderRow label={t("dataType")} value={t("groundwaterLevelData")} />
      </HeaderColumn>

      {/* Right column - Referenced well and measurement span */}
      <HeaderColumn>
        <HeaderRow
          label={t("referencedWell")}
          value={data.monitoringPoint.broId}
          copyable
          copyLabel={t("copyBroId")}
          copyField="monitoring_well_bro_id"
        />
        <HeaderRow
          label={t("monitoringTube")}
          value={data.monitoringPoint.tubeNumber}
        />
        <HeaderRow
          label={t("firstMeasurement")}
          value={
            data.researchFirstDate ? formatDate(data.researchFirstDate) : null
          }
        />
        <HeaderRow
          label={t("lastMeasurement")}
          value={
            data.researchLastDate ? formatDate(data.researchLastDate) : null
          }
        />
        <HeaderRow label={t("measurementPoints")} value={countPoints(data)} />
      </HeaderColumn>
    </CompactHeaderWrapper>
  );
}

function getObservationInfo(data: GLDData, t: TFunction): Array<HeaderItem> {
  const observations = data.observation;
  const items: Array<HeaderItem> = [
    { label: t("numberOfObservations"), value: observations.length },
    { label: t("measurementPoints"), value: countPoints(data) },
  ];

  if (data.researchFirstDate) {
    items.push({
      label: t("firstMeasurement"),
      value: formatDate(data.researchFirstDate),
    });
  }
  if (data.researchLastDate) {
    items.push({
      label: t("lastMeasurement"),
      value: formatDate(data.researchLastDate),
    });
  }

  // Distinct observation types present (e.g. "Reguliere meting", "Controlemeting")
  const types = distinctCodes(
    observations.map((observation) => getObservationType(observation)),
  );
  if (types.length > 0) {
    items.push({ label: t("observationType"), value: types.join(", ") });
  }

  // Distinct validation statuses (e.g. "Voorlopig", "Volledig beoordeeld")
  const statuses = distinctCodes(
    observations.map((observation) => getObservationStatus(observation)),
  );
  if (statuses.length > 0) {
    items.push({ label: t("observationStatus"), value: statuses.join(", ") });
  }

  const procedures = distinctCodes(
    observations.map((observation) =>
      getProcessParameter(observation, "evaluationProcedure"),
    ),
  );
  if (procedures.length > 0) {
    items.push({
      label: t("evaluationProcedure"),
      value: procedures.join(", "),
    });
  }

  // Distinct air pressure compensation methods across diver measurements
  const compensationTypes = distinctCodes(
    observations.map((observation) =>
      getProcessParameter(observation, "airPressureCompensationType"),
    ),
  );
  if (compensationTypes.length > 0) {
    items.push({
      label: t("airPressureCompensation"),
      value: compensationTypes.join(", "),
    });
  }

  return items;
}

function getMonitoringNetworkInfo(
  data: GLDData,
  t: TFunction,
): Array<HeaderItem> {
  const networks = data.groundwaterMonitoringNet.map((net) => net.broId);
  if (networks.length === 0) {
    return [];
  }
  return [{ label: t("monitoringNetworks"), value: networks.join(", ") }];
}

interface DetailedGldHeadersProps {
  data: GLDData;
}

export function DetailedGldHeaders({ data }: DetailedGldHeadersProps) {
  const { t } = useTranslation();

  const sections: Array<HeaderSection> = [
    {
      id: "observations",
      title: t("observationInformation"),
      items: getObservationInfo(data, t),
    },
    {
      id: "networks",
      title: t("monitoringNetworks"),
      items: getMonitoringNetworkInfo(data, t),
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

import { BHRGT_UNITS, type BHRGT } from "@bedrock-engineer/bro-xml-parser";
import { analytics } from "~/util/analytics";
import type { TFunction } from "i18next";
import { useMemo, useState } from "react";
import {
  Button,
  Label,
  ListBox,
  ListBoxItem,
  Popover,
  Select,
  SelectValue,
} from "react-aria-components";
import { useTranslation } from "react-i18next";
import { Card, CardTitle } from "~/components/card";
import { CodeValue } from "~/components/code-value";
import { formatCode, formatMetres, formatQuantity } from "~/util/format";
import { formatDate } from "~/util/format-date";
import {
  booleanRow,
  codedListRow,
  codedRow,
  ConditionRows,
  type OptionalRow,
  TestConditions,
} from "~/components/lab/test-conditions";
import { BasicDeterminationsDepthPlots } from "~/components/lab/basic-determinations-depth-plots";
import {
  ConsistencyLimitsDisplay,
  PlasticityChartAllSamples,
} from "~/components/lab/consistency-limits-display";
import { ParticleSizeDistributionPlot } from "~/components/lab/particle-size-distribution-plot";
import { PermeabilityDisplay } from "~/components/lab/permeability-display";
import { SettlementCharacteristicsDisplay } from "~/components/lab/settlement-characteristics-display";
import { DirectShearDisplay } from "~/components/lab/direct-shear-display";
import { TriaxialTestsDisplay } from "~/components/lab/triaxial-tests-display";
import {
  seriesOf,
  testSeries,
  type Specimen,
} from "~/components/lab/test-series";

/** Units BRO fixes for the numbers of an investigated interval. */
const UNITS = BHRGT_UNITS.boreholeSampleAnalysis.investigatedInterval;

interface LaboratoryAnalysisProps {
  analysis: BHRGT.BoreholeSampleAnalysis;
  baseFilename: string;
}

export function LaboratoryAnalysis({
  analysis,
  baseFilename,
}: LaboratoryAnalysisProps) {
  const { t } = useTranslation();
  const [selectedInterval, setSelectedInterval] = useState(0);

  const intervals = analysis.investigatedInterval;
  const currentInterval = intervals[selectedInterval];
  const strengthSeries = useMemo(
    () => ({
      triaxial: testSeries(
        intervals,
        (interval) => interval.shearStressChangeDuringLoadingDetermination,
      ),
      directShear: testSeries(intervals, (interval) =>
        interval.shearStressChangeDuringHorizontalDeformationDetermination
          ? [interval.shearStressChangeDuringHorizontalDeformationDetermination]
          : [],
      ),
    }),
    [intervals],
  );

  if (!currentInterval) {
    return null;
  }

  return (
    <Card>
      <CardTitle>{t("laboratoryAnalysis")}</CardTitle>

      {/* Analysis metadata */}
      <div className="mbe-4 p-3 bg-gray-2 rounded-sm text-sm">
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">
          <dt className="text-gray-11">{t("analysisReportDate")}</dt>
          <dd>{formatDate(analysis.analysisReportDate)}</dd>
          <dt className="text-gray-11">{t("analysisProcedure")}</dt>
          <dd>
            <CodeValue coded={analysis.analysisProcedure} />
          </dd>
          <dt className="text-gray-11">{t("investigatedIntervals")}</dt>
          <dd>{intervals.length}</dd>
        </dl>
      </div>

      {/* Depth profiles for basic determinations */}
      <BasicDeterminationsDepthPlots
        intervals={intervals}
        baseFilename={baseFilename}
      />

      <PlasticityChartAllSamples
        intervals={intervals}
        baseFilename={baseFilename}
      />

      {/* Interval selector */}
      <div className="mbe-4 mbs-6">
        <Select
          value={selectedInterval}
          onChange={(key) => {
            analytics.capture("chart_option_changed", {
              chart: "bhr_gt_lab",
              option: "interval",
              value: key,
            });
            setSelectedInterval(key as number);
          }}
          className="w-full max-w-md"
        >
          <Label className="block text-sm font-medium text-gray-12 mbe-1">
            {t("selectInterval")}
          </Label>

          <Button className="w-full px-3 py-2 bg-gray-1 border border-gray-6 rounded-sm text-sm text-gray-12 text-start flex justify-between items-center hover:bg-gray-2">
            <SelectValue />
            <span aria-hidden="true">▼</span>
          </Button>

          <Popover className="w-(--trigger-width) bg-gray-1 border border-gray-6 rounded-sm shadow-lg">
            <ListBox className="max-h-60 overflow-auto p-1">
              {intervals.map((interval, index) => (
                <ListBoxItem
                  key={index}
                  id={index}
                  className="px-3 py-2 text-sm text-gray-12 cursor-pointer hover:bg-green-2 rounded-sm data-selected:bg-green-3"
                >
                  {interval.beginDepth.toFixed(2)} –{" "}
                  {formatMetres(interval.endDepth, 2)}{" "}
                  {formatCode(interval.analysisType)}
                </ListBoxItem>
              ))}
            </ListBox>
          </Popover>
        </Select>
      </div>

      {/* Interval details */}
      <IntervalDetails
        interval={currentInterval}
        baseFilename={baseFilename}
        intervalIndex={selectedInterval}
        strengthSeries={strengthSeries}
      />
    </Card>
  );
}

interface IntervalDetailsProps {
  interval: BHRGT.InvestigatedInterval;
  baseFilename: string;
  intervalIndex: number;
  /** The borehole's strength tests grouped into series (see `testSeries`). */
  strengthSeries: {
    triaxial: Array<
      Array<Specimen<BHRGT.ShearStressChangeDuringLoadingDetermination>>
    >;
    directShear: Array<
      Array<
        Specimen<BHRGT.ShearStressChangeDuringHorizontalDeformationDetermination>
      >
    >;
  };
}

function IntervalDetails({
  interval,
  baseFilename,
  intervalIndex,
  strengthSeries,
}: IntervalDetailsProps) {
  const { t } = useTranslation();
  // A strength test is shown with the series it belongs to, from whichever of
  // the series' intervals is selected.
  const triaxialSeries = seriesOf(strengthSeries.triaxial, interval);
  const directShearSeries = seriesOf(strengthSeries.directShear, interval);

  return (
    <div className="space-y-6">
      {/* Interval header */}
      <div className="p-3 bg-green-2 rounded-sm text-sm">
        <h4 className="font-medium mbe-2">
          {t("interval")}: {interval.beginDepth.toFixed(2)} -{" "}
          {formatMetres(interval.endDepth, 2)}
        </h4>
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">
          <dt className="text-gray-11">{t("sampleQuality")}</dt>
          <dd>
            <CodeValue coded={interval.sampleQuality} />
          </dd>
          <dt className="text-gray-11">{t("analysisType")}</dt>
          <dd>
            <CodeValue coded={interval.analysisType} />
          </dd>
          <InvestigatedMaterialRows interval={interval} />
        </dl>
      </div>

      <BasicDeterminationsTable interval={interval} />

      {interval.particleSizeDistributionDetermination && (
        <ParticleSizeDistributionPlot
          data={interval.particleSizeDistributionDetermination}
          baseFilename={`${baseFilename}-psd-${intervalIndex}`}
        />
      )}

      {interval.consistencyLimitsDetermination && (
        <ConsistencyLimitsDisplay
          data={interval.consistencyLimitsDetermination}
          interval={interval}
          baseFilename={`${baseFilename}-atterberg-${intervalIndex}`}
        />
      )}

      {/* Settlement characteristics */}
      {interval.settlementCharacteristicsDetermination && (
        <SettlementCharacteristicsDisplay
          data={interval.settlementCharacteristicsDetermination}
          baseFilename={`${baseFilename}-settlement-${intervalIndex}`}
        />
      )}

      {/* Permeability */}
      {interval.saturatedPermeabilityDetermination && (
        <PermeabilityDisplay
          data={interval.saturatedPermeabilityDetermination}
          baseFilename={`${baseFilename}-permeability-${intervalIndex}`}
        />
      )}

      {/* Triaxial tests, with the series they belong to */}
      {triaxialSeries && (
        <TriaxialTestsDisplay
          specimens={triaxialSeries}
          baseFilename={`${baseFilename}-triaxial-${intervalIndex}`}
        />
      )}

      {/* Direct shear tests, with the series they belong to */}
      {directShearSeries && (
        <DirectShearDisplay
          specimens={directShearSeries}
          baseFilename={`${baseFilename}-directshear-${intervalIndex}`}
        />
      )}
    </div>
  );
}

interface InvestigatedMaterialRowsProps {
  interval: BHRGT.InvestigatedInterval;
}

/** Description of the investigated material, as rows inside the interval dl. */
function InvestigatedMaterialRows({ interval }: InvestigatedMaterialRowsProps) {
  const { t } = useTranslation();
  const material = interval.investigatedMaterial;

  if (!material) {
    return null;
  }

  return (
    <ConditionRows
      rows={[
        codedRow(t("geotechnicalSoilName"), material.geotechnicalSoilName),
        codedRow(t("specialMaterial"), material.specialMaterial),
        codedRow(t("colour"), material.colour),
        codedRow(t("carbonateContentClass"), material.carbonateContentClass),
        codedRow(
          t("organicMatterContentClass"),
          material.organicMatterContentClass,
        ),
        codedRow(t("gravelMedianClass"), material.gravelMedianClass),
        codedRow(t("sandMedianClass"), material.sandMedianClass),
        codedListRow(t("tertiaryConstituent"), material.tertiaryConstituent),
      ]}
    />
  );
}

interface BasicDeterminationsTableProps {
  interval: BHRGT.InvestigatedInterval;
}

function BasicDeterminationsTable({ interval }: BasicDeterminationsTableProps) {
  const { t } = useTranslation();

  const water = interval.waterContentDetermination;
  const strength = interval.maximumUndrainedShearStrengthDetermination;
  const lowestStrength = strength?.lowestMaximumUndrainedShearStrength;
  const highestStrength = strength?.highestMaximumUndrainedShearStrength;

  const candidates: Array<{ label: string; value: string | null }> = [
    // BRO keeps one result per drying temperature and period
    ...(water?.determinationResult ?? []).map((result, index, results) => ({
      label: numbered(t("waterContent"), index, results.length),
      value: formatQuantity(
        result.waterContent,
        UNITS.waterContentDetermination.determinationResult.waterContent,
        1,
      ),
    })),
    {
      label: t("organicMatterContent"),
      value: formatQuantity(
        interval.organicMatterContentDetermination?.organicMatterContent,
        UNITS.organicMatterContentDetermination.organicMatterContent,
        1,
      ),
    },
    {
      label: t("carbonateContent"),
      value: formatQuantity(
        interval.carbonateContentDetermination?.carbonateContent,
        UNITS.carbonateContentDetermination.carbonateContent,
        1,
      ),
    },
    {
      label: t("bulkDensity"),
      value: formatQuantity(
        interval.volumetricMassDensityDetermination?.volumetricMassDensity,
        UNITS.volumetricMassDensityDetermination.volumetricMassDensity,
        3,
      ),
    },
    {
      label: t("particleDensity"),
      value: formatQuantity(
        interval.volumetricMassDensitySolidsDetermination
          ?.volumetricMassDensitySolids,
        UNITS.volumetricMassDensitySolidsDetermination
          .volumetricMassDensitySolids,
        3,
      ),
    },
    {
      label: t("undrainedShearStrength"),
      value: formatQuantity(
        strength?.maximumUndrainedShearStrength,
        UNITS.maximumUndrainedShearStrengthDetermination
          .maximumUndrainedShearStrength,
        1,
      ),
    },
    {
      label: t("undrainedShearStrengthRange"),
      value:
        lowestStrength == null || highestStrength == null
          ? null
          : `${lowestStrength.toFixed(1)} – ${formatQuantity(
              highestStrength,
              UNITS.maximumUndrainedShearStrengthDetermination
                .highestMaximumUndrainedShearStrength,
              1,
            )}`,
    },
  ];
  const rows = candidates.filter(
    (row): row is { label: string; value: string } => row.value !== null,
  );

  if (rows.length === 0) {
    return null;
  }

  return (
    <div className="border border-gray-5 rounded-sm p-4">
      <h4 className="font-medium mbe-3">{t("basicDeterminations")}</h4>
      <table className="w-full text-sm">
        <tbody>
          {rows.map((row, index) => (
            <tr key={index} className="border-be border-gray-4 last:border-0">
              <th
                scope="row"
                className="py-2 text-start font-normal text-gray-11"
              >
                {row.label}
              </th>
              <td className="py-2 text-end font-mono">{row.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <TestConditions rows={basicDeterminationConditions(interval, t)} />
    </div>
  );
}

const prefixed = (determination: string, label: string) =>
  `${determination} · ${label}`;

/** A label numbered when it is one of several ("Water content 2"). */
const numbered = (label: string, index: number, count: number) =>
  count > 1 ? `${label} ${index + 1}` : label;

/**
 * Procedural metadata of the basic determinations, each row prefixed with the
 * determination it belongs to.
 */
function basicDeterminationConditions(
  interval: BHRGT.InvestigatedInterval,
  t: TFunction,
): Array<OptionalRow> {
  const water = interval.waterContentDetermination;
  const organic = interval.organicMatterContentDetermination;
  const carbonate = interval.carbonateContentDetermination;
  const density = interval.volumetricMassDensityDetermination;
  const solids = interval.volumetricMassDensitySolidsDetermination;
  const strength = interval.maximumUndrainedShearStrengthDetermination;

  const determinedFlags: Array<[string, boolean]> = [
    [t("waterContent"), interval.waterContentDetermined],
    [t("organicMatterContent"), interval.organicMatterContentDetermined],
    [t("carbonateContent"), interval.carbonateContentDetermined],
    [t("bulkDensity"), interval.volumetricMassDensityDetermined],
    [t("particleDensity"), interval.volumetricMassDensitySolidsDetermined],
  ];
  const determined = determinedFlags
    .filter(([, flag]) => flag)
    .map(([label]) => label);

  // One method row per determination
  const methodRows = (
    [
      [t("waterContent"), water],
      [t("organicMatterContent"), organic],
      [t("carbonateContent"), carbonate],
      [t("bulkDensity"), density],
      [t("particleDensity"), solids],
      [t("undrainedShearStrength"), strength],
    ] as const
  ).map(([label, determination]) =>
    codedRow(prefixed(label, t("method")), determination?.determinationMethod),
  );

  return [
    booleanRow(t("described"), interval.described, t),
    determined.length > 0
      ? { label: t("determined"), value: determined.join(", ") }
      : null,
    ...methodRows,
    codedRow(
      prefixed(t("waterContent"), t("sampleMoistness")),
      water?.sampleMoistness,
    ),
    codedListRow(
      prefixed(t("waterContent"), t("removedMaterial")),
      water?.removedMaterial,
    ),
    ...(water?.determinationResult ?? []).flatMap((result, index, results) => {
      const determination = numbered(t("waterContent"), index, results.length);
      return [
        codedRow(
          prefixed(determination, t("dryingTemperature")),
          result.dryingTemperature,
        ),
        codedRow(
          prefixed(determination, t("dryingPeriod")),
          result.dryingPeriod,
        ),
        codedRow(
          prefixed(determination, t("saltCorrectionMethod")),
          result.saltCorrectionMethod,
        ),
      ];
    }),
    codedListRow(
      prefixed(t("waterContent"), t("performanceIrregularity")),
      water?.performanceIrregularity,
    ),
    booleanRow(
      prefixed(t("organicMatterContent"), t("lutumCorrectionApplied")),
      organic?.lutumCorrectionApplied,
      t,
    ),
    codedListRow(
      prefixed(t("organicMatterContent"), t("removedMaterial")),
      organic?.removedMaterial,
    ),
    codedListRow(
      prefixed(t("carbonateContent"), t("removedMaterial")),
      carbonate?.removedMaterial,
    ),
    codedRow(
      prefixed(t("bulkDensity"), t("sampleMoistness")),
      density?.sampleMoistness,
    ),
    codedRow(
      prefixed(t("particleDensity"), t("usedMedium")),
      solids?.usedMedium,
    ),
    codedRow(
      prefixed(t("particleDensity"), t("sampleContainerVolume")),
      solids?.sampleContainerVolume,
    ),
    codedRow(
      prefixed(t("undrainedShearStrength"), t("determinationDiameter")),
      strength?.determinationDiameter,
    ),
    booleanRow(
      prefixed(t("undrainedShearStrength"), t("verticallyDetermined")),
      strength?.verticallyDetermined,
      t,
    ),
  ];
}

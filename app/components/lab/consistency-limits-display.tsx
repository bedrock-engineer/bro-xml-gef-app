import { BHRGT_UNITS, type BHRGT } from "@bedrock-engineer/bro-xml-parser";
import { useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { formatQuantity } from "~/util/format";
import type { TranslateFunction } from "~/util/plot-config";
import {
  codedListRow,
  codedRow,
  quantityRow,
  TestConditions,
  type ConditionRow,
} from "./test-conditions";
import { PlotDownloadButtons } from "~/components/plot-download-buttons";
import { PlotFigure } from "~/components/plot-figure";
import {
  buildConsistencyLimitsPlot,
  buildFlowCurvePlot,
  plasticitySample,
} from "./consistency-limits-plot";

const UNITS =
  BHRGT_UNITS.boreholeSampleAnalysis.investigatedInterval
    .consistencyLimitsDetermination;

const POINT_UNITS = UNITS.plasticityAtSpecificWaterContent;

/**
 * One row per plasticity determination, named for what was measured: the
 * penetration depth of the fall cone or the number of falls of the Casagrande
 * cup. Fall cone files can also hold water contents with a penetration of
 * 0 mm (the lab's other water contents, such as the plastic limit tests);
 * those are no cone measurements, so they share one row of water contents.
 */
function plasticityRows(
  data: BHRGT.ConsistencyLimitsDetermination,
  t: TranslateFunction,
): Array<ConditionRow> {
  const points = data.plasticityAtSpecificWaterContent;
  const waterContent = (point: BHRGT.PlasticityAtSpecificWaterContent) =>
    formatQuantity(point.waterContent, POINT_UNITS.waterContent, 1);

  const coneRows = points
    .filter(
      (point) =>
        point.penetrationDepth !== null && point.penetrationDepth !== 0,
    )
    .map((point, index) => ({
      label: `${t("fallConeMeasurement")} ${index + 1}`,
      value: `w = ${waterContent(point)}, ${t("penetration")} ${formatQuantity(point.penetrationDepth, POINT_UNITS.penetrationDepth, 1)}`,
    }));
  const casagrandeRows = points
    .filter((point) => point.numberOfFalls !== null)
    .map((point, index) => ({
      label: `${t("casagrandeMeasurement")} ${index + 1}`,
      value: `w = ${waterContent(point)}, ${point.numberOfFalls} ${t("falls")}`,
    }));
  const withoutPenetration = points.filter(
    (point) => point.penetrationDepth === 0,
  );

  return [
    ...coneRows,
    ...casagrandeRows,
    ...(withoutPenetration.length === 0
      ? []
      : [
          {
            label: t("withoutConePenetration"),
            value: `w = ${withoutPenetration.map((point) => waterContent(point)).join(", ")}`,
          },
        ]),
  ];
}

interface ConsistencyLimitsDisplayProps {
  data: BHRGT.ConsistencyLimitsDetermination;
  /** The interval the determination belongs to */
  interval: BHRGT.InvestigatedInterval;
  baseFilename: string;
}

export function ConsistencyLimitsDisplay({
  data,
  interval,
  baseFilename,
}: ConsistencyLimitsDisplayProps) {
  const { t } = useTranslation();
  const plotRef = useRef<HTMLDivElement>(null);
  const samples = useMemo(() => {
    const sample = plasticitySample(data, interval);
    return sample ? [sample] : [];
  }, [data, interval]);

  return (
    <div className="border border-gray-5 rounded-sm p-4">
      <h4 className="font-medium mbe-3">{t("atterbergLimits")}</h4>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Values table */}
        <div>
          <table className="w-full text-sm">
            <tbody>
              {data.liquidLimit !== null && (
                <tr className="border-be border-gray-4">
                  <th
                    scope="row"
                    className="py-2 text-start font-normal text-gray-11"
                  >
                    {t("liquidLimit")} (LL)
                  </th>
                  <td className="py-2 text-end font-mono">
                    {formatQuantity(data.liquidLimit, UNITS.liquidLimit, 1)}
                  </td>
                </tr>
              )}
              <tr className="border-be border-gray-4">
                <th
                  scope="row"
                  className="py-2 text-start font-normal text-gray-11"
                >
                  {t("plasticLimit")} (PL)
                </th>
                <td className="py-2 text-end font-mono">
                  {formatQuantity(data.plasticLimit, UNITS.plasticLimit, 1)}
                </td>
              </tr>
              {data.plasticityIndex !== null && (
                <tr className="border-be border-gray-4">
                  <th
                    scope="row"
                    className="py-2 text-start font-normal text-gray-11"
                  >
                    {t("plasticityIndex")} (PI)
                  </th>
                  <td className="py-2 text-end font-mono">
                    {formatQuantity(
                      data.plasticityIndex,
                      UNITS.plasticityIndex,
                      1,
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>

          {/* Flow curve of the liquid limit test */}
          <div className="mbs-4">
            <h5 className="text-sm font-medium mbe-2 text-center">
              {t("flowCurve")}
            </h5>
            <PlotFigure
              render={() => buildFlowCurvePlot(data, t as TranslateFunction)}
              deps={[data, t]}
              filename={`${baseFilename}-flow-curve`}
            />
          </div>
        </div>

        {/* Casagrande chart */}
        <PlotFigure
          containerRef={plotRef}
          render={() =>
            buildConsistencyLimitsPlot(samples, false, t as TranslateFunction)
          }
          deps={[samples, t]}
        />
      </div>

      <TestConditions
        rows={[
          codedRow(t("method"), data.determinationMethod),
          codedRow(t("conusType"), data.conusType),
          codedRow(t("usedMedium"), data.usedMedium),
          quantityRow(
            t("fractionLarger500um"),
            data.fractionLarger500um,
            UNITS.fractionLarger500um,
            1,
          ),
          codedListRow(
            t("performanceIrregularity"),
            data.performanceIrregularity,
          ),
          ...plasticityRows(data, t as TranslateFunction),
        ]}
      />

      <PlotDownloadButtons containerRef={plotRef} filename={baseFilename} />
    </div>
  );
}

interface PlasticityChartAllSamplesProps {
  intervals: Array<BHRGT.InvestigatedInterval>;
  baseFilename: string;
}

/**
 * The plasticity chart of all the borehole's Atterberg tests, colored by
 * depth. Nothing with fewer than two samples, as each interval shows its own.
 */
export function PlasticityChartAllSamples({
  intervals,
  baseFilename,
}: PlasticityChartAllSamplesProps) {
  const { t } = useTranslation();
  const samples = useMemo(
    () =>
      intervals.flatMap((interval) => {
        const data = interval.consistencyLimitsDetermination;
        const sample = data && plasticitySample(data, interval);
        return sample ? [sample] : [];
      }),
    [intervals],
  );

  if (samples.length < 2) {
    return null;
  }

  return (
    <div className="mbs-4 border border-gray-5 rounded-sm p-4">
      <h4 className="font-medium mbe-3">
        {t("plasticityChartAllSamples", { count: samples.length })}
      </h4>
      <div className="max-w-xl mi-auto">
        <PlotFigure
          render={() =>
            buildConsistencyLimitsPlot(samples, true, t as TranslateFunction)
          }
          deps={[samples, t]}
          filename={`${baseFilename}-plasticity-chart`}
        />
      </div>
    </div>
  );
}

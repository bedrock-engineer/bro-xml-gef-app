import { BHRGT_UNITS, type BHRGT } from "@bedrock-engineer/bro-xml-parser";
import { max } from "d3-array";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { formatUom, withUnit } from "~/util/format";
import type { TranslateFunction } from "~/util/plot-config";
import { PlotFigure } from "~/components/plot-figure";
import {
  buildDepthProfilesPlot,
  formatDeterminationValue,
  type DeterminationConfig,
} from "./basic-determinations-depth-plots-render";

const UNITS = BHRGT_UNITS.boreholeSampleAnalysis.investigatedInterval;

interface BasicDeterminationsDepthPlotsProps {
  intervals: Array<BHRGT.InvestigatedInterval>;
  baseFilename: string;
}

export function BasicDeterminationsDepthPlots({
  intervals,
  baseFilename,
}: BasicDeterminationsDepthPlotsProps) {
  const { t } = useTranslation();

  const determinations: Array<DeterminationConfig> = useMemo(
    () => [
      {
        key: "waterContent",
        // The first result, when BRO holds several (per drying temperature)
        getValue: (d) =>
          d.waterContentDetermination?.determinationResult[0]?.waterContent,
        domain: [0, 100],
        label: t("waterContent"),
        unit: UNITS.waterContentDetermination.determinationResult.waterContent,
        ticks: 5,
      },
      {
        key: "volumetricMassDensity",
        getValue: (d) =>
          d.volumetricMassDensityDetermination?.volumetricMassDensity,
        domain: [1, 2.5],
        label: t("bulkDensity"),
        unit: UNITS.volumetricMassDensityDetermination.volumetricMassDensity,
        ticks: 5,
      },
      {
        key: "organicMatterContent",
        getValue: (d) =>
          d.organicMatterContentDetermination?.organicMatterContent,
        domain: [0, 100],
        label: t("organicMatterContent"),
        unit: UNITS.organicMatterContentDetermination.organicMatterContent,
        ticks: 5,
      },
      {
        key: "carbonateContent",
        getValue: (d) => d.carbonateContentDetermination?.carbonateContent,
        domain: [0, 50],
        label: t("carbonateContent"),
        unit: UNITS.carbonateContentDetermination.carbonateContent,
        ticks: 5,
      },
      {
        key: "volumetricMassDensitySolids",
        getValue: (d) =>
          d.volumetricMassDensitySolidsDetermination
            ?.volumetricMassDensitySolids,
        domain: [2, 3],
        label: t("particleDensity"),
        unit: UNITS.volumetricMassDensitySolidsDetermination
          .volumetricMassDensitySolids,
        ticks: 5,
      },
      {
        key: "maximumUndrainedShearStrength",
        getValue: (d) =>
          d.maximumUndrainedShearStrengthDetermination
            ?.maximumUndrainedShearStrength,
        domain: [0, 200],
        label: t("undrainedShearStrength"),
        unit: UNITS.maximumUndrainedShearStrengthDetermination
          .maximumUndrainedShearStrength,
        ticks: 5,
      },
      {
        key: "saturatedPermeability",
        // The first result at a dry density, else the one at a load: an
        // interval rarely holds more than one (see the interval's details)
        getValue: (d) =>
          d.saturatedPermeabilityDetermination
            ?.saturatedPermeabilityAtSpecificDensity[0]
            ?.saturatedPermeability ??
          d.saturatedPermeabilityDetermination
            ?.saturatedPermeabilityAtSpecificLoad?.saturatedPermeability,
        domain: [1e-10, 1e-3],
        label: t("saturatedPermeability"),
        unit: UNITS.saturatedPermeabilityDetermination
          .saturatedPermeabilityAtSpecificDensity.saturatedPermeability,
        ticks: 3,
        log: true,
        format: (value) => value.toExponential(1),
      },
    ],
    [t],
  );

  // Filter to only include determinations that have data
  const availableDeterminations = useMemo(
    () =>
      determinations.filter((det) =>
        intervals.some((interval) => det.getValue(interval) != null),
      ),
    [determinations, intervals],
  );

  // Calculate max depth for y-axis
  const maxDepth = max(intervals, (d) => d.endDepth) ?? 10;

  if (availableDeterminations.length === 0) {
    return null;
  }

  return (
    <div className="border border-gray-5 rounded-sm p-4">
      <h4 className="font-medium mbe-3">{t("depthProfiles")}</h4>

      <SummaryTable
        intervals={intervals}
        determinations={availableDeterminations}
      />

      <div className="mbs-4 overflow-x-auto">
        <PlotFigure
          render={() =>
            buildDepthProfilesPlot({
              intervals,
              determinations: availableDeterminations,
              maxDepth,
              t: t as TranslateFunction,
            })
          }
          deps={[intervals, availableDeterminations, maxDepth, t]}
          filename={`${baseFilename}-depth-profiles`}
        />
      </div>
    </div>
  );
}

interface SummaryTableProps {
  intervals: Array<BHRGT.InvestigatedInterval>;
  determinations: Array<DeterminationConfig>;
}

function SummaryTable({ intervals, determinations }: SummaryTableProps) {
  const { t } = useTranslation();

  // Get intervals that have at least one basic determination
  const intervalsWithData = intervals.filter((interval) =>
    determinations.some((det) => det.getValue(interval) != null),
  );

  if (intervalsWithData.length === 0) {
    return null;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm border-collapse">
        <thead>
          <tr className="border-be border-gray-6">
            <th
              scope="col"
              className="py-2 px-2 text-start text-gray-11 font-medium"
            >
              {withUnit(t("depth"), UNITS.beginDepth)}
            </th>
            {determinations.map((det) => (
              <th
                key={det.key}
                scope="col"
                className="py-2 px-2 text-end text-gray-11 font-medium"
              >
                {det.label}
                <br />
                <span className="font-normal text-xs">
                  ({formatUom(det.unit)})
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {intervalsWithData.map((interval, index) => (
            <tr key={index} className="border-be border-gray-4">
              <td className="py-2 px-2 font-mono text-gray-12">
                {interval.beginDepth.toFixed(2)} –{" "}
                {interval.endDepth.toFixed(2)}
              </td>
              {determinations.map((det) => {
                const value = det.getValue(interval);
                return (
                  <td key={det.key} className="py-2 px-2 text-end font-mono">
                    {value == null ? "–" : formatDeterminationValue(det, value)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

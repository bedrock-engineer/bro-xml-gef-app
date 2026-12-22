import { BHRGT_UNITS, type BHRGT } from "@bedrock-engineer/bro-xml-parser";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { CodeValue } from "~/components/code-value";
import { withUnit } from "~/util/format";
import type { TranslateFunction } from "~/util/plot-config";
import { PlotFigure } from "~/components/plot-figure";
import {
  buildPermeabilityPlot,
  type PermeabilityPoint,
} from "./permeability-plot";
import { booleanRow, quantityRow, TestConditions } from "./test-conditions";

const UNITS =
  BHRGT_UNITS.boreholeSampleAnalysis.investigatedInterval
    .saturatedPermeabilityDetermination;
const DENSITY_UNITS = UNITS.saturatedPermeabilityAtSpecificDensity;
const LOAD_UNITS = UNITS.saturatedPermeabilityAtSpecificLoad;

interface PermeabilityDisplayProps {
  data: BHRGT.SaturatedPermeabilityDetermination;
  baseFilename: string;
}
export function PermeabilityDisplay({
  data,
  baseFilename,
}: PermeabilityDisplayProps) {
  const { t } = useTranslation();

  const byDensity = useMemo<Array<PermeabilityPoint>>(
    () =>
      // k must be positive for the log axis; a malformed zero/negative value
      // would otherwise break the whole plot rather than drop the point.
      data.saturatedPermeabilityAtSpecificDensity.flatMap((item) =>
        item.saturatedPermeability > 0
          ? [
              {
                x: item.dryVolumetricMassDensity,
                saturatedPermeability: item.saturatedPermeability,
              },
            ]
          : [],
      ),
    [data.saturatedPermeabilityAtSpecificDensity],
  );

  // BRO holds at most one determination at a specific load
  const atLoad = data.saturatedPermeabilityAtSpecificLoad;
  const byLoad = useMemo<Array<PermeabilityPoint>>(
    () =>
      atLoad !== null && atLoad.saturatedPermeability > 0
        ? [
            {
              x: atLoad.load,
              saturatedPermeability: atLoad.saturatedPermeability,
            },
          ]
        : [],
    [atLoad],
  );

  return (
    <div className="border border-gray-5 rounded-sm p-4">
      <h4 className="font-medium mbe-3">{t("saturatedPermeability")}</h4>

      <p className="text-sm text-gray-11 mbe-3">
        {t("method")}: <CodeValue coded={data.determinationMethod} />
      </p>

      {byDensity.length > 0 && (
        <PermeabilitySection
          title={t("permeabilityVsDensity")}
          points={byDensity}
          xHeader={withUnit("ρd", DENSITY_UNITS.dryVolumetricMassDensity)}
          permeabilityUnit={DENSITY_UNITS.saturatedPermeability}
          xAxisLabel={withUnit(
            t("dryDensityAxisLabel"),
            DENSITY_UNITS.dryVolumetricMassDensity,
          )}
          filename={`${baseFilename}-density`}
        />
      )}

      {byLoad.length > 0 && (
        <PermeabilitySection
          title={t("permeabilityVsLoad")}
          points={byLoad}
          xHeader={withUnit("σv", LOAD_UNITS.load)}
          permeabilityUnit={LOAD_UNITS.saturatedPermeability}
          xAxisLabel={withUnit(t("loadAxisLabel"), LOAD_UNITS.load)}
          filename={`${baseFilename}-load`}
        />
      )}

      <TestConditions
        rows={[
          quantityRow(t("temperature"), data.temperature, UNITS.temperature),
          booleanRow(t("verticallyDetermined"), data.verticallyDetermined, t),
          booleanRow(t("porousDiscWet"), data.porousDiscWet, t),
          booleanRow(t("swellObserved"), data.swellObserved, t),
          booleanRow(t("specimenMade"), data.specimenMade, t),
          booleanRow(t("saturatedWithCO2"), data.saturatedWithCO2, t),
          booleanRow(t("currentDownwards"), data.currentDownwards, t),
          booleanRow(t("waterDegassed"), data.waterDegassed, t),
          booleanRow(t("ringWaterRepellent"), data.ringWaterRepellent, t),
          quantityRow(
            t("maximumGradient"),
            data.maximumGradient,
            UNITS.maximumGradient,
          ),
          quantityRow(
            t("waterContentAfterwards"),
            data.waterContentAfterwards,
            UNITS.waterContentAfterwards,
            1,
          ),
        ]}
      />
    </div>
  );
}

interface PermeabilitySectionProps {
  title: string;
  points: Array<PermeabilityPoint>;
  /** Column header for the condition the permeability was determined at */
  xHeader: string;
  /** BRO's unit code for the permeability */
  permeabilityUnit: string;
  xAxisLabel: string;
  filename: string;
}

/** One permeability dataset: plot plus the underlying value table. */
function PermeabilitySection({
  title,
  points,
  xHeader,
  permeabilityUnit,
  xAxisLabel,
  filename,
}: PermeabilitySectionProps) {
  const { t } = useTranslation();

  return (
    <div className="mbe-4">
      <h5 className="text-sm font-medium mbe-2 text-center">{title}</h5>
      <PlotFigure
        render={() =>
          buildPermeabilityPlot(
            points,
            xAxisLabel,
            permeabilityUnit,
            t as TranslateFunction,
          )
        }
        deps={[points, xAxisLabel, permeabilityUnit, t]}
        filename={filename}
      />

      <table className="w-full text-sm mbs-4">
        <thead>
          <tr className="border-be border-gray-5">
            <th scope="col" className="py-2 text-start text-gray-11">
              {xHeader}
            </th>
            <th scope="col" className="py-2 text-end text-gray-11">
              {withUnit("k", permeabilityUnit)}
            </th>
          </tr>
        </thead>
        <tbody>
          {points.map((item, index) => (
            <tr key={index} className="border-be border-gray-4">
              <td className="py-2">{item.x}</td>
              <td className="py-2 text-end font-mono">
                {item.saturatedPermeability.toExponential(2)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

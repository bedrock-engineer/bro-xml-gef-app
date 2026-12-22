import { BHRGT_UNITS, type BHRGT } from "@bedrock-engineer/bro-xml-parser";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { formatCode, formatQuantity } from "~/util/format";
import { CHART_COLORS, type TranslateFunction } from "~/util/plot-config";
import { PlotFigure } from "~/components/plot-figure";
import {
  buildStressPathPlot,
  buildStressStrainPlot,
  consolidationStress,
  findPeak,
} from "./direct-shear-plots";
import { SeriesHeading, specimenDepth } from "./series-heading";
import type { Specimen } from "./test-series";
import {
  booleanRow,
  ConditionRows,
  quantityRow,
  TestConditions,
} from "./test-conditions";

const UNITS =
  BHRGT_UNITS.boreholeSampleAnalysis.investigatedInterval
    .shearStressChangeDuringHorizontalDeformationDetermination;
const RECORD_UNITS =
  UNITS.shearStage.shearStressChangeDuringHorizontalDeformation;

type DirectShearDetermination =
  BHRGT.ShearStressChangeDuringHorizontalDeformationDetermination;

interface DirectShearDisplayProps {
  /** The specimens of one test series (see `testSeries`), or a single test */
  specimens: Array<Specimen<DirectShearDetermination>>;
  baseFilename: string;
}

/** The direct shear tests of one series; BRO holds one per interval. */
export function DirectShearDisplay({
  specimens,
  baseFilename,
}: DirectShearDisplayProps) {
  const { t } = useTranslation();
  const tests = useMemo(
    () => specimens.map((specimen) => specimen.test),
    [specimens],
  );

  return (
    <div className="border border-gray-5 rounded-sm p-4">
      <h4 className="font-medium mbe-3">{t("directShearTests")}</h4>
      <SeriesHeading specimens={specimens} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mbe-4">
        <div>
          <h5 className="text-sm font-medium mbe-2 text-center">
            {t("shearStressVsDisplacement")}
          </h5>
          <PlotFigure
            render={() => buildStressStrainPlot(tests, t as TranslateFunction)}
            deps={[tests, t]}
            filename={`${baseFilename}-stress-strain`}
          />
        </div>
        <div>
          <h5 className="text-sm font-medium mbe-2 text-center">
            {t("stressPaths")}
          </h5>
          <PlotFigure
            render={() => buildStressPathPlot(tests, t as TranslateFunction)}
            deps={[tests, t]}
            filename={`${baseFilename}-stress-path`}
          />
        </div>
      </div>

      <div className="space-y-3">
        {specimens.map((specimen, index) => (
          <DirectShearDetails
            key={index}
            test={specimen.test}
            label={`${t("labSpecimen")} ${index + 1} (${specimenDepth(specimen)})`}
            color={CHART_COLORS[index % CHART_COLORS.length]}
          />
        ))}
      </div>
    </div>
  );
}

interface DirectShearDetailsProps {
  test: DirectShearDetermination;
  label: string;
  color: string | undefined;
}

/** The conditions and results of one direct shear test. */
function DirectShearDetails({ test, label, color }: DirectShearDetailsProps) {
  const { t } = useTranslation();
  const specimen = test.madeSpecimenForHorizontalDeformation;
  const consolidation = test.consolidationStageAtHorizontalDeformation;
  const records = test.shearStage.shearStressChangeDuringHorizontalDeformation;
  const consolidationStresses = consolidation.consolidationStep.map((step) =>
    formatQuantity(
      step.verticalStress,
      UNITS.consolidationStageAtHorizontalDeformation.consolidationStep
        .verticalStress,
    ),
  );
  const peak = findPeak(test);
  // The strength normalised by the consolidation stress, τmax / σ′vc
  const sigmaVc = consolidationStress(test);
  const strengthRatio =
    peak && sigmaVc !== null && sigmaVc > 0 ? peak.shearStress / sigmaVc : null;

  return (
    <div className="p-3 bg-gray-2 rounded-sm text-sm">
      <div className="flex items-center gap-2 mbe-2">
        <div
          aria-hidden="true"
          className="size-3 rounded-full"
          style={{ backgroundColor: color }}
        ></div>
        <span className="font-medium">
          {label}: {formatCode(test.determinationMethod)}
        </span>
      </div>

      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">
        <ConditionRows
          rows={[
            quantityRow(
              t("specimenDiameter"),
              test.beginDiameter,
              UNITS.beginDiameter,
            ),
            quantityRow(
              t("specimenHeight"),
              test.beginHeight,
              UNITS.beginHeight,
            ),
            booleanRow(t("drained"), test.drained, t),
            booleanRow(t("specimenDisturbed"), test.specimenDisturbed, t),
            quantityRow(
              t("deformationRate"),
              test.shearStage.deformationRate,
              UNITS.shearStage.deformationRate,
            ),
            peak && {
              label: `σ′v / ${t("peakShearStress")}`,
              value: `${formatQuantity(peak.verticalStress, RECORD_UNITS.verticalStress, 1)} / ${formatQuantity(peak.shearStress, RECORD_UNITS.shearStress, 1)}`,
            },
            strengthRatio !== null && {
              label: "τmax / σ′vc",
              value: strengthRatio.toFixed(2),
            },
            quantityRow(
              t("waterContent"),
              specimen?.waterContent,
              UNITS.madeSpecimenForHorizontalDeformation.waterContent,
              1,
            ),
            quantityRow(
              t("bulkDensity"),
              specimen?.volumetricMassDensity,
              UNITS.madeSpecimenForHorizontalDeformation.volumetricMassDensity,
              3,
            ),
            consolidationStresses.length > 0 && {
              label: t("consolidationSteps"),
              value: consolidationStresses.join(", "),
            },
            { label: t("dataPoints"), value: records.length },
          ]}
        />
      </dl>

      <TestConditions
        rows={[
          booleanRow(t("porousDiscWet"), test.porousDiscWet, t),
          booleanRow(
            t("apparatusDeformationApplied"),
            test.apparatusDeformationApplied,
            t,
          ),
          booleanRow(
            t("bearingFrictionCorrectionApplied"),
            test.bearingFrictionCorrectionApplied,
            t,
          ),
          booleanRow(
            t("specimenWaterSaturated"),
            test.specimenWaterSaturated,
            t,
          ),
          booleanRow(
            t("membraneCorrectionApplied"),
            test.membraneCorrectionApplied,
            t,
          ),
          booleanRow(t("pedestalFixed"), consolidation.pedestalFixed, t),
          booleanRow(
            t("activeHeightControl"),
            test.shearStage.activeHeightControl,
            t,
          ),
        ]}
      />
    </div>
  );
}

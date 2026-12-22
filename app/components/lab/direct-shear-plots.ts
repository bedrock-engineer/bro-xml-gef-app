import { BHRGT_UNITS, type BHRGT } from "@bedrock-engineer/bro-xml-parser";
import * as Plot from "@observablehq/plot";
import { formatQuantity, withUnit } from "~/util/format";
import {
  CHART_COLORS,
  createWatermarkMark,
  type TranslateFunction,
} from "~/util/plot-config";

type DirectShearDetermination =
  BHRGT.ShearStressChangeDuringHorizontalDeformationDetermination;

/** The units of the shear stage records, which both plots here draw from. */
const RECORD_UNITS =
  BHRGT_UNITS.boreholeSampleAnalysis.investigatedInterval
    .shearStressChangeDuringHorizontalDeformationDetermination.shearStage
    .shearStressChangeDuringHorizontalDeformation;

/** The shear stage record with the highest shear stress, null without records. */
export function findPeak(
  test: DirectShearDetermination,
): BHRGT.ShearStressAtSpecificDeformation | null {
  let peak: BHRGT.ShearStressAtSpecificDeformation | null = null;
  for (const record of test.shearStage
    .shearStressChangeDuringHorizontalDeformation) {
    if (peak === null || record.shearStress > peak.shearStress) {
      peak = record;
    }
  }
  return peak;
}

/**
 * Build the shear-stress vs shear-strain curves of the shear stages, one line
 * per test. Returns null when no test has records.
 */
export function buildStressStrainPlot(
  tests: ReadonlyArray<DirectShearDetermination>,
  t: TranslateFunction,
): (SVGSVGElement | HTMLElement) | null {
  if (
    tests.every(
      (test) =>
        test.shearStage.shearStressChangeDuringHorizontalDeformation.length ===
        0,
    )
  ) {
    return null;
  }

  return Plot.plot({
    width: 500,
    height: 350,
    style: { backgroundColor: "white" },
    x: {
      label: withUnit(t("shearStrainAxisLabel"), RECORD_UNITS.shearStrain),
      grid: true,
    },
    y: {
      label: withUnit(t("shearStressAxisLabel"), RECORD_UNITS.shearStress),
      grid: true,
    },
    marks: [
      Plot.frame(),
      ...tests.map((test, index) =>
        Plot.line(
          test.shearStage.shearStressChangeDuringHorizontalDeformation,
          {
            x: "shearStrain",
            y: "shearStress",
            stroke: CHART_COLORS[index % CHART_COLORS.length],
            strokeWidth: 2,
          },
        ),
      ),
      createWatermarkMark(t("chartWatermark"), {
        frameAnchor: "top-right",
        dx: -5,
        dy: 5,
      }),
    ],
  });
}

/**
 * The vertical stress the specimen was consolidated under, σ′vc: that of the
 * last consolidation step. Null without steps.
 */
export function consolidationStress(
  test: DirectShearDetermination,
): number | null {
  const steps =
    test.consolidationStageAtHorizontalDeformation.consolidationStep;
  const last = steps.toSorted((a, b) => a.stepNumber - b.stepNumber).at(-1);
  return last?.verticalStress ?? null;
}

/**
 * Build the stress paths of the shear stages (shear stress vs effective
 * vertical stress), one per test, with its peak marked. BRO's direct shear is
 * a direct simple shear test at constant height (catalogue 6.3.72), so it
 * simulates undrained shearing: σ′v changes as the specimen would contract or
 * dilate, and the path shows how. Returns null when no test has records.
 */
export function buildStressPathPlot(
  tests: ReadonlyArray<DirectShearDetermination>,
  t: TranslateFunction,
): (SVGSVGElement | HTMLElement) | null {
  const records = tests.map(
    (test) => test.shearStage.shearStressChangeDuringHorizontalDeformation,
  );
  if (records.every((testRecords) => testRecords.length === 0)) {
    return null;
  }

  const sigmaMax =
    Math.max(...records.flat().map((record) => record.verticalStress)) * 1.05;
  return Plot.plot({
    width: 500,
    height: 350,
    style: { backgroundColor: "white" },
    x: {
      label: withUnit(
        t("verticalStressAxisLabel"),
        RECORD_UNITS.verticalStress,
      ),
      domain: [0, sigmaMax],
      grid: true,
    },
    y: {
      label: withUnit(t("shearStressAxisLabel"), RECORD_UNITS.shearStress),
      grid: true,
    },
    marks: [
      Plot.frame(),
      ...records.map((testRecords, index) =>
        Plot.line(testRecords, {
          x: "verticalStress",
          y: "shearStress",
          stroke: CHART_COLORS[index % CHART_COLORS.length],
          strokeWidth: 2,
        }),
      ),
      ...tests.map((test, index) => {
        const peak = findPeak(test);
        return Plot.dot(peak ? [peak] : [], {
          x: "verticalStress",
          y: "shearStress",
          fill: CHART_COLORS[index % CHART_COLORS.length],
          r: 4,
          title: (record: BHRGT.ShearStressAtSpecificDeformation) =>
            `${t("peakShearStress")}: ${formatQuantity(record.shearStress, RECORD_UNITS.shearStress, 1)}`,
        });
      }),
      createWatermarkMark(t("chartWatermark"), {
        frameAnchor: "top-right",
        dx: -5,
        dy: 5,
      }),
    ],
  });
}

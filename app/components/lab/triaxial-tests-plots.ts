import { BHRGT_UNITS, type BHRGT } from "@bedrock-engineer/bro-xml-parser";
import * as Plot from "@observablehq/plot";
import { formatQuantity, withUnit } from "~/util/format";
import {
  CHART_COLORS,
  createWatermarkMark,
  groupByTest,
  type TranslateFunction,
} from "~/util/plot-config";

/** The units of the load-stage records, which every plot here draws from. */
const RECORD_UNITS =
  BHRGT_UNITS.boreholeSampleAnalysis.investigatedInterval
    .shearStressChangeDuringLoadingDetermination.loadStage
    .shearStressChangeDuringLoading;

/** The cohesion is a shear stress, in the unit of the records' shear stress. */
const STRESS_UNIT = RECORD_UNITS.shearStress;

interface MohrCircleData {
  sigma3: number; // minor effective principal stress at failure, σ′v − 2τ
  sigma1: number; // major effective principal stress at failure, σ′v
  color: string;
  testIndex: number;
}

/** The load-stage record with the highest shear stress, null without records. */
export function findPeak(
  test: BHRGT.ShearStressChangeDuringLoadingDetermination,
): BHRGT.ShearStressAtSpecificLoad | null {
  let peak: BHRGT.ShearStressAtSpecificLoad | null = null;
  for (const record of test.loadStage.shearStressChangeDuringLoading) {
    if (peak === null || record.shearStress > peak.shearStress) {
      peak = record;
    }
  }
  return peak;
}

/**
 * Whether the records follow BRO's definitions of their stresses (catalogue
 * 6.3.63): the effective vertical stress σ′v (= σ′₁) and the shear stress
 * τ = (σ′₁ − σ′₃)/2, half the difference of the vertical and horizontal stress.
 * Then σ′₃ = σ′v − 2τ, an effective stress, which cannot be clearly negative.
 * Some files hold other quantities in these columns (the deviator stress and
 * the mean effective stress), which puts σ′₃ far below zero at peak. The
 * tolerance allows for measurement noise near σ′₃ = 0. A test without records
 * has nothing that breaks them.
 */
export function followsStressDefinitions(
  test: BHRGT.ShearStressChangeDuringLoadingDetermination,
): boolean {
  const peak = findPeak(test);
  if (peak === null) {
    return true;
  }
  const tolerance = Math.max(2, 0.02 * peak.verticalStress);
  return peak.verticalStress - 2 * peak.shearStress >= -tolerance;
}

/**
 * The tests whose stress records can be drawn: those that follow BRO's
 * definitions. The others keep their place, as null, so each test keeps its
 * index and color.
 */
function drawableTests(
  tests: Array<BHRGT.ShearStressChangeDuringLoadingDetermination>,
): Array<BHRGT.ShearStressChangeDuringLoadingDetermination | null> {
  return tests.map((test) => (followsStressDefinitions(test) ? test : null));
}

/**
 * Derive the Mohr-circle endpoints at peak shear stress per test, σ′₁ = σ′v
 * and σ′₃ = σ′v − 2τ (see `followsStressDefinitions`). The pore water pressure
 * difference is already in them. Tests that break the definitions get none.
 */
export function computeMohrCircles(
  tests: Array<BHRGT.ShearStressChangeDuringLoadingDetermination>,
): Array<MohrCircleData> {
  return drawableTests(tests)
    .map((test, testIndex) => {
      const peak = test && findPeak(test);
      if (peak === null || peak.shearStress <= 0) {
        return null;
      }

      return {
        sigma3: peak.verticalStress - 2 * peak.shearStress,
        sigma1: peak.verticalStress,
        color: CHART_COLORS[testIndex % CHART_COLORS.length],
        testIndex,
      };
    })
    .filter((c): c is MohrCircleData => c !== null);
}

interface MohrEnvelope {
  /** Cohesion intercept c, in the records' stress unit */
  cohesion: number;
  /** Friction angle φ (degrees) */
  phi: number;
  /** tan(φ) — slope of the envelope in τ-σ space */
  tanPhi: number;
}

/**
 * Fit a Mohr-Coulomb envelope tangent to the circles by linear regression in
 * s′-t space (s′ = (σ′₁+σ′₃)/2, t = (σ′₁-σ′₃)/2): sin φ′ = slope,
 * c′ = intercept/cos φ′. A negative cohesion is clamped by refitting
 * through the origin. Returns null when there are fewer than two circles or
 * the fit is degenerate (slope outside (0, 1)).
 */
function fitMohrEnvelope(
  mohrCircles: Array<MohrCircleData>,
): MohrEnvelope | null {
  if (mohrCircles.length < 2) {
    return null;
  }

  const points = mohrCircles.map((c) => ({
    s: (c.sigma1 + c.sigma3) / 2,
    t: (c.sigma1 - c.sigma3) / 2,
  }));

  const n = points.length;
  const sumS = points.reduce((sum, p) => sum + p.s, 0);
  const sumT = points.reduce((sum, p) => sum + p.t, 0);
  const sumST = points.reduce((sum, p) => sum + p.s * p.t, 0);
  const sumS2 = points.reduce((sum, p) => sum + p.s * p.s, 0);

  const denom = n * sumS2 - sumS * sumS;
  if (denom === 0) {
    return null;
  }

  let sinPhi = (n * sumST - sumS * sumT) / denom;
  let intercept = (sumT * sumS2 - sumS * sumST) / denom;

  if (intercept < 0 && sumS2 > 0) {
    intercept = 0;
    sinPhi = sumST / sumS2;
  }

  if (sinPhi <= 0 || sinPhi >= 1) {
    return null;
  }

  const phiRad = Math.asin(sinPhi);
  return {
    cohesion: intercept / Math.cos(phiRad),
    phi: (phiRad * 180) / Math.PI,
    tanPhi: Math.tan(phiRad),
  };
}

/**
 * Build the shear-stress vs vertical-strain curves, one line per test that
 * follows BRO's stress definitions. Returns null when no such test has records.
 */
export function buildTriaxialStressStrainPlot(
  tests: Array<BHRGT.ShearStressChangeDuringLoadingDetermination>,
  t: TranslateFunction,
): (SVGSVGElement | HTMLElement) | null {
  const allData = drawableTests(tests).flatMap((test, testIndex) =>
    (test?.loadStage.shearStressChangeDuringLoading ?? []).map((record) => ({
      strain: record.verticalStrain,
      stress: record.shearStress,
      testIndex,
    })),
  );

  if (allData.length === 0) {
    return null;
  }

  const testGroups = groupByTest(tests, allData);

  return Plot.plot({
    width: 500,
    height: 350,
    style: { backgroundColor: "white" },
    x: {
      label: withUnit(
        t("verticalStrainAxisLabel"),
        RECORD_UNITS.verticalStrain,
      ),
      grid: true,
    },
    y: {
      label: withUnit(t("shearStressAxisLabel"), RECORD_UNITS.shearStress),
      grid: true,
    },
    marks: [
      Plot.frame(),
      ...testGroups.map((group) =>
        Plot.line(group, {
          x: "strain",
          y: "stress",
          stroke:
            CHART_COLORS[(group[0]?.testIndex ?? 0) % CHART_COLORS.length],
          strokeWidth: 2,
        }),
      ),
      createWatermarkMark(t("chartWatermark"), {
        frameAnchor: "top-right",
        dx: -5,
        dy: 5,
      }),
    ],
  });
}

const MOHR_PLOT_WIDTH = 500;
const MOHR_PLOT_HEIGHT = 350;
// Fixed margins so the data area's aspect ratio is known exactly — required
// for the equal-scaling domain math (Plot's implicit margins would skew it)
const MOHR_PLOT_MARGINS = { left: 40, right: 20, top: 20, bottom: 30 };

/** Sample the top half of a Mohr circle given its endpoints on the σ-axis. */
function semicirclePoints(
  sigmaMin: number,
  sigmaMax: number,
): Array<{ x: number; y: number }> {
  const center = (sigmaMax + sigmaMin) / 2;
  const radius = (sigmaMax - sigmaMin) / 2;
  const points: Array<{ x: number; y: number }> = [];
  for (let angle = 0; angle <= Math.PI; angle += Math.PI / 50) {
    points.push({
      x: center + radius * Math.cos(angle),
      y: radius * Math.sin(angle),
    });
  }
  return points;
}

/**
 * Build the Mohr-circle diagram (shear stress vs effective normal stress), one
 * circle per test at peak shear stress. With `fitEnvelope` and two or more
 * circles the fitted Mohr-Coulomb envelope is drawn and annotated; an
 * unconsolidated undrained series has none, as its circles share one effective
 * stress state and its result is the undrained shear strength.
 * The axis domains are sized so the circles render with equal visual scaling.
 * Returns null when there are no circles.
 */
export function buildTriaxialMohrCirclesPlot(
  mohrCircles: Array<MohrCircleData>,
  fitEnvelope: boolean,
  t: TranslateFunction,
): (SVGSVGElement | HTMLElement) | null {
  if (mohrCircles.length === 0) {
    return null;
  }

  const envelope = fitEnvelope ? fitMohrEnvelope(mohrCircles) : null;

  // Size domains for equal visual scaling (so circles appear circular).
  // The σ-axis starts at 0, or further left to show the whole of a circle
  // whose σ′₃ is slightly negative, within the noise `followsStressDefinitions`
  // allows.
  const plotAspect =
    (MOHR_PLOT_HEIGHT - MOHR_PLOT_MARGINS.top - MOHR_PLOT_MARGINS.bottom) /
    (MOHR_PLOT_WIDTH - MOHR_PLOT_MARGINS.left - MOHR_PLOT_MARGINS.right);
  const dataMaxSigma = Math.max(...mohrCircles.map((c) => c.sigma1)) * 1.1;
  const lowestSigma = Math.min(0, ...mohrCircles.map((c) => c.sigma3));
  // Pad only a negative end, so the leftmost circle is not drawn on the frame.
  const dataMinSigma =
    lowestSigma < 0 ? lowestSigma - (dataMaxSigma - lowestSigma) * 0.05 : 0;
  const dataMaxTau =
    Math.max(...mohrCircles.map((c) => (c.sigma1 - c.sigma3) / 2)) * 1.2;

  const xDomainMin = dataMinSigma;
  let xDomainMax: number;
  let yDomainMax: number;

  if (dataMaxTau <= (dataMaxSigma - xDomainMin) * plotAspect) {
    // x constraint is binding
    xDomainMax = dataMaxSigma;
    yDomainMax = (dataMaxSigma - xDomainMin) * plotAspect;
  } else {
    // y constraint is binding
    yDomainMax = dataMaxTau;
    xDomainMax = xDomainMin + dataMaxTau / plotAspect;
  }

  return Plot.plot({
    width: MOHR_PLOT_WIDTH,
    height: MOHR_PLOT_HEIGHT,
    marginLeft: MOHR_PLOT_MARGINS.left,
    marginRight: MOHR_PLOT_MARGINS.right,
    marginTop: MOHR_PLOT_MARGINS.top,
    marginBottom: MOHR_PLOT_MARGINS.bottom,
    style: { backgroundColor: "white" },
    x: {
      label: withUnit(
        t("mohrNormalStressAxisLabel"),
        RECORD_UNITS.verticalStress,
      ),
      domain: [xDomainMin, xDomainMax],
      grid: true,
    },
    y: {
      label: withUnit(t("shearStressAxisLabel"), RECORD_UNITS.shearStress),
      domain: [0, yDomainMax],
      grid: true,
    },
    marks: [
      Plot.frame(),
      // Fitted Mohr-Coulomb envelope: τ = c + σ·tan(φ)
      ...(envelope
        ? [
            Plot.line(
              [
                {
                  x: xDomainMin,
                  y: envelope.cohesion + envelope.tanPhi * xDomainMin,
                },
                {
                  x: xDomainMax,
                  y: envelope.cohesion + envelope.tanPhi * xDomainMax,
                },
              ],
              {
                x: "x",
                y: "y",
                stroke: "#6b7280",
                strokeWidth: 1.5,
                strokeDasharray: "6,3",
                clip: true,
              },
            ),
            Plot.text(
              [
                `c′ = ${formatQuantity(envelope.cohesion, STRESS_UNIT, 1)}, φ′ = ${envelope.phi.toFixed(1)}°`,
              ],
              {
                frameAnchor: "top-left",
                dx: 10,
                dy: 10,
                fill: "#374151",
                fontSize: 11,
                fontWeight: "bold",
              },
            ),
          ]
        : []),
      // Effective-stress circles
      ...mohrCircles.map((circle) =>
        Plot.line(semicirclePoints(circle.sigma3, circle.sigma1), {
          x: "x",
          y: "y",
          stroke: circle.color,
          strokeWidth: 2,
        }),
      ),
      // Mark σ3 and σ1 points on x-axis
      ...mohrCircles.flatMap((circle) => [
        Plot.dot([{ x: circle.sigma3, y: 0 }], {
          x: "x",
          y: "y",
          fill: circle.color,
          r: 5,
        }),
        Plot.dot([{ x: circle.sigma1, y: 0 }], {
          x: "x",
          y: "y",
          fill: circle.color,
          r: 5,
        }),
      ]),
      // Label σ′3 values
      ...mohrCircles.map((circle) =>
        Plot.text(
          [
            {
              x: circle.sigma3,
              y: -yDomainMax * 0.05,
              text: `σ′₃=${Number.parseFloat(circle.sigma3.toFixed(1))}`,
            },
          ],
          {
            x: "x",
            y: "y",
            text: "text",
            fontSize: 9,
            fill: circle.color,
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
 * Build the effective-stress paths in s′-t space (t = τ = (σ′₁−σ′₃)/2,
 * s′ = (σ′₁+σ′₃)/2 = σ′v − τ), one path per test from its load-stage records.
 * BRO's vertical stress is effective, so no pore pressure is needed. Tests
 * that break BRO's stress definitions are left out. Returns null when no test
 * has records to draw.
 */
export function buildStressPathPlot(
  tests: Array<BHRGT.ShearStressChangeDuringLoadingDetermination>,
  t: TranslateFunction,
): (SVGSVGElement | HTMLElement) | null {
  const allData: Array<{ s: number; t: number; testIndex: number }> = [];

  for (const [testIndex, test] of drawableTests(tests).entries()) {
    for (const record of test?.loadStage.shearStressChangeDuringLoading ?? []) {
      allData.push({
        s: record.verticalStress - record.shearStress,
        t: record.shearStress,
        testIndex,
      });
    }
  }

  if (allData.length === 0) {
    return null;
  }

  const testGroups = groupByTest(tests, allData);

  // Equal kPa-per-pixel scaling on both axes, like the Mohr diagram: the slope
  // of a path (and of the failure line it approaches, sin φ′) is physically
  // meaningful, so unequal axis scales would misrepresent it.
  const plotAspect =
    (MOHR_PLOT_HEIGHT - MOHR_PLOT_MARGINS.top - MOHR_PLOT_MARGINS.bottom) /
    (MOHR_PLOT_WIDTH - MOHR_PLOT_MARGINS.left - MOHR_PLOT_MARGINS.right);
  const xDomainMin = Math.min(0, ...allData.map((d) => d.s));
  const dataMaxS = Math.max(...allData.map((d) => d.s)) * 1.05;
  const dataMaxT = Math.max(...allData.map((d) => d.t)) * 1.1;

  let xDomainMax: number;
  let yDomainMax: number;
  if (dataMaxT <= (dataMaxS - xDomainMin) * plotAspect) {
    xDomainMax = dataMaxS;
    yDomainMax = (dataMaxS - xDomainMin) * plotAspect;
  } else {
    yDomainMax = dataMaxT;
    xDomainMax = xDomainMin + dataMaxT / plotAspect;
  }

  return Plot.plot({
    width: MOHR_PLOT_WIDTH,
    height: MOHR_PLOT_HEIGHT,
    marginLeft: MOHR_PLOT_MARGINS.left,
    marginRight: MOHR_PLOT_MARGINS.right,
    marginTop: MOHR_PLOT_MARGINS.top,
    marginBottom: MOHR_PLOT_MARGINS.bottom,
    style: { backgroundColor: "white" },
    x: {
      // s′ = σ′v − τ, in the unit of the records' vertical stress
      label: withUnit(
        t("meanEffectiveStressAxisLabel"),
        RECORD_UNITS.verticalStress,
      ),
      domain: [xDomainMin, xDomainMax],
      grid: true,
    },
    y: {
      // t = τ, the records' shear stress
      label: withUnit(t("stressPathTAxisLabel"), RECORD_UNITS.shearStress),
      domain: [0, yDomainMax],
      grid: true,
    },
    marks: [
      Plot.frame(),
      ...testGroups.map((group) =>
        Plot.line(group, {
          x: "s",
          y: "t",
          stroke:
            CHART_COLORS[(group[0]?.testIndex ?? 0) % CHART_COLORS.length],
          strokeWidth: 2,
        }),
      ),
      // Mark the end (failure) point of each path
      ...testGroups.map((group) =>
        Plot.dot(group.slice(-1), {
          x: "s",
          y: "t",
          fill: CHART_COLORS[(group[0]?.testIndex ?? 0) % CHART_COLORS.length],
          r: 4,
        }),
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
 * Build the pore-water-pressure-difference vs vertical-strain curves for
 * undrained tests, one line per test. Returns null when no test records it.
 */
export function buildPorePressureStrainPlot(
  tests: Array<BHRGT.ShearStressChangeDuringLoadingDetermination>,
  t: TranslateFunction,
): (SVGSVGElement | HTMLElement) | null {
  const allData: Array<{
    strain: number;
    porePressure: number;
    testIndex: number;
  }> = [];

  for (const [testIndex, test] of tests.entries()) {
    for (const record of test.loadStage.shearStressChangeDuringLoading) {
      if (record.poreWaterPressureDifference !== null) {
        allData.push({
          strain: record.verticalStrain,
          porePressure: record.poreWaterPressureDifference,
          testIndex,
        });
      }
    }
  }

  if (allData.length === 0) {
    return null;
  }

  const testGroups = groupByTest(tests, allData);

  return Plot.plot({
    width: 500,
    height: 350,
    style: { backgroundColor: "white" },
    x: {
      label: withUnit(
        t("verticalStrainAxisLabel"),
        RECORD_UNITS.verticalStrain,
      ),
      grid: true,
    },
    y: {
      label: withUnit(
        t("excessPorePressureAxisLabel"),
        RECORD_UNITS.poreWaterPressureDifference,
      ),
      grid: true,
    },
    marks: [
      Plot.frame(),
      ...testGroups.map((group) =>
        Plot.line(group, {
          x: "strain",
          y: "porePressure",
          stroke:
            CHART_COLORS[(group[0]?.testIndex ?? 0) % CHART_COLORS.length],
          strokeWidth: 2,
        }),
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
 * Build the volumetric-change vs vertical-strain curves of drained tests, one
 * line per test. BRO's volumetric change is (V₀ − V) / V₀, so it is positive
 * where the specimen contracts. Returns null when no record has one.
 */
export function buildVolumetricChangeStrainPlot(
  tests: Array<BHRGT.ShearStressChangeDuringLoadingDetermination>,
  t: TranslateFunction,
): (SVGSVGElement | HTMLElement) | null {
  const allData: Array<{
    strain: number;
    volumetricChange: number;
    testIndex: number;
  }> = [];

  for (const [testIndex, test] of tests.entries()) {
    for (const record of test.loadStage.shearStressChangeDuringLoading) {
      if (record.volumetricChange !== null) {
        allData.push({
          strain: record.verticalStrain,
          volumetricChange: record.volumetricChange,
          testIndex,
        });
      }
    }
  }

  if (allData.length === 0) {
    return null;
  }

  const testGroups = groupByTest(tests, allData);

  return Plot.plot({
    width: 500,
    height: 350,
    style: { backgroundColor: "white" },
    x: {
      label: withUnit(
        t("verticalStrainAxisLabel"),
        RECORD_UNITS.verticalStrain,
      ),
      grid: true,
    },
    y: {
      label: withUnit(
        t("volumetricChangeAxisLabel"),
        RECORD_UNITS.volumetricChange,
      ),
      grid: true,
    },
    marks: [
      Plot.frame(),
      Plot.ruleY([0], { stroke: "#9ca3af" }),
      ...testGroups.map((group) =>
        Plot.line(group, {
          x: "strain",
          y: "volumetricChange",
          stroke:
            CHART_COLORS[(group[0]?.testIndex ?? 0) % CHART_COLORS.length],
          strokeWidth: 2,
        }),
      ),
      createWatermarkMark(t("chartWatermark"), {
        frameAnchor: "top-right",
        dx: -5,
        dy: 5,
      }),
    ],
  });
}

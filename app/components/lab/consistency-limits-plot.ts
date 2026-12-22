import { BHRGT_UNITS, type BHRGT } from "@bedrock-engineer/bro-xml-parser";
import * as Plot from "@observablehq/plot";
import { formatQuantity, withUnit } from "~/util/format";
import {
  createWatermarkMark,
  type TranslateFunction,
} from "~/util/plot-config";

const UNITS =
  BHRGT_UNITS.boreholeSampleAnalysis.investigatedInterval
    .consistencyLimitsDetermination;
const POINT_UNITS = UNITS.plasticityAtSpecificWaterContent;
const DEPTH_UNIT =
  BHRGT_UNITS.boreholeSampleAnalysis.investigatedInterval.beginDepth;

// A-line: PI = 0.73 * (LL - 20)
const aLine = (ll: number) => 0.73 * (ll - 20);
// U-line: PI = 0.9 * (LL - 8)
const uLine = (ll: number) => 0.9 * (ll - 8);

/** A sample's point on the plasticity chart, with the interval it came from. */
export interface PlasticitySample {
  liquidLimit: number;
  plasticityIndex: number;
  beginDepth: number;
  endDepth: number;
}

/**
 * The plasticity chart point of a determination, null without a liquid limit.
 * A missing plasticity index is the liquid limit minus the plastic limit,
 * which BRO always holds.
 */
export function plasticitySample(
  data: BHRGT.ConsistencyLimitsDetermination,
  interval: BHRGT.InvestigatedInterval,
): PlasticitySample | null {
  if (data.liquidLimit === null) {
    return null;
  }
  return {
    liquidLimit: data.liquidLimit,
    plasticityIndex:
      data.plasticityIndex ?? data.liquidLimit - data.plasticLimit,
    beginDepth: interval.beginDepth,
    endDepth: interval.endDepth,
  };
}

const sampleDepth = (sample: PlasticitySample) =>
  (sample.beginDepth + sample.endDepth) / 2;

/**
 * Build the Casagrande plasticity chart (plasticity index vs liquid limit) with
 * the A-line, U-line and CL-ML band of ASTM D2487. With `colorByDepth` each
 * sample is colored by its depth, with a legend; otherwise the samples are
 * red. Returns null without samples.
 */
export function buildConsistencyLimitsPlot(
  samples: Array<PlasticitySample>,
  colorByDepth: boolean,
  t: TranslateFunction,
): (SVGSVGElement | HTMLElement) | null {
  if (samples.length === 0) {
    return null;
  }

  // The standard Casagrande frame, grown when a sample plots beyond it (very
  // high plasticity) so the point is never silently clipped away.
  const xMax = Math.max(110, ...samples.map((s) => s.liquidLimit * 1.1));
  const yMax = Math.max(60, ...samples.map((s) => s.plasticityIndex * 1.15));

  return Plot.plot({
    aspectRatio: 1,
    style: { backgroundColor: "white" },
    x: {
      domain: [0, xMax],
      label: withUnit(t("liquidLimitAxisLabel"), UNITS.liquidLimit),
      grid: true,
      ticks: 10,
    },
    y: {
      label: withUnit(t("plasticityIndexAxisLabel"), UNITS.plasticityIndex),
      ticks: 8,
      domain: [0, yMax],
      grid: true,
    },
    color: colorByDepth
      ? {
          type: "linear",
          scheme: "viridis",
          label: withUnit(t("depth"), DEPTH_UNIT),
          legend: true,
        }
      : undefined,
    marks: [
      Plot.frame(),
      // CL-ML band: PI 4 to 7, from the U-line to the A-line, whose sloping
      // part bounds it from below between LL 25.5 and PI 7
      Plot.areaY(
        [
          { ll: 16, low: 4 },
          { ll: 25.5, low: 4 },
          { ll: 7 / 0.73 + 20, low: 7 },
        ],
        { x: "ll", y1: "low", y2: 7, fill: "#e5e7eb" },
      ),
      Plot.text([{ x: 21, y: 5.5, text: "CL-ML" }], {
        x: "x",
        y: "y",
        text: "text",
        fontSize: 8,
        fill: "gray",
      }),
      // U-line
      Plot.line(
        [
          [16, 0],
          [16, 7],
          [74.5, uLine(74.5)],
        ],
        { strokeDasharray: "8", stroke: "lightgrey" },
      ),
      // Vertical separator at LL=50 (low/high plasticity boundary)
      Plot.ruleX([50]),
      // A-line
      Plot.line([
        [4, 4],
        [25.5, 4],
        [25.5, aLine(25.5)],
        [102, aLine(102)],
      ]),
      // Line labels
      Plot.text([{ x: 95, y: aLine(95) - 3, text: t("aLineLabel") }], {
        x: "x",
        y: "y",
        text: "text",
        fontSize: 10,
        fill: "gray",
      }),
      Plot.text([{ x: 62, y: uLine(62) + 5, text: t("uLineLabel") }], {
        x: "x",
        y: "y",
        text: "text",
        fontSize: 10,
        fill: "lightgrey",
      }),
      // Classification zone labels per ASTM D2487 Fig. 4: clays (C) above the
      // A-line, silts (M) below; organic soils (O) can plot in either zone
      Plot.text(
        [
          { x: 37, y: 20, text: "CL or OL" },
          { x: 72, y: 46, text: "CH or OH" },
          { x: 43, y: 7, text: "ML or OL" },
          { x: 82, y: 22, text: "MH or OH" },
        ],
        {
          x: "x",
          y: "y",
          text: "text",
          fontSize: 10,
          fill: "gray",
        },
      ),
      Plot.dot(samples, {
        x: "liquidLimit",
        y: "plasticityIndex",
        fill: colorByDepth ? sampleDepth : "red",
        stroke: "white",
        r: colorByDepth ? 5 : 4,
        title: (sample: PlasticitySample) =>
          `${sample.beginDepth.toFixed(2)} – ${formatQuantity(sample.endDepth, DEPTH_UNIT, 2)}\nLL ${formatQuantity(sample.liquidLimit, UNITS.liquidLimit, 1)}, PI ${formatQuantity(sample.plasticityIndex, UNITS.plasticityIndex, 1)}`,
        tip: colorByDepth,
      }),
      createWatermarkMark(t("chartWatermark"), {
        frameAnchor: "top-right",
        dx: -5,
        dy: 5,
      }),
    ],
  });
}

/**
 * The cone penetration at which the water content is the liquid limit
 * (ISO 17892-12): 20 mm for the 80 g, 30° cone, 10 mm for the 60 g, 60° cone.
 * BRO's code list names the 30° cone Swedish and the 60° cone English, the
 * other way round from common usage, so the codes are matched by their angle.
 */
const CONE_LIQUID_LIMIT_PENETRATION: Record<string, number> = {
  zweedseConus30graden: 20,
  engelseConus60graden: 10,
};

/** The Casagrande cup's liquid limit is the water content at 25 falls. */
const CASAGRANDE_LIQUID_LIMIT_FALLS = 25;

interface FlowPoint {
  x: number;
  waterContent: number;
}

/** Least-squares line y = a + b·x, null with fewer than two distinct x. */
function fitLine(
  points: Array<{ x: number; y: number }>,
): { a: number; b: number } | null {
  const n = points.length;
  const sumX = points.reduce((sum, p) => sum + p.x, 0);
  const sumY = points.reduce((sum, p) => sum + p.y, 0);
  const sumXY = points.reduce((sum, p) => sum + p.x * p.y, 0);
  const sumX2 = points.reduce((sum, p) => sum + p.x * p.x, 0);
  const denom = n * sumX2 - sumX * sumX;
  if (n < 2 || denom === 0) {
    return null;
  }
  const b = (n * sumXY - sumX * sumY) / denom;
  return { a: (sumY - b * sumX) / n, b };
}

/**
 * Build the flow curve of the liquid limit test: water content against the
 * cone penetration (fall cone), or against the number of falls on a log axis
 * (Casagrande cup), with the best straight line through the measurements and
 * the reported liquid limit marked at the reference penetration or 25 falls.
 * Fall cone records with no penetration are the lab's other water contents
 * (such as the plastic limit), not cone measurements, and are left out.
 * Returns null with fewer than two measurements.
 */
export function buildFlowCurvePlot(
  data: BHRGT.ConsistencyLimitsDetermination,
  t: TranslateFunction,
): (SVGSVGElement | HTMLElement) | null {
  const points = data.plasticityAtSpecificWaterContent;
  const cone = points.flatMap((point): Array<FlowPoint> =>
    point.penetrationDepth !== null && point.penetrationDepth > 0
      ? [{ x: point.penetrationDepth, waterContent: point.waterContent }]
      : [],
  );
  const casagrande = points.flatMap((point): Array<FlowPoint> =>
    point.numberOfFalls !== null && point.numberOfFalls > 0
      ? [{ x: point.numberOfFalls, waterContent: point.waterContent }]
      : [],
  );
  const isCone = cone.length >= casagrande.length;
  const flow = isCone ? cone : casagrande;
  if (flow.length < 2) {
    return null;
  }

  const reference = isCone
    ? (CONE_LIQUID_LIMIT_PENETRATION[data.conusType?.code ?? ""] ?? null)
    : CASAGRANDE_LIQUID_LIMIT_FALLS;
  // Casagrande's straight line is in log N
  const toLine = (x: number) => (isCone ? x : Math.log10(x));
  const fit = fitLine(
    flow.map((point) => ({ x: toLine(point.x), y: point.waterContent })),
  );
  const xs = [
    ...flow.map((point) => point.x),
    ...(reference ? [reference] : []),
  ];
  const xMin = Math.min(...xs);
  const xMax = Math.max(...xs);
  const fitPoints = fit
    ? Array.from({ length: 21 }, (_, index) => {
        const x = isCone
          ? xMin + ((xMax - xMin) * index) / 20
          : xMin * (xMax / xMin) ** (index / 20);
        return { x, waterContent: fit.a + fit.b * toLine(x) };
      })
    : [];
  const liquidLimit =
    reference !== null && data.liquidLimit !== null
      ? [{ x: reference, waterContent: data.liquidLimit }]
      : [];

  return Plot.plot({
    width: 400,
    height: 300,
    style: { backgroundColor: "white" },
    x: isCone
      ? {
          label: withUnit(
            t("conePenetrationAxisLabel"),
            POINT_UNITS.penetrationDepth,
          ),
          grid: true,
        }
      : {
          type: "log",
          label: t("numberOfFallsAxisLabel"),
          tickFormat: "~g",
          grid: true,
        },
    y: {
      label: withUnit(t("waterContent"), POINT_UNITS.waterContent),
      grid: true,
    },
    marks: [
      Plot.frame(),
      ...(liquidLimit.length > 0
        ? [
            Plot.ruleX(liquidLimit, {
              x: "x",
              stroke: "#9ca3af",
              strokeDasharray: "4,4",
            }),
            Plot.ruleY(liquidLimit, {
              y: "waterContent",
              stroke: "#9ca3af",
              strokeDasharray: "4,4",
            }),
          ]
        : []),
      Plot.line(fitPoints, {
        x: "x",
        y: "waterContent",
        stroke: "#6b7280",
        strokeWidth: 1.5,
      }),
      Plot.dot(flow, {
        x: "x",
        y: "waterContent",
        fill: "#2563eb",
        r: 4,
      }),
      Plot.dot(liquidLimit, {
        x: "x",
        y: "waterContent",
        fill: "red",
        r: 5,
      }),
      Plot.text(liquidLimit, {
        x: "x",
        y: "waterContent",
        text: (point: FlowPoint) =>
          `LL = ${formatQuantity(point.waterContent, UNITS.liquidLimit, 1)}`,
        dx: 8,
        dy: -8,
        textAnchor: "start",
        fontSize: 10,
        fill: "#374151",
      }),
      createWatermarkMark(t("chartWatermark"), {
        frameAnchor: "top-right",
        dx: -5,
        dy: 5,
      }),
    ],
  });
}

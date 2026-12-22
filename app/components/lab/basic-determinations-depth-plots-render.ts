import { BHRGT_UNITS, type BHRGT } from "@bedrock-engineer/bro-xml-parser";
import * as Plot from "@observablehq/plot";
import {
  createWatermarkMark,
  depthYAxis,
  type TranslateFunction,
} from "~/util/plot-config";
import { nestPlots, type NestedPlotPanel } from "~/util/nest-plots";
import { formatQuantity, formatUom, withUnit } from "~/util/format";

const DEPTH_UNIT =
  BHRGT_UNITS.boreholeSampleAnalysis.investigatedInterval.beginDepth;

export interface DeterminationConfig {
  key: string;
  getValue: (d: BHRGT.InvestigatedInterval) => number | null | undefined;
  domain: [number, number];
  label: string;
  /** BRO's unit code for the value ("%", "g/cm3"). */
  unit: string;
  ticks: number;
  /** A log value axis, for values spanning decades (permeability) */
  log?: boolean;
  /** The value as text, in tooltips and the summary table; two decimals by default */
  format?: (value: number) => string;
}

/** A determination's value as text, without its unit. */
export function formatDeterminationValue(
  det: DeterminationConfig,
  value: number,
): string {
  return det.format ? det.format(value) : value.toFixed(2);
}

/** A determination value placed on the depth axis. */
interface PlottablePoint {
  value: number;
  beginDepth: number;
  endDepth: number;
}

/** A determination's value with its unit, as `formatQuantity` writes it. */
function withUnitValue(det: DeterminationConfig, value: number): string {
  return det.format
    ? `${det.format(value)} ${formatUom(det.unit) ?? ""}`.trim()
    : (formatQuantity(value, det.unit, 2) ?? "");
}

const FIRST_COL_WIDTH = 200;
const OTHER_COL_WIDTH = 160;
const FIRST_MARGIN_LEFT = 50;
const OTHER_MARGIN_LEFT = 10;
const MARGIN_RIGHT = 5;
const PLOT_HEIGHT = 400;

interface BuildDepthProfilesOptions {
  intervals: Array<BHRGT.InvestigatedInterval>;
  determinations: Array<DeterminationConfig>;
  maxDepth: number;
  t: TranslateFunction;
}

/**
 * Build a combined depth-profile figure: one narrow Plot column per available
 * determination, sharing a single depth axis, nested into one parent SVG.
 * Returns null when there are no determinations to plot.
 */
export function buildDepthProfilesPlot({
  intervals,
  determinations,
  maxDepth,
  t,
}: BuildDepthProfilesOptions): (SVGSVGElement | HTMLElement) | null {
  if (determinations.length === 0) {
    return null;
  }

  const panels = determinations.map((det, index): NestedPlotPanel => {
    const isFirst = index === 0;
    const colWidth = isFirst ? FIRST_COL_WIDTH : OTHER_COL_WIDTH;

    const dataPoints = intervals.flatMap((interval): Array<PlottablePoint> => {
      const value = det.getValue(interval);
      // A log axis cannot show a value that is not positive
      return value == null || (det.log && value <= 0)
        ? []
        : [
            {
              value,
              beginDepth: interval.beginDepth,
              endDepth: interval.endDepth,
            },
          ];
    });

    if (dataPoints.length === 0) {
      return { plot: null, width: colWidth };
    }

    // Auto-extend the domain when data falls outside the configured range in
    // either direction (e.g. peat with bulk density < 1 g/cm³, or water
    // content > 100%), so no point is clipped away.
    const values = dataPoints.map((d) => d.value);
    const maxValue = Math.max(...values);
    const minValue = Math.min(...values);
    const xDomain: [number, number] = [
      minValue < det.domain[0] ? minValue * 0.9 : det.domain[0],
      maxValue > det.domain[1] ? maxValue * 1.1 : det.domain[1],
    ];

    const childPlot = Plot.plot({
      width: colWidth,
      height: PLOT_HEIGHT,
      style: { backgroundColor: "transparent" },
      marginLeft: isFirst ? FIRST_MARGIN_LEFT : OTHER_MARGIN_LEFT,
      marginRight: MARGIN_RIGHT,
      marginTop: 30,
      marginBottom: 50,
      x: {
        ...(det.log ? { type: "log" as const, tickFormat: ".0e" } : {}),
        domain: xDomain,
        label: withUnit(det.label, det.unit),
        grid: true,
        ticks: det.ticks,
      },
      y: {
        ...depthYAxis(t),
        domain: [0, maxDepth],
        ...(isFirst ? {} : { axis: null }),
      },
      marks: [
        Plot.frame(),
        Plot.dot(dataPoints, {
          x: "value",
          y: (d: PlottablePoint) => (d.endDepth + d.beginDepth) / 2,
          symbol: "times",
          stroke: "#2563eb",
          strokeWidth: 2,
          title: (d: PlottablePoint) =>
            `${d.beginDepth.toFixed(2)} – ${formatQuantity(d.endDepth, DEPTH_UNIT, 2)}\n${det.label}: ${withUnitValue(det, d.value)}`,
          tip: true,
        }),
        createWatermarkMark(t("chartWatermark"), { dy: 30 }),
      ],
    });

    return { plot: childPlot, width: colWidth };
  });

  return nestPlots(panels, PLOT_HEIGHT);
}

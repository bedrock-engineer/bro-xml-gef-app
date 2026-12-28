/**
 * BRO CPT Chart Helpers
 *
 * Utilities for detecting chart axes and formatting column metadata for visualization.
 */

import { extent } from "d3-array";
import { scaleLinear } from "d3-scale";
import type { TFunction } from "i18next";
import { CPT_UNITS } from "@bedrock-engineer/bro-xml-parser";
import { formatUom } from "~/util/format";
import {
  type AnyCPTData,
  type CPTMeasurement,
  getMeasurements,
  getSurfaceLevel,
  getVerticalDatum,
} from "~/types/bro-data";

/**
 * A CPT measurement row extended with columns derived in-app. BRO XML only
 * delivers depths relative to the local reference point; elevation w.r.t. NAP
 * is computed from the delivered vertical position offset.
 */
export type CPTChartRow = CPTMeasurement & {
  elevationNAP?: number | null;
};

export interface ChartColumn {
  key: keyof CPTChartRow;
  unit: string;
  name: string;
  /** Conventional value range, used when plotting with fixed domains so
   *  multiple CPTs can be compared side by side. */
  fixedDomain?: [number, number];
  /** Values increase upward (elevation) instead of downward (depth), so the
   *  y-axis must not be inverted when this column is plotted vertically. */
  increasesUpward?: boolean;
  /** A value the automatic range always includes, so a trace is read from a
   *  fixed origin: zero for most parameters, the surface for NAP elevation.
   *  Undefined when there is no meaningful origin (temperature). */
  anchor?: number;
}

interface ChartAxes {
  yAxis: ChartColumn | null;
  xAxis: ChartColumn | null;
  availableColumns: Array<ChartColumn>;
  yAxisOptions: Array<ChartColumn>;
  /** Measurement rows, augmented with derived columns such as elevationNAP. */
  data: Array<CPTChartRow>;
}

/**
 * How each CPT column is charted. The unit is BRO's for the column (the
 * parser's `CPT_UNITS`); GEF files are converted to BRO's columns and units.
 *
 * Fixed domains follow Dutch CPT plotting conventions (GEF/NEN-EN-ISO 22476-1
 * era charts): qc on 0–30 MPa, fs on 0–0.3 MPa, Rf on 0–10 %, etc. Values that
 * exceed these ranges are clipped when fixed domains are enabled — the point
 * of the fixed range is comparability between soundings, not full coverage.
 */
const CPT_COLUMN_CHARTING: Record<
  keyof CPTChartRow,
  {
    fixedDomain?: [number, number];
    increasesUpward?: boolean;
    /** 0 °C is no origin for ground temperature, which sits around 10–12 °C;
     *  including it would squash the trace into one side of the panel. */
    noZeroAnchor?: boolean;
  }
> = {
  penetrationLength: {},
  depth: {},
  elevationNAP: { increasesUpward: true },
  elapsedTime: {},
  coneResistance: { fixedDomain: [0, 60] },
  correctedConeResistance: { fixedDomain: [0, 60] },
  netConeResistance: { fixedDomain: [0, 60] },
  localFriction: { fixedDomain: [0, 0.3] },
  frictionRatio: { fixedDomain: [0, 10] },
  porePressureU1: { fixedDomain: [-0.1, 1] },
  porePressureU2: { fixedDomain: [-0.1, 1] },
  porePressureU3: { fixedDomain: [-0.1, 1] },
  poreRatio: { fixedDomain: [-0.2, 1.2] },
  inclinationX: { fixedDomain: [-15, 15] },
  inclinationY: { fixedDomain: [-15, 15] },
  inclinationEW: { fixedDomain: [-15, 15] },
  inclinationNS: { fixedDomain: [-15, 15] },
  inclinationResultant: { fixedDomain: [0, 15] },
  magneticFieldStrengthX: { fixedDomain: [-50_000, 50_000] },
  magneticFieldStrengthY: { fixedDomain: [-50_000, 50_000] },
  magneticFieldStrengthZ: { fixedDomain: [-50_000, 50_000] },
  magneticFieldStrengthTotal: { fixedDomain: [0, 75_000] },
  magneticInclination: { fixedDomain: [0, 90] },
  magneticDeclination: { fixedDomain: [-30, 30] },
  // Fresh-water sand is ~0.01 S/m, seawater ~5
  electricalConductivity: { fixedDomain: [0, 5] },
  temperature: { fixedDomain: [0, 25], noZeroAnchor: true },
};

const CPT_ROW_UNITS =
  CPT_UNITS.conePenetrometerSurvey.conePenetrationTest.cptResult;

/** The display unit of a column; elevation w.r.t. NAP is derived, in metres. */
function columnUnit(key: keyof CPTChartRow): string {
  return key === "elevationNAP" ? "m" : (formatUom(CPT_ROW_UNITS[key]) ?? "-");
}

/**
 * The columns that have values in the measurement data
 */
function getAvailableColumns(
  data: Array<CPTChartRow>,
  t: TFunction,
  surfaceNap: number | null,
): Array<ChartColumn> {
  const columns: Array<ChartColumn> = [];

  for (const key of Object.keys(CPT_COLUMN_CHARTING) as Array<
    keyof CPTChartRow
  >) {
    const charting = CPT_COLUMN_CHARTING[key];
    if (data.some((row) => row[key] != null)) {
      columns.push({
        key,
        unit: columnUnit(key),
        name: t(`cptColumn.${key}`),
        fixedDomain: charting.fixedDomain,
        increasesUpward: charting.increasesUpward,
        anchor: columnAnchor(key, charting.noZeroAnchor, surfaceNap),
      });
    }
  }

  return columns;
}

function columnAnchor(
  key: keyof CPTChartRow,
  noZeroAnchor: boolean | undefined,
  surfaceNap: number | null,
): number | undefined {
  if (key === "elevationNAP") {
    return surfaceNap ?? undefined;
  }
  return noZeroAnchor ? undefined : 0;
}

/**
 * Augment measurement rows with elevation w.r.t. NAP when the file's vertical
 * position allows it: BRO XML has no per-row NAP column, only the elevation of
 * the reference point (`deliveredVerticalPosition.offset`), so
 * elevationNAP = offset − depth (falling back to penetration length when the
 * file has no inclination-corrected depth column).
 */
function withElevationNAP(cptData: AnyCPTData): Array<CPTChartRow> {
  const measurements = getMeasurements(cptData);
  const offset = getSurfaceLevel(cptData);
  if (offset === null || getVerticalDatum(cptData)?.toUpperCase() !== "NAP") {
    return measurements;
  }

  const depthKey = measurements.some((row) => row.depth != null)
    ? "depth"
    : "penetrationLength";

  return measurements.map((row) => {
    const depth = row[depthKey];
    return { ...row, elevationNAP: depth == null ? null : offset - depth };
  });
}

/**
 * The rows ordered down the sounding, by penetration length (or depth when a
 * file has none). Lines join points in input order, and files don't promise
 * sorted rows. Rows without a value keep their relative order at the end.
 */
function sortByDepth(rows: Array<CPTChartRow>): Array<CPTChartRow> {
  const key = rows.some((row) => row.penetrationLength != null)
    ? "penetrationLength"
    : "depth";
  return rows.toSorted((a, b) => {
    const da = a[key];
    const db = b[key];
    if (da == null || db == null) {
      return (da == null ? 1 : 0) - (db == null ? 1 : 0);
    }
    return da - db;
  });
}

/**
 * Detect sensible default chart axes for CPT data (BRO XML or GEF)
 *
 * Default behavior:
 * - Y-axis: Penetration length or depth
 * - X-axis: Cone resistance, fallback to corrected cone resistance or friction ratio
 */
export function detectChartAxes(cptData: AnyCPTData, t: TFunction): ChartAxes {
  const data = sortByDepth(withElevationNAP(cptData));
  const availableColumns = getAvailableColumns(
    data,
    t,
    getSurfaceLevel(cptData),
  );

  // Y-axis options: depth-related columns
  const yAxisOptions = availableColumns.filter((col) =>
    ["penetrationLength", "depth", "elevationNAP"].includes(col.key),
  );

  // Y-axis: prefer penetrationLength, then depth
  const yAxis =
    yAxisOptions.find((col) => col.key === "penetrationLength") ??
    yAxisOptions.find((col) => col.key === "depth") ??
    yAxisOptions[0] ??
    null;

  // X-axis candidates: exclude depth columns
  const xCandidates = availableColumns.filter(
    (col) =>
      !["penetrationLength", "depth", "elevationNAP", "elapsedTime"].includes(
        col.key,
      ),
  );

  // X-axis: prefer coneResistance, then correctedConeResistance, then frictionRatio
  const xAxis =
    xCandidates.find((col) => col.key === "coneResistance") ??
    xCandidates.find((col) => col.key === "correctedConeResistance") ??
    xCandidates.find((col) => col.key === "frictionRatio") ??
    xCandidates[0] ??
    null;

  return {
    yAxis,
    xAxis,
    availableColumns: xCandidates,
    yAxisOptions,
    data,
  };
}

/**
 * The automatic range of a column: its data extent, extended to the column's
 * anchor (zero, or the surface for elevation). With `nice`, the ends are
 * rounded outward to tick values. Undefined when the column has no values.
 */
export function autoDomain(
  data: Array<CPTChartRow>,
  col: ChartColumn,
  { nice = false }: { nice?: boolean } = {},
): [number, number] | undefined {
  const [min, max] = extent(data, (d) => d[col.key]);
  if (min === undefined) {
    return undefined;
  }
  const domain: [number, number] =
    col.anchor === undefined
      ? [min, max]
      : [Math.min(min, col.anchor), Math.max(max, col.anchor)];
  if (!nice) {
    return domain;
  }
  const [niceMin, niceMax] = scaleLinear().domain(domain).nice().domain();
  return [niceMin ?? domain[0], niceMax ?? domain[1]];
}

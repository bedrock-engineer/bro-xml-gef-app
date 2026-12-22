import { BHRGT_UNITS, type BHRGT } from "@bedrock-engineer/bro-xml-parser";
import * as Plot from "@observablehq/plot";
import { formatQuantity, withUnit } from "~/util/format";
import {
  createWatermarkMark,
  type TranslateFunction,
} from "~/util/plot-config";

/**
 * The fractions below 63 μm, from the detailed or the standard distribution
 * (which has one 2–32 μm fraction instead of the 2–4–8–16–32 μm breakdown).
 */
type FractionsSmaller63um = Partial<
  BHRGT.DetailedDistributionFractionSmaller63um &
    BHRGT.StandardDistributionFractionSmaller63um
>;

/**
 * The fractions from 63 μm, from the detailed or the standard distribution (the
 * standard one has a subset of the detailed one's fractions).
 */
type FractionsLarger63um =
  Partial<BHRGT.DetailedDistributionFractionLarger63um>;

/** A fraction: the share of grains from `from` to `to` μm in the total mass. */
interface Fraction<Field> {
  from: number;
  to: number;
  field: Field;
}

// Smallest first.
const SMALLER_FRACTIONS: Array<Fraction<keyof FractionsSmaller63um>> = [
  { from: 0, to: 2, field: "fraction0to2um" },
  { from: 2, to: 4, field: "fraction2to4um" },
  { from: 4, to: 8, field: "fraction4to8um" },
  { from: 8, to: 16, field: "fraction8to16um" },
  { from: 16, to: 32, field: "fraction16to32um" },
  { from: 2, to: 32, field: "fraction2to32um" },
  { from: 32, to: 50, field: "fraction32to50um" },
  { from: 50, to: 63, field: "fraction50to63um" },
];

// The detailed distribution allows two sieve series (e.g. 63–90–125 μm vs
// 63–75–90–106–125 μm); a file reports in one of them, so both are merged here
// and the walk follows the fractions that are there.
const LARGER_FRACTIONS: Array<Fraction<keyof FractionsLarger63um>> = [
  { from: 63, to: 75, field: "fraction63to75um" },
  { from: 63, to: 90, field: "fraction63to90um" },
  { from: 75, to: 90, field: "fraction75to90um" },
  { from: 90, to: 106, field: "fraction90to106um" },
  { from: 90, to: 125, field: "fraction90to125um" },
  { from: 106, to: 125, field: "fraction106to125um" },
  { from: 125, to: 150, field: "fraction125to150um" },
  { from: 125, to: 180, field: "fraction125to180um" },
  { from: 150, to: 180, field: "fraction150to180um" },
  { from: 180, to: 212, field: "fraction180to212um" },
  { from: 180, to: 250, field: "fraction180to250um" },
  { from: 212, to: 250, field: "fraction212to250um" },
  { from: 250, to: 355, field: "fraction250to355um" },
  { from: 355, to: 500, field: "fraction355to500um" },
  { from: 500, to: 710, field: "fraction500to710um" },
  { from: 710, to: 1000, field: "fraction710to1000um" },
  { from: 1000, to: 1400, field: "fraction1000to1400um" },
  { from: 1400, to: 2000, field: "fraction1400umto2mm" },
  { from: 2000, to: 4000, field: "fraction2to4mm" },
  { from: 4000, to: 5600, field: "fraction4to5_6mm" },
  { from: 4000, to: 8000, field: "fraction4to8mm" },
  { from: 5600, to: 8000, field: "fraction5_6to8mm" },
  { from: 8000, to: 11_200, field: "fraction8to11_2mm" },
  { from: 8000, to: 16_000, field: "fraction8to16mm" },
  { from: 11_200, to: 16_000, field: "fraction11_2to16mm" },
  { from: 16_000, to: 20_000, field: "fraction16to20mm" },
  { from: 16_000, to: 31_500, field: "fraction16to31_5mm" },
  { from: 20_000, to: 31_500, field: "fraction20to31_5mm" },
  { from: 31_500, to: 63_000, field: "fraction31_5to63mm" },
  { from: 63_000, to: Infinity, field: "fractionLarger63mm" },
];

interface SizePoint {
  size: number;
  passing: number;
}

/** The unit of the fractions, and so of the cumulative passing (BRO: %). */
const FRACTION_UNIT =
  BHRGT_UNITS.boreholeSampleAnalysis.investigatedInterval
    .particleSizeDistributionDetermination.basicParticleSizeDistribution
    .fractionSmaller63um;

/** A grain size in μm as BRO names the class bounds: μm below 1 mm, mm above. */
function formatGrainSize(size: number): string {
  return size < 1000 ? `${size} μm` : `${size / 1000} mm`;
}

/**
 * A point's tooltip: the grain size, the cumulative passing there, and the share
 * of the grains between the previous point and this one.
 */
function pointTitle(
  point: SizePoint,
  previous: SizePoint | undefined,
  t: TranslateFunction,
): string {
  const lines = [
    `< ${formatGrainSize(point.size)}: ${formatQuantity(point.passing, FRACTION_UNIT, 1)}`,
  ];
  if (previous) {
    lines.push(
      `${formatGrainSize(previous.size)} – ${formatGrainSize(point.size)}: ${formatQuantity(point.passing - previous.passing, FRACTION_UNIT, 1)}`,
    );
  }
  return `${t("cumulativePassingAxisLabel")}\n${lines.join("\n")}`;
}

/**
 * Add the fractions to the cumulative curve, from size `from` up, ending each
 * fraction with a point at its upper bound. The fractions together make up
 * `total` %. A fraction has no value only when a sieve broke (BRO 6.3.80,
 * 6.3.81): then the two fractions it should have separated are both missing
 * and their combined share is `total` minus the fractions that are there. The
 * walk leaves out the point at the broken sieve and adds that share to the
 * next point. With more than one gap the shares can't be told apart, so the
 * curve ends at the second gap. Returns the last point reached.
 */
function addFractions<Field extends string>(
  sizeData: Array<SizePoint>,
  start: SizePoint,
  fractions: Array<Fraction<Field>>,
  values: Partial<Record<Field, number | null>>,
  total: number,
): SizePoint {
  const present = fractions.flatMap(({ from, to, field }) => {
    const value = values[field];
    return value == null ? [] : [{ from, to, value }];
  });
  const missing =
    total - present.reduce((sum, fraction) => sum + fraction.value, 0);

  let { size, passing } = start;
  let gapFilled = false;
  for (;;) {
    const next = present.find((fraction) => fraction.from === size);
    if (next !== undefined) {
      passing += next.value;
      size = next.to;
      if (Number.isFinite(size)) {
        sizeData.push({ size, passing });
      }
      continue;
    }
    const afterGap = present.find((fraction) => fraction.from > size);
    if (afterGap === undefined || gapFilled) {
      return { size, passing };
    }
    gapFilled = true;
    passing += missing;
    size = afterGap.from;
    sizeData.push({ size, passing });
  }
}

/** Build the cumulative grain-size curve from the determination's fractions. */
function buildSizeData(
  data: BHRGT.ParticleSizeDistributionDetermination,
): Array<SizePoint> {
  const basic = data.basicParticleSizeDistribution;
  const smaller: FractionsSmaller63um | null =
    basic.detailedDistributionFractionSmaller63um ??
    basic.standardDistributionFractionSmaller63um;
  const larger: FractionsLarger63um | null =
    basic.detailedDistributionFractionLarger63um ??
    basic.standardDistributionFractionLarger63um;

  const sizeData: Array<SizePoint> = [];
  let fines: SizePoint;
  if (smaller === null) {
    // No breakdown below 63 μm: the fines are one measured share, so the curve
    // starts with them at 63 μm.
    fines = { size: 63, passing: basic.fractionSmaller63um };
    sizeData.push(fines);
  } else {
    fines = addFractions(
      sizeData,
      { size: 0, passing: 0 },
      SMALLER_FRACTIONS,
      smaller,
      basic.fractionSmaller63um,
    );
  }
  if (larger !== null) {
    // Continue from where the fines end, so the curve adds up exactly as the
    // fractions do.
    addFractions(
      sizeData,
      fines,
      LARGER_FRACTIONS,
      larger,
      basic.fractionLarger63um,
    );
  }

  return sizeData;
}

/**
 * Build the particle-size-distribution plot (cumulative passing vs grain size,
 * log x-axis).
 */
export function buildParticleSizeDistributionPlot(
  data: BHRGT.ParticleSizeDistributionDetermination,
  t: TranslateFunction,
): SVGSVGElement | HTMLElement {
  const sizeData = buildSizeData(data);

  return Plot.plot({
    width: 600,
    height: 400,
    style: { backgroundColor: "white" },
    x: {
      type: "log",
      label: t("particleSizeAxisLabel"),
      grid: true,
      domain: [1, 100_000],
    },
    y: {
      label: withUnit(t("cumulativePassingAxisLabel"), FRACTION_UNIT),
      domain: [0, 100],
      grid: true,
    },
    marks: [
      Plot.frame(),
      // Soil classification boundaries
      Plot.ruleX([2], { stroke: "#ddd", strokeDasharray: "4,4" }),
      Plot.ruleX([63], { stroke: "#ddd", strokeDasharray: "4,4" }),
      Plot.ruleX([2000], { stroke: "#ddd", strokeDasharray: "4,4" }),
      // Labels for soil fractions (ISO 14688: clay < 2 μm, silt 2-63 μm,
      // sand 63-2000 μm, gravel 2-63 mm), at each band's geometric center
      Plot.text([{ x: 1.4, y: 95, text: t("clay") }], {
        x: "x",
        y: "y",
        text: "text",
        fontSize: 10,
        fill: "gray",
      }),
      Plot.text([{ x: 11, y: 95, text: t("siltSoil") }], {
        x: "x",
        y: "y",
        text: "text",
        fontSize: 10,
        fill: "gray",
      }),
      Plot.text([{ x: 355, y: 95, text: t("sand") }], {
        x: "x",
        y: "y",
        text: "text",
        fontSize: 10,
        fill: "gray",
      }),
      Plot.text([{ x: 11_000, y: 95, text: t("gravel") }], {
        x: "x",
        y: "y",
        text: "text",
        fontSize: 10,
        fill: "gray",
      }),
      // Data line
      Plot.line(sizeData, {
        x: "size",
        y: "passing",
        stroke: "#2563eb",
        strokeWidth: 2,
      }),
      Plot.dot(sizeData, {
        x: "size",
        y: "passing",
        fill: "#2563eb",
        r: 2,
        title: (point: SizePoint, index: number) =>
          pointTitle(point, sizeData[index - 1], t),
        tip: true,
      }),
      createWatermarkMark(t("chartWatermark"), {
        frameAnchor: "top-right",
        dx: -5,
        dy: 5,
      }),
    ],
  });
}

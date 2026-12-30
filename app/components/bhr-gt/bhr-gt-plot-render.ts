import * as Plot from "@observablehq/plot";
import { scaleBand } from "d3-scale";
import type { Coded } from "@bedrock-engineer/bro-xml-parser";
import { buildBoreLogPlot } from "~/components/bore-log-plot";
import type { BoreLayer } from "~/types/bro-data";
import { bhrgtLithology, buildSoilBands } from "~/util/bro-lithology";
import { describeCode, formatCode } from "~/util/format";
import type { TranslateFunction } from "~/util/plot-config";
import {
  LAB_TEST_CATEGORIES,
  type LabTestCategory,
} from "./determination-types";

// Per-layer attributes live in the depth-aligned HTML details table beside
// the chart, so the SVG only needs room for the lab-sample indicator columns
// (which extend to ~x=1.43) plus the groundwater marker.
const BHRGT_MARGIN_RIGHT = 100;

// Derived from LAB_TEST_CATEGORIES to ensure they stay in sync
export const CATEGORY_ORDER = Object.keys(
  LAB_TEST_CATEGORIES,
) as Array<LabTestCategory>;

/** Band scale for positioning sample indicator columns by category */
const sampleCategoryScale = scaleBand<LabTestCategory>()
  .domain(CATEGORY_ORDER)
  .range([1.01, 1.01 + CATEGORY_ORDER.length * 0.053])
  .paddingInner(0.06)
  .paddingOuter(0);

export interface SampleLine {
  beginDepth: number;
  endDepth: number;
  category: LabTestCategory;
  intervalIndex: number;
}

interface BuildBhrgtPlotOptions {
  layers: Array<BoreLayer>;
  sampleLines: Array<SampleLine>;
  /** Depth axis extent [min, max], across all logs so switching logs keeps
   *  the axis fixed */
  depthRange: [number, number];
  /** Groundwater depth during drilling (m below surface) */
  groundwaterLevel?: number | null;
  /** Surface elevation (m NAP) to label the depth axis in m NAP; null for
   *  depths below surface */
  napSurface: number | null;
  width: number;
  height: number;
  t: TranslateFunction;
}

/**
 * Build the BHR-GT bore plot SVG, ready to append to the DOM: the shared soil
 * column plus a column per lab test category showing where samples were
 * taken. Returns null when there are no layers to render.
 */
export function buildBhrgtPlot({
  layers,
  sampleLines,
  depthRange,
  groundwaterLevel,
  napSurface,
  width,
  height,
  t,
}: BuildBhrgtPlotOptions): (SVGSVGElement | HTMLElement) | null {
  return buildBoreLogPlot({
    layers: layers.map((layer) => ({
      top: layer.upperBoundary,
      bottom: layer.lowerBoundary,
      label: layerSoilName(layer),
      title: formatBHRGTLayerTitle(layer, t),
    })),
    bands: buildSoilBands(layers.map((layer) => bhrgtLithology(layer))),
    depthRange,
    width,
    height,
    marginRight: BHRGT_MARGIN_RIGHT,
    // Soil bands sit flush with the top of the plot frame; the depth unit
    // lives in the HTML header above the chart instead
    marginTop: 0,
    // ~the strip width (in ems) so readable multi-word names stay on one line
    labelLineWidth: 15,
    groundwaterLevel,
    napSurface,
    marks: [
      // Sample interval lines showing lab test locations
      Plot.rect(sampleLines, {
        x1: (d: SampleLine) => sampleCategoryScale(d.category) ?? 1.01,
        x2: (d: SampleLine) =>
          (sampleCategoryScale(d.category) ?? 1.01) +
          sampleCategoryScale.bandwidth(),
        y1: "beginDepth",
        y2: "endDepth",
        fill: (d: SampleLine) => LAB_TEST_CATEGORIES[d.category].color,
        stroke: "white",
        strokeWidth: 0.5,
        title: (d: SampleLine) =>
          `${t(`labTestType.${d.category}`)}\n${d.beginDepth.toFixed(2)} – ${d.endDepth.toFixed(2)} m`,
        tip: true,
      }),
    ],
    t,
  });
}

/** A labelled per-layer attribute, ready for the tooltip or the details table. */
export interface LayerAttribute {
  /** Stable identifier (also the i18n key) — used to pivot attributes into
   *  the details-table columns. */
  key: string;
  label: string;
  value: string;
  /** Official BRO description of a coded value, for hover text */
  description?: string | null;
}

/**
 * Canonical order of the secondary-attribute keys, matching the push order in
 * {@link getLayerAttributes}. The details table uses this to order its columns.
 */
export const LAYER_ATTRIBUTE_KEYS = [
  "layerColor",
  "organicMatter",
  "carbonateContentClass",
  "sandMedian",
  "tertiaryConstituent",
  "fineSoilConsistency",
  "organicSoilConsistency",
  "organicSoilTexture",
  "peatTensileStrength",
  "angularity",
  "sphericity",
  "dispersedInhomogeneity",
  "anthropogenic",
  "bedded",
  "mixed",
  "mottled",
  "roughness",
] as const;

// Codelist values that carry no information for the reader (negatives /
// unknowns). Dropped from both the tooltip and the details table so rows
// aren't cluttered with "geen", "nietOrganisch", "kalkloos", etc. Mirrors the
// isMeaningful() filter in open-geotechniek-studio's bore strip-log.
const NOISE_VALUES = new Set(["geen", "onbekend", "nietorganisch"]);

function isMeaningful(coded: Coded | null | undefined): coded is Coded {
  if (!coded) {
    return false;
  }
  const v = coded.code.toLowerCase();
  return !NOISE_VALUES.has(v) && !v.startsWith("kalkloos");
}

/** Readable soil name of a layer; rock layers show their rock type. */
export function layerSoilName(layer: BoreLayer): string {
  return (
    formatCode(
      layer.soil?.geotechnicalSoilName ??
        layer.soil?.soilNameNEN5104 ??
        layer.rock?.rockType,
    ) ?? ""
  );
}

/**
 * Labelled secondary attributes of a layer, filtered to the meaningful ones.
 * Coded values show a readable label (official description on hover); flags
 * are included only when set (a "no" row everywhere is noise). Shared by the
 * hover tooltip and the HTML details table.
 */
export function getLayerAttributes(
  layer: BoreLayer,
  t: TranslateFunction,
): Array<LayerAttribute> {
  const attributes: Array<LayerAttribute> = [];
  const soil = layer.soil;

  const pushCoded = (key: string, coded: Coded | null | undefined): void => {
    if (isMeaningful(coded)) {
      attributes.push({
        key,
        label: t(key),
        value: formatCode(coded) ?? coded.code,
        description: describeCode(coded),
      });
    }
  };

  const pushCodes = (key: string, codes: ReadonlyArray<Coded | null>): void => {
    const meaningful = codes.filter((coded) => isMeaningful(coded));
    if (meaningful.length > 0) {
      attributes.push({
        key,
        label: t(key),
        value: meaningful.map((c) => formatCode(c) ?? c.code).join(", "),
        description: meaningful
          .map((coded) => describeCode(coded))
          .filter(Boolean)
          .join("\n"),
      });
    }
  };

  const pushFlag = (
    key: string,
    value: boolean | string | null | undefined,
  ): void => {
    if (value === true || value === "ja") {
      attributes.push({ key, label: t(key), value: t("yes") });
    }
  };

  pushCoded("layerColor", soil?.colour ?? layer.rock?.colour);
  pushCoded("organicMatter", soil?.organicMatterContentClass);
  pushCoded(
    "carbonateContentClass",
    soil?.carbonateContentClass ?? layer.rock?.carbonateContentClass,
  );
  pushCoded("sandMedian", soil?.sandMedianClass);
  pushCodes("tertiaryConstituent", soil?.tertiaryConstituent ?? []);
  pushCoded("fineSoilConsistency", soil?.fineSoilConsistency);
  pushCoded("organicSoilConsistency", soil?.organicSoilConsistency);
  pushCoded("organicSoilTexture", soil?.organicSoilTexture);
  pushCoded("peatTensileStrength", soil?.peatTensileStrength);
  pushCoded("angularity", soil?.grainshape?.angularity);
  pushCoded("sphericity", soil?.grainshape?.sphericity);
  pushCoded("roughness", soil?.grainshape?.roughness);
  pushCodes(
    "dispersedInhomogeneity",
    soil?.dispersedInhomogeneity ?? layer.rock?.dispersedInhomogeneity ?? [],
  );
  pushFlag("anthropogenic", layer.anthropogenic);
  pushFlag("bedded", layer.bedded);
  pushFlag("mixed", soil?.mixed);
  pushFlag("mottled", soil?.mottled);

  return attributes;
}

function formatBHRGTLayerTitle(layer: BoreLayer, t: TranslateFunction): string {
  const parts = [
    `${layer.upperBoundary.toFixed(2)} – ${layer.lowerBoundary.toFixed(2)} m`,
    layerSoilName(layer),
    ...getLayerAttributes(layer, t).map(
      ({ label, value }) => `${label}: ${value}`,
    ),
  ];

  return parts.join("\n");
}

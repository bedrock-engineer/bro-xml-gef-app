import * as Plot from "@observablehq/plot";
import { injectHatchPatterns, type SoilBand } from "~/util/bro-lithology";
import {
  createWatermarkMark,
  depthYScaleOptions,
  groundwaterMarks,
  hiddenXAxisConfig,
  MIN_LAYER_HEIGHT_PX,
  PLOT_MARGINS,
  type TranslateFunction,
} from "~/util/plot-config";

/**
 * One layer of a bore log, whichever format it came from (BHR-GT, BHR-G,
 * GEF-BORE). Each plot maps its own layers to this shape; the drawing is the
 * same for all of them.
 */
export interface BoreLogLayer {
  /** Depth of the top, m below surface */
  top: number;
  /** Depth of the bottom, m below surface */
  bottom: number;
  /** Soil name drawn inside the band, when the layer is tall enough */
  label: string;
  /** Tooltip text, one line per row */
  title: string;
}

export const layerMidDepth = (layer: { top: number; bottom: number }) =>
  layer.top + (layer.bottom - layer.top) / 2;

interface BoreLogPlotOptions {
  layers: ReadonlyArray<BoreLogLayer>;
  /** The layers' soil composition bands; how soil names map to colours and
   *  hatches differs per format (bro-lithology, nen-lithology) */
  bands: Array<SoilBand>;
  /** Depth axis extent [top, bottom]; across all logs where a borehole has
   *  several, so switching logs keeps the axis fixed */
  depthRange: [number, number];
  width: number;
  height: number;
  /** Room right of the soil column, for markers and the water level label */
  marginRight: number;
  /** Room above the column for the axis label; 0 when the plot sits flush
   *  beside a details table, whose header band then carries the depth unit */
  marginTop: number;
  /** y-axis label; leave out when the unit is shown above the plot */
  axisLabel?: string;
  /** Wrap labels at about this many ems */
  labelLineWidth?: number;
  /** Groundwater depth during drilling, m below surface */
  groundwaterLevel?: number | null;
  /** Surface elevation (m NAP) to label the depth axis in m NAP instead of m
   *  below surface; null or left out for depths */
  napSurface?: number | null;
  /** Format-specific marks beside the soil column: lab samples, specimens,
   *  anthropogenic and rooted indicators */
  marks?: Array<Plot.Markish>;
  t: TranslateFunction;
}

/**
 * The soil column of a bore log: composition bands with their hatches, a
 * tooltip per layer, soil names in layers tall enough to hold them, the
 * groundwater level, and whatever markers the format adds beside it. Returns
 * null when there are no layers.
 */
export function buildBoreLogPlot({
  layers,
  bands,
  depthRange: [minDepth, maxDepth],
  width,
  height,
  marginRight,
  marginTop,
  axisLabel,
  labelLineWidth = 8,
  groundwaterLevel = null,
  napSurface = null,
  marks = [],
  t,
}: BoreLogPlotOptions): SVGSVGElement | HTMLElement | null {
  if (layers.length === 0) {
    return null;
  }

  const pixelsPerMeter =
    (height - marginTop - PLOT_MARGINS.bottom) / (maxDepth - minDepth);
  const labelledLayers = layers.filter(
    (layer) =>
      (layer.bottom - layer.top) * pixelsPerMeter >= MIN_LAYER_HEIGHT_PX,
  );

  const plot = Plot.plot({
    style: { overflow: "visible", backgroundColor: "white" },
    width,
    height,
    marginLeft: PLOT_MARGINS.left,
    marginRight,
    marginTop,
    marginBottom: PLOT_MARGINS.bottom,
    // Pass fill values verbatim (hex colours and url(#pattern) refs)
    color: { type: "identity" },
    x: hiddenXAxisConfig,
    // Shares its domain + range with a details table's d3 scale
    y: {
      ...depthYScaleOptions(height, minDepth, maxDepth, marginTop),
      label: axisLabel ?? null,
      // In NAP mode the y axis still positions by depth, but tick labels show
      // the NAP elevation (surface − depth)
      tickFormat:
        napSurface === null
          ? undefined
          : (depth: number) => (napSurface - depth).toFixed(1),
    },
    marks: [
      // Soil composition bands: the main soil plus admixtures, widths
      // proportional to their grades
      Plot.rect(bands, {
        x1: "x1",
        x2: "x2",
        y1: "y1",
        y2: "y2",
        fill: "color",
        stroke: "white",
        strokeWidth: 0.5,
      }),
      // Hatch overlay per band (second visual channel beyond colour)
      Plot.rect(
        bands.filter((band) => band.hatchId),
        {
          x1: "x1",
          x2: "x2",
          y1: "y1",
          y2: "y2",
          fill: (band: SoilBand) => `url(#${band.hatchId})`,
          stroke: null,
        },
      ),
      // Transparent full-width overlay carrying the per-layer tooltip
      Plot.rect(layers, {
        x1: 0,
        x2: 1,
        y1: "top",
        y2: "bottom",
        fill: "transparent",
        title: "title",
        tip: true,
      }),
      // A white halo (paint-order: stroke) plus wrapping keeps names legible
      // over the narrow, dark soil bands
      Plot.text(labelledLayers, {
        x: 0.5,
        y: layerMidDepth,
        text: "label",
        fill: "black",
        stroke: "white",
        strokeWidth: 2,
        paintOrder: "stroke",
        fontSize: 9,
        textAnchor: "middle",
        lineWidth: labelLineWidth,
        lineHeight: 1,
      }),
      ...marks,
      ...groundwaterMarks(groundwaterLevel, t, napSurface),
      Plot.frame(),
      createWatermarkMark(t("chartWatermark")),
    ],
  });

  // Inject the hatch <pattern> defs the bands reference via url(#…)
  const svg = (
    plot.tagName.toLowerCase() === "svg" ? plot : plot.querySelector("svg")
  ) as SVGElement | null;
  if (svg) {
    injectHatchPatterns(svg);
  }

  return plot;
}

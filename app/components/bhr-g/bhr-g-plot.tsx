import * as Plot from "@observablehq/plot";
import { analytics } from "~/util/analytics";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import type { BHRGBoreLayer, BHRGData } from "~/types/bro-data";
import { getLayers } from "~/types/bro-data";
import { formatCode } from "~/util/format";
import { LogSelector, useLogSelection } from "~/components/bore-log";
import {
  bhrgLithology,
  buildSoilBands,
  collectSoilLegend,
  injectHatchPatterns,
  type SoilBand,
} from "~/util/bro-lithology";
import {
  PLOT_MARGINS,
  createWatermarkMark,
  depthYAxis,
  filterLayersByPixelHeight,
  hiddenXAxisConfig,
  type TranslateFunction,
} from "~/util/plot-config";
import { Card, CardTitle } from "~/components/card";
import { PlotDownloadButtons } from "~/components/plot-download-buttons";
import { PlotFigure } from "~/components/plot-figure";
import { Legend, LegendItem } from "~/components/legend-item";
import { SoilLegend } from "~/components/soil-legend";

/** BHR-G layers carry their BRO soil name in the NEN5104 field. */
const soilNameOf = (layer: BHRGBoreLayer): string =>
  formatCode(layer.soil?.soilNameNEN5104) ?? "";

const isAnthropogenic = (layer: BHRGBoreLayer): boolean =>
  layer.anthropogenic === "ja";
const isRooted = (layer: BHRGBoreLayer): boolean => layer.rooted === "ja";

interface BHRGPlotProps {
  data: BHRGData;
  baseFilename: string;
  width?: number;
  height?: number;
}

export function BHRGPlot({
  data,
  width = 350,
  height = 800,
  baseFilename,
}: BHRGPlotProps) {
  const { t } = useTranslation();
  const containerRef = useRef<HTMLDivElement>(null);
  const { logs, activeLogIndex, setLogIndex, depthRange } =
    useLogSelection(data);
  const layers = getLayers(data, activeLogIndex);
  // Depth axis spans all logs, so switching logs keeps the scale fixed.
  const [minDepth, maxDepth] = depthRange;

  function render() {
    if (layers.length === 0) {
      return null;
    }

    const plotHeight = height - PLOT_MARGINS.top - PLOT_MARGINS.bottom - 20;

    // Filter layers that are tall enough in pixels to show labels
    const layersWithLabels = filterLayersByPixelHeight(
      layers,
      plotHeight,
      minDepth,
      maxDepth,
    );

    // Split each layer into proportional soil-composition bands (main soil +
    // admixtures), coloured by soil type with a hatch overlay per band — the
    // same scheme as the BHR-GT bore plot.
    const soilBands = buildSoilBands(
      layers.map((layer) => bhrgLithology(layer)),
    );
    const hatchedBands = soilBands.filter((b) => b.hatchId);

    const plot = Plot.plot({
      style: {
        overflow: "visible",
        backgroundColor: "white",
      },
      width,
      height,
      marginLeft: PLOT_MARGINS.left,
      marginRight: PLOT_MARGINS.right,
      marginBottom: PLOT_MARGINS.bottom,
      // Pass fill values verbatim (hex colours and url(#pattern) refs)
      color: { type: "identity" },
      x: hiddenXAxisConfig,
      y: {
        ...depthYAxis(t as TranslateFunction),
        domain: [minDepth, maxDepth],
      },
      marks: [
        // Soil composition bands
        Plot.rect(soilBands, {
          x1: "x1",
          x2: "x2",
          y1: "y1",
          y2: "y2",
          fill: "color",
          stroke: "white",
          strokeWidth: 0.5,
        }),
        // Hatch overlay per band (second visual channel beyond colour)
        Plot.rect(hatchedBands, {
          x1: "x1",
          x2: "x2",
          y1: "y1",
          y2: "y2",
          fill: (d: SoilBand) => `url(#${d.hatchId})`,
          stroke: null,
        }),
        // Transparent full-width overlay carrying the per-layer tooltip
        Plot.rect(layers, {
          x1: 0,
          x2: 1,
          y1: "upperBoundary",
          y2: "lowerBoundary",
          fill: "transparent",
          title: (layer: BHRGBoreLayer) =>
            formatBHRGLayerTitle(layer, t as TranslateFunction),
          tip: true,
        }),
        // Anthropogenic indicator (hatching pattern simulation with dots)
        Plot.dot(
          layers.filter((layer) => isAnthropogenic(layer)),
          {
            x: 1.2,
            y: (d: BHRGBoreLayer) =>
              d.upperBoundary + (d.lowerBoundary - d.upperBoundary) / 2,
            fill: "#a0522d",
            r: 4,
            symbol: "square",
            // A function, not a string: Plot reads a string title as a
            // field name, which is undefined here and crashes the tip
            title: () => t("anthropogenic"),
            tip: true,
          },
        ),
        // Rooted indicator
        Plot.dot(
          layers.filter((layer) => isRooted(layer)),
          {
            x: 1.1,
            y: (d: BHRGBoreLayer) =>
              d.upperBoundary + (d.lowerBoundary - d.upperBoundary) / 2,
            fill: "#228b22",
            r: 3,
            title: () => t("rooted"),
            symbol: "triangle",
            tip: true,
          },
        ),
        // NEN5104 soil-name labels for layers tall enough in pixels. A white
        // halo (paint-order: stroke) plus wrapping keeps names legible over
        // the narrow, dark soil bands, matching the BHR-GT plot.
        Plot.text(layersWithLabels, {
          x: 0.5,
          y: (d: BHRGBoreLayer) =>
            d.upperBoundary + (d.lowerBoundary - d.upperBoundary) / 2,
          text: soilNameOf,
          fill: "black",
          stroke: "white",
          strokeWidth: 2,
          paintOrder: "stroke",
          fontSize: 9,
          textAnchor: "middle",
          lineWidth: 8,
          lineHeight: 1,
        }),
        Plot.frame(),
        createWatermarkMark(t("chartWatermark")),
      ],
    });

    // Inject the hatch <pattern> defs the bands reference via url(#…).
    const svg = (
      plot.tagName.toLowerCase() === "svg" ? plot : plot.querySelector("svg")
    ) as SVGElement | null;
    if (svg) {
      injectHatchPatterns(svg);
    }

    return plot;
  }

  const hasAnthropogenic = layers.some((layer) => isAnthropogenic(layer));
  const hasRooted = layers.some((layer) => isRooted(layer));

  // Legend entries reflect only the soils actually present in this borehole.
  const legendSoils = collectSoilLegend(
    layers.map((layer) => bhrgLithology(layer)),
  );

  return (
    <Card>
      <CardTitle>{t("geologicalBoreLog")}</CardTitle>

      <LogSelector
        logs={logs}
        value={activeLogIndex}
        onChange={(index) => {
          analytics.capture("chart_option_changed", {
            chart: "bhr_g",
            option: "description_log",
            value: index,
          });
          setLogIndex(index);
        }}
      />

      <PlotFigure
        render={render}
        deps={[layers, minDepth, maxDepth, width, height, t]}
        containerRef={containerRef}
      />

      {/* Soil type legend */}
      <SoilLegend soils={legendSoils} idPrefix="bhrg-legend" />

      {/* Special indicators legend */}
      {(hasAnthropogenic || hasRooted) && (
        <Legend className="mbs-2">
          {hasAnthropogenic && (
            <LegendItem color="#a0522d" label={t("anthropogenic")} />
          )}
          {hasRooted && (
            <LegendItem
              label={t("rooted")}
              swatch={
                <svg
                  aria-hidden="true"
                  viewBox="0 0 10 8"
                  className="w-2.5 h-2"
                >
                  <path d="M5 0 10 8H0Z" fill="#228b22" />
                </svg>
              }
            />
          )}
        </Legend>
      )}

      <PlotDownloadButtons
        containerRef={containerRef}
        filename={`${baseFilename}-geologisch-profiel`}
      />
    </Card>
  );
}

function formatBHRGLayerTitle(
  layer: BHRGBoreLayer,
  t: TranslateFunction,
): string {
  const soil = layer.soil;
  const parts = [
    `${layer.upperBoundary.toFixed(2)} – ${layer.lowerBoundary.toFixed(2)} m`,
    `NEN5104: ${soilNameOf(layer)}`,
  ];

  const optional: Array<[string, string | null]> = [
    [t("colour"), formatCode(soil?.colour)],
    [t("anthropogenic"), layer.anthropogenic],
    [t("rooted"), layer.rooted],
    [t("organicMatter"), formatCode(soil?.organicMatterContentClassNEN5104)],
    [t("carbonateContent"), formatCode(soil?.carbonateContentClass)],
    [t("gravel"), formatCode(soil?.gravelContentClass)],
    [t("sandMedian"), formatCode(soil?.sandFraction?.sandMedianClass)],
  ];

  for (const [label, value] of optional) {
    if (value) {
      parts.push(`${label}: ${value}`);
    }
  }

  return parts.join("\n");
}

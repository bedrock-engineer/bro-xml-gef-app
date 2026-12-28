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
} from "~/util/bro-lithology";
import { PLOT_MARGINS, type TranslateFunction } from "~/util/plot-config";
import { buildBoreLogPlot, layerMidDepth } from "~/components/bore-log-plot";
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

/** Indicators sit level with the middle of their layer */
const indicatorY = (layer: BHRGBoreLayer) =>
  layerMidDepth({ top: layer.upperBoundary, bottom: layer.lowerBoundary });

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
    return buildBoreLogPlot({
      layers: layers.map((layer) => ({
        top: layer.upperBoundary,
        bottom: layer.lowerBoundary,
        label: soilNameOf(layer),
        title: formatBHRGLayerTitle(layer, t as TranslateFunction),
      })),
      bands: buildSoilBands(layers.map((layer) => bhrgLithology(layer))),
      depthRange: [minDepth, maxDepth],
      width,
      height,
      marginRight: PLOT_MARGINS.right,
      marginTop: 20,
      axisLabel: `${t("depth")} (m)`,
      marks: [
        // Anthropogenic indicator
        Plot.dot(
          layers.filter((layer) => isAnthropogenic(layer)),
          {
            x: 1.2,
            y: indicatorY,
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
            y: indicatorY,
            fill: "#228b22",
            r: 3,
            title: () => t("rooted"),
            symbol: "triangle",
            tip: true,
          },
        ),
      ],
      t: t as TranslateFunction,
    });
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

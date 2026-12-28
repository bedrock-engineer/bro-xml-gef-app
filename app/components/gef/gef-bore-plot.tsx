import type {
  BoreLayer,
  BoreSpecimen,
  GefColumn,
} from "@bedrock-engineer/gef-parser";
import { describeSoilCode } from "@bedrock-engineer/gef-parser/spec";
import * as Plot from "@observablehq/plot";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Card, CardTitle } from "~/components/card";
import {
  DETAILS_HEADER_HEIGHT,
  type DetailsTableLayout,
} from "~/components/depth-table";
import { Legend, LegendItem } from "~/components/legend-item";
import { PlotDownloadButtons } from "~/components/plot-download-buttons";
import { PlotFigure } from "~/components/plot-figure";
import { SegmentedControl } from "~/components/segmented-control";
import { SoilLegend } from "~/components/soil-legend";
import { analytics } from "~/util/analytics";
import { injectHatchPatterns, type SoilBand } from "~/util/bro-lithology";
import { buildNenSoilBands, collectNenSoilLegend } from "~/util/nen-lithology";
import {
  createWatermarkMark,
  depthYScaleOptions,
  groundwaterMarks,
  hiddenXAxisConfig,
  MIN_LAYER_HEIGHT_PX,
  PLOT_MARGINS,
  type TranslateFunction,
} from "~/util/plot-config";
import { GefLayerTable } from "./gef-layer-table";
import { formatCoded, formatSpecimenDepths } from "./specimen-table";

const SPECIMEN_COLOR = "#e11d48";
/** Sample intervals sit in a narrow column right of the soil bands, as the
 *  lab-sample columns do in the BHR-GT bore log */
const SPECIMEN_X1 = 1.01;
const SPECIMEN_X2 = 1.06;

// What each layer says is in the table beside the chart, so the SVG only needs
// room for the samples and the groundwater marker, as in the BHR-GT bore log.
const MARGIN_RIGHT = 100;
// Soil bands sit flush with the top of the plot frame, level with the table
// body; the depth unit is in the HTML header above the chart.
const MARGIN_TOP = 0;

const midDepth = (d: { depthTop: number; depthBottom: number }) =>
  d.depthTop + (d.depthBottom - d.depthTop) / 2;

interface GefBorePlotProps {
  layers: Array<BoreLayer>;
  /** The file's columns, for the units of the layer values in the table */
  columns: Array<GefColumn>;
  specimens: Array<BoreSpecimen>;
  /** Groundwater depth during drilling, m below surface */
  groundwaterLevel: number | null;
  /** Surface elevation (m NAP), enables the m-NAP depth-axis toggle */
  surfaceNap: number | null;
  baseFilename: string;
  width?: number;
  height?: number;
}

/**
 * Bore log (boorstaat) of a GEF borehole: NEN 5104 soil composition bands,
 * sample intervals and the groundwater level during drilling, with a table of
 * what each layer says beside it. Laid out like the BHR-GT bore log.
 */
export function GefBorePlot({
  layers,
  columns,
  specimens,
  groundwaterLevel,
  surfaceNap,
  baseFilename,
  // The soil column is as wide as the BHR-GT bore log's (150 px)
  width = PLOT_MARGINS.left + 150 + MARGIN_RIGHT,
  height = 800,
}: GefBorePlotProps) {
  const { t } = useTranslation();
  const containerRef = useRef<HTMLDivElement>(null);
  const [napMode, setNapMode] = useState(false);
  const [tableLayout, setTableLayout] = useState<DetailsTableLayout | "hidden">(
    "scaled",
  );
  // In NAP mode the y axis still positions by depth, but tick labels show the
  // NAP elevation (surface − depth) instead of depth below surface.
  const useNap = napMode && surfaceNap !== null;

  const minDepth = Math.min(...layers.map((layer) => layer.depthTop));
  const maxDepth = Math.max(...layers.map((layer) => layer.depthBottom));

  function render() {
    if (layers.length === 0) {
      return null;
    }

    const plotHeight = height - MARGIN_TOP - PLOT_MARGINS.bottom;
    const pixelsPerMeter = plotHeight / (maxDepth - minDepth);
    const labelledLayers = layers.filter(
      (layer) =>
        (layer.depthBottom - layer.depthTop) * pixelsPerMeter >=
        MIN_LAYER_HEIGHT_PX,
    );

    const bands = buildNenSoilBands(layers);
    const hatchedBands = bands.filter((band) => band.hatchId);

    const plot = Plot.plot({
      style: { overflow: "visible", backgroundColor: "white" },
      width,
      height,
      marginLeft: PLOT_MARGINS.left,
      marginRight: MARGIN_RIGHT,
      marginTop: MARGIN_TOP,
      marginBottom: PLOT_MARGINS.bottom,
      // Pass fill values verbatim (hex colours and url(#pattern) refs)
      color: { type: "identity" },
      x: hiddenXAxisConfig,
      // Shares its domain + range with the table's d3 scale
      y: {
        ...depthYScaleOptions(height, minDepth, maxDepth, MARGIN_TOP),
        tickFormat: useNap
          ? (depth: number) => (surfaceNap - depth).toFixed(1)
          : undefined,
      },
      marks: [
        Plot.rect(bands, {
          x1: "x1",
          x2: "x2",
          y1: "y1",
          y2: "y2",
          fill: "color",
          stroke: "white",
          strokeWidth: 0.5,
        }),
        Plot.rect(hatchedBands, {
          x1: "x1",
          x2: "x2",
          y1: "y1",
          y2: "y2",
          fill: (band: SoilBand) => `url(#${band.hatchId})`,
          stroke: null,
        }),
        // Transparent full-width overlay carrying the per-layer tooltip
        Plot.rect(layers, {
          x1: 0,
          x2: 1,
          y1: "depthTop",
          y2: "depthBottom",
          fill: "transparent",
          title: formatLayerTitle,
          tip: true,
        }),
        // Soil description inside layers tall enough to hold it
        Plot.text(labelledLayers, {
          x: 0.5,
          y: midDepth,
          text: (layer: BoreLayer) => describeSoilCode(layer.soil),
          fill: "black",
          stroke: "white",
          strokeWidth: 2,
          paintOrder: "stroke",
          fontSize: 9,
          textAnchor: "middle",
          lineWidth: 8,
          lineHeight: 1,
        }),
        // A sample without both depths can't be drawn
        Plot.rect(
          specimens.filter(
            (specimen) =>
              specimen.depthTop !== undefined &&
              specimen.depthBottom !== undefined,
          ),
          {
            x1: SPECIMEN_X1,
            x2: SPECIMEN_X2,
            y1: "depthTop",
            y2: "depthBottom",
            fill: SPECIMEN_COLOR,
            stroke: "white",
            strokeWidth: 0.5,
            title: (specimen: BoreSpecimen) =>
              formatSpecimenTitle(specimen, t as TranslateFunction),
            tip: true,
          },
        ),
        // Groundwater level during drilling
        ...groundwaterMarks(
          groundwaterLevel,
          t as TranslateFunction,
          useNap ? surfaceNap : null,
        ),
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

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle>{t("boreLog")}</CardTitle>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {surfaceNap !== null && (
            <SegmentedControl
              aria-label={t("verticalReference")}
              label={t("depth")}
              value={napMode ? "nap" : "mv"}
              onChange={(reference) => {
                analytics.capture("chart_option_changed", {
                  chart: "gef_bore",
                  option: "vertical_reference",
                  value: reference,
                });
                setNapMode(reference === "nap");
              }}
              options={[
                { value: "mv", label: "m -mv" },
                { value: "nap", label: "m NAP" },
              ]}
            />
          )}

          <SegmentedControl
            aria-label={t("tableLayout")}
            label={t("detailsTable")}
            value={tableLayout}
            onChange={(layout) => {
              analytics.capture("chart_option_changed", {
                chart: "gef_bore",
                option: "table_layout",
                value: layout,
              });
              setTableLayout(layout);
            }}
            options={[
              { value: "scaled", label: t("tableLayoutScaled") },
              { value: "rows", label: t("tableLayoutRows") },
              { value: "hidden", label: t("tableLayoutHidden") },
            ]}
          />
        </div>
      </div>

      {/* No wrapping: the table reads the chart's depths, so it must stay
          beside it. */}
      <div className="flex items-start justify-center gap-2">
        {/* Spacer matches the table's header band so the chart's flush plot
            frame lines up with the table body on the same depths. */}
        <div className="flex shrink-0 flex-col">
          <div
            className="flex items-end px-1 pbe-0.5 text-[10px] font-semibold text-gray-11"
            style={{ height: DETAILS_HEADER_HEIGHT }}
          >
            {useNap ? "m NAP" : "m -mv"}
          </div>

          <PlotFigure
            render={render}
            deps={[
              layers,
              specimens,
              groundwaterLevel,
              surfaceNap,
              useNap,
              width,
              height,
              t,
            ]}
            containerRef={containerRef}
          />
        </div>

        {/* On narrow screens the table scrolls sideways within its own box
            rather than widening the page. */}
        {tableLayout !== "hidden" && layers.length > 0 && (
          <div className="scroll-fade-x min-w-0">
            <GefLayerTable
              layers={layers}
              columns={columns}
              height={height}
              depthRange={[minDepth, maxDepth]}
              surfaceNap={surfaceNap}
              napMode={useNap}
              layout={tableLayout}
            />
          </div>
        )}
      </div>

      <SoilLegend
        soils={collectNenSoilLegend(layers)}
        idPrefix="gef-bore-legend"
      />

      {specimens.length > 0 && (
        <Legend className="mbs-2">
          <LegendItem color={SPECIMEN_COLOR} label={t("specimen")} />
        </Legend>
      )}

      <PlotDownloadButtons
        containerRef={containerRef}
        filename={`${baseFilename}-boorstaat`}
      />
    </Card>
  );
}

function formatLayerTitle(layer: BoreLayer): string {
  const lines = [
    `${layer.depthTop.toFixed(2)} – ${layer.depthBottom.toFixed(2)} m`,
    [layer.soilCode, ...layer.codes].join(" "),
  ];
  if (layer.soilText && layer.soilText !== layer.soilCode) {
    lines.push(layer.soilText);
  }
  if (layer.remark) {
    lines.push(layer.remark);
  }
  return lines.join("\n");
}

function formatSpecimenTitle(
  specimen: BoreSpecimen,
  t: TranslateFunction,
): string {
  const code = specimen.code ? ` (${specimen.code})` : "";
  const details = [
    formatCoded(specimen.disturbance),
    formatCoded(specimen.sampler),
    formatCoded(specimen.method),
  ].filter(Boolean);

  return [
    `${t("specimen")} ${specimen.number}${code}`,
    `${formatSpecimenDepths(specimen)} m`,
    ...(details.length > 0 ? [details.join(", ")] : []),
  ].join("\n");
}

import type {
  BoreLayer,
  BoreSpecimen,
  GefColumn,
} from "@bedrock-engineer/gef-parser";
import { describeSoilCode } from "@bedrock-engineer/gef-parser/spec";
import * as Plot from "@observablehq/plot";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import {
  BoreLogToolbar,
  PlotBesideTable,
  useBoreLogOptions,
} from "~/components/bore-log-layout";
import {
  type BoreLogLayer,
  buildBoreLogPlot,
} from "~/components/bore-log-plot";
import { Card, CardTitle } from "~/components/card";
import { Legend, LegendItem } from "~/components/legend-item";
import { PlotDownloadButtons } from "~/components/plot-download-buttons";
import { SoilLegend } from "~/components/soil-legend";
import { buildNenSoilBands, collectNenSoilLegend } from "~/util/nen-lithology";
import { PLOT_MARGINS, type TranslateFunction } from "~/util/plot-config";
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
  const options = useBoreLogOptions(surfaceNap);
  const { napSurface, tableLayout } = options;

  const minDepth = Math.min(...layers.map((layer) => layer.depthTop));
  const maxDepth = Math.max(...layers.map((layer) => layer.depthBottom));

  function render() {
    return buildBoreLogPlot({
      layers: layers.map((layer) => toBoreLogLayer(layer)),
      bands: buildNenSoilBands(layers),
      depthRange: [minDepth, maxDepth],
      width,
      height,
      marginRight: MARGIN_RIGHT,
      marginTop: 0,
      groundwaterLevel,
      napSurface,
      marks: [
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
      ],
      t: t as TranslateFunction,
    });
  }

  return (
    <Card>
      <BoreLogToolbar
        title={<CardTitle>{t("boreLog")}</CardTitle>}
        options={options}
        chart="gef_bore"
      />

      <PlotBesideTable
        render={render}
        deps={[
          layers,
          specimens,
          groundwaterLevel,
          napSurface,
          width,
          height,
          t,
        ]}
        containerRef={containerRef}
        nap={napSurface !== null}
        table={
          tableLayout !== "hidden" &&
          layers.length > 0 && (
            <GefLayerTable
              layers={layers}
              columns={columns}
              height={height}
              depthRange={[minDepth, maxDepth]}
              surfaceNap={surfaceNap}
              napMode={napSurface !== null}
              layout={tableLayout}
            />
          )
        }
      />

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

function toBoreLogLayer(layer: BoreLayer): BoreLogLayer {
  return {
    top: layer.depthTop,
    bottom: layer.depthBottom,
    label: describeSoilCode(layer.soil),
    title: formatLayerTitle(layer),
  };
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

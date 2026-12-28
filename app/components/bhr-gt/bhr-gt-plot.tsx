import { analytics } from "~/util/analytics";
import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { SegmentedControl } from "~/components/segmented-control";
import type { BHRGT } from "@bedrock-engineer/bro-xml-parser";
import type { BHRGTData } from "~/types/bro-data";
import { getLayers } from "~/types/bro-data";
import { LogSelector, useLogSelection } from "~/components/bore-log";
import {
  LAB_TEST_CATEGORIES,
  getLabTestCategories,
} from "./determination-types";
import { Card, CardTitle } from "~/components/card";
import { Legend, LegendItem } from "~/components/legend-item";
import { BhrgtDetailsTable } from "./bhr-gt-details-table";
import {
  DETAILS_HEADER_HEIGHT,
  type DetailsTableLayout,
} from "~/components/depth-table";
import { PlotDownloadButtons } from "~/components/plot-download-buttons";
import { PlotFigure } from "~/components/plot-figure";
import {
  buildBhrgtPlot,
  CATEGORY_ORDER,
  type SampleLine,
  type TranslateFunction,
} from "./bhr-gt-plot-render";

import { SoilLegend } from "~/components/soil-legend";
import { bhrgtLithology, collectSoilLegend } from "~/util/bro-lithology";

interface BhrgtPlotProps {
  data: BHRGTData;
  baseFilename: string;
  analysis?: BHRGT.BoreholeSampleAnalysis | null;
  /** Groundwater depth during drilling (m below surface) */
  groundwaterLevel?: number | null;
  /** Surface elevation (m NAP), enables the m-NAP depth-axis toggle. */
  surfaceNap?: number | null;
  width?: number;
  height?: number;
}

export function BHRGTPlot({
  data,
  width = 300,
  height = 800,
  baseFilename,
  analysis,
  groundwaterLevel,
  surfaceNap,
}: BhrgtPlotProps) {
  const { t } = useTranslation();
  const [napMode, setNapMode] = useState(false);
  const [tableLayout, setTableLayout] = useState<DetailsTableLayout | "hidden">(
    "scaled",
  );
  const { logs, activeLogIndex, setLogIndex, depthRange } =
    useLogSelection(data);
  const layers = getLayers(data, activeLogIndex);
  const [minDepth, maxDepth] = depthRange;

  // Build sample lines from analysis data
  const sampleLines: Array<SampleLine> = useMemo(() => {
    const sampleLines: Array<SampleLine> = [];

    for (const [intervalIndex, interval] of (
      analysis?.investigatedInterval ?? []
    ).entries()) {
      for (const category of getLabTestCategories(interval)) {
        sampleLines.push({
          beginDepth: interval.beginDepth,
          endDepth: interval.endDepth,
          category,
          intervalIndex,
        });
      }
    }

    return sampleLines;
  }, [analysis]);

  const containerRef = useRef<HTMLDivElement>(null);

  function render() {
    const plot = buildBhrgtPlot({
      layers,
      sampleLines,
      depthRange: [minDepth, maxDepth],
      groundwaterLevel,
      surfaceNap,
      napMode,
      width,
      height,
      t: t as TranslateFunction,
    });

    return plot;
  }

  const canShowNap = surfaceNap != null;

  // Legend entries reflect only the soils actually present in this borehole.
  const legendSoils = collectSoilLegend(
    layers.map((layer) => bhrgtLithology(layer)),
  );

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle>{t("boreLog")}</CardTitle>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {canShowNap && (
            <SegmentedControl
              aria-label={t("verticalReference")}
              label={t("depth")}
              value={napMode ? "nap" : "mv"}
              onChange={(reference) => {
                analytics.capture("chart_option_changed", {
                  chart: "bhr_gt",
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
                chart: "bhr_gt",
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

      <LogSelector
        logs={logs}
        value={activeLogIndex}
        onChange={(index) => {
          analytics.capture("chart_option_changed", {
            chart: "bhr_gt",
            option: "description_log",
            value: index,
          });
          setLogIndex(index);
        }}
      />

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
            {napMode ? "m NAP" : "m -mv"}
          </div>

          <PlotFigure
            render={render}
            deps={[
              layers,
              width,
              height,
              t,
              sampleLines,
              minDepth,
              maxDepth,
              groundwaterLevel,
              surfaceNap,
              napMode,
            ]}
            containerRef={containerRef}
          />
        </div>

        {/* On narrow screens the table scrolls sideways within its own box
            rather than widening the page. */}
        {tableLayout !== "hidden" && (
          <div className="scroll-fade-x min-w-0">
            <BhrgtDetailsTable
              layers={layers}
              height={height}
              depthRange={depthRange}
              surfaceNap={surfaceNap}
              napMode={napMode}
              layout={tableLayout}
            />
          </div>
        )}
      </div>

      {/* Soil type legend */}
      <SoilLegend soils={legendSoils} idPrefix="boreplot-legend" />

      {/* Lab test sample legend */}
      {sampleLines.length > 0 && (
        <div className="mbs-4">
          <h4 className="text-sm font-medium text-gray-12 mbe-2">
            {t("labTestSamples")}
          </h4>

          <Legend>
            {CATEGORY_ORDER.filter((category) =>
              sampleLines.some((line) => line.category === category),
            ).map((category) => (
              <LegendItem
                key={category}
                color={LAB_TEST_CATEGORIES[category].color}
                label={t(`labTestType.${category}`)}
              />
            ))}
          </Legend>
        </div>
      )}

      <PlotDownloadButtons
        containerRef={containerRef}
        filename={`${baseFilename}-boorstaat`}
      />
    </Card>
  );
}

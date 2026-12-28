import { analytics } from "~/util/analytics";
import { useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import type { BHRGT } from "@bedrock-engineer/bro-xml-parser";
import type { BHRGTData } from "~/types/bro-data";
import { getLayers } from "~/types/bro-data";
import { LogSelector, useLogSelection } from "~/components/bore-log";
import {
  BoreLogToolbar,
  PlotBesideTable,
  useBoreLogOptions,
} from "~/components/bore-log-layout";
import {
  LAB_TEST_CATEGORIES,
  getLabTestCategories,
} from "./determination-types";
import { Card, CardTitle } from "~/components/card";
import { Legend, LegendItem } from "~/components/legend-item";
import { BhrgtDetailsTable } from "./bhr-gt-details-table";
import { PlotDownloadButtons } from "~/components/plot-download-buttons";
import {
  buildBhrgtPlot,
  CATEGORY_ORDER,
  type SampleLine,
} from "./bhr-gt-plot-render";
import type { TranslateFunction } from "~/util/plot-config";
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
  const options = useBoreLogOptions(surfaceNap);
  const { napSurface, tableLayout } = options;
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
      napSurface,
      width,
      height,
      t: t as TranslateFunction,
    });

    return plot;
  }

  // Legend entries reflect only the soils actually present in this borehole.
  const legendSoils = collectSoilLegend(
    layers.map((layer) => bhrgtLithology(layer)),
  );

  return (
    <Card>
      <BoreLogToolbar
        title={<CardTitle>{t("boreLog")}</CardTitle>}
        options={options}
        chart="bhr_gt"
      />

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

      <PlotBesideTable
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
          napSurface,
        ]}
        containerRef={containerRef}
        nap={napSurface !== null}
        table={
          tableLayout !== "hidden" && (
            <BhrgtDetailsTable
              layers={layers}
              height={height}
              depthRange={depthRange}
              surfaceNap={surfaceNap}
              napMode={napSurface !== null}
              layout={tableLayout}
            />
          )
        }
      />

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

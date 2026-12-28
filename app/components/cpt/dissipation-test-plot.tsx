import * as Plot from "@observablehq/plot";
import { analytics } from "~/util/analytics";
import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { createWatermarkMark } from "~/util/plot-config";
import { Card, CardTitle } from "~/components/card";
import { PlotFigure } from "~/components/plot-figure";
import { CsvDownloadButton } from "~/components/csv-download-button";
import { SegmentedControl } from "~/components/segmented-control";
import type { DissipationRow, DissipationTest } from "~/types/bro-data";
import { dissipationTestToCsv } from "~/util/bro-csv";

type TimeScale = "linear" | "log" | "sqrt";

interface DissipationTestPlotsProps {
  tests: Array<DissipationTest>;
  baseFilename: string;
  /** Shown under the title, e.g. which linked tests aren't loaded */
  note?: ReactNode;
}

type PorePressureKey = "porePressureU1" | "porePressureU2" | "porePressureU3";

const PORE_PRESSURE_SERIES: Array<{
  key: PorePressureKey;
  label: string;
}> = [
  { key: "porePressureU1", label: "U1" },
  { key: "porePressureU2", label: "U2" },
  { key: "porePressureU3", label: "U3" },
];

/** A row with its elapsed time: only those can be plotted. */
type TimedRow = DissipationRow & { elapsedTime: number };

function timedRows(test: DissipationTest): Array<TimedRow> {
  return test.disResult.filter(
    (row): row is TimedRow => row.elapsedTime !== null,
  );
}

function getAvailableSeries(rows: Array<TimedRow>) {
  return PORE_PRESSURE_SERIES.filter((series) =>
    rows.some((m) => m[series.key] != null),
  );
}

export function DissipationTestPlots({
  tests,
  baseFilename,
  note,
}: DissipationTestPlotsProps) {
  const { t } = useTranslation();

  return (
    <Card>
      <CardTitle>{t("dissipationTests")}</CardTitle>
      {note && <p className="text-sm text-gray-11 mbe-4">{note}</p>}
      <div className="space-y-8">
        {tests.map((test, index) => {
          const filename = `${baseFilename}-dissipation-${test.penetrationLength ?? "unknown"}m`;
          return (
            <div key={index}>
              <div className="flex flex-wrap items-center justify-between gap-2 mbe-2">
                <h4 className="text-sm font-medium text-gray-12">
                  {t("dissipationTestAtDepth", {
                    depth: test.penetrationLength ?? "?",
                  })}
                  {test.phenomenonTime && (
                    <span className="text-gray-11 ms-2">
                      (
                      {new Date(
                        test.phenomenonTime.timePosition,
                      ).toLocaleDateString()}
                      )
                    </span>
                  )}
                </h4>
                <CsvDownloadButton
                  filename={filename}
                  fileType="DISS"
                  getCsv={() => dissipationTestToCsv(test)}
                />
              </div>
              <DissipationPlot test={test} filename={filename} />
            </div>
          );
        })}
      </div>
    </Card>
  );
}

interface DissipationPlotProps {
  test: DissipationTest;
  /** Base filename for the SVG/PNG download */
  filename: string;
}

function getXScaleConfig(scale: TimeScale, label: string): Plot.ScaleOptions {
  switch (scale) {
    case "log": {
      return { type: "log", label, grid: true };
    }
    case "sqrt": {
      return { type: "pow", exponent: 0.5, label: `√ ${label}`, grid: true };
    }
    case "linear": {
      return { label, grid: true };
    }
  }
}

function DissipationPlot({ test, filename }: DissipationPlotProps) {
  const { t } = useTranslation();
  const [timeScale, setTimeScale] = useState<TimeScale>("log");
  const rows = timedRows(test);

  function render() {
    if (rows.length === 0) {
      return null;
    }

    const availableSeries = getAvailableSeries(rows);
    const excludeZero = timeScale !== "linear";

    // Transform to long format for multi-series plotting
    // Filter out elapsedTime <= 0 for log/sqrt scales
    const longData = rows.flatMap((m) =>
      excludeZero && m.elapsedTime <= 0
        ? []
        : availableSeries.flatMap((series) => {
            const pressure = m[series.key];
            return pressure == null
              ? []
              : [
                  {
                    elapsedTime: m.elapsedTime,
                    pressure,
                    series: series.label,
                  },
                ];
          }),
    );

    const useColor = availableSeries.length > 1;

    const plot = Plot.plot({
      width: 640,
      height: 400,
      marginRight: 40,
      style: {
        backgroundColor: "white",
        overflow: "visible",
      },
      x: getXScaleConfig(timeScale, t("elapsedTimeSeconds")),
      y: {
        label: `${t("porePressure")} (MPa)`,
        grid: true,
      },
      ...(useColor
        ? {
            color: {
              legend: true,
            },
          }
        : {}),
      marks: [
        Plot.frame(),
        Plot.line(longData, {
          x: "elapsedTime",
          y: "pressure",
          ...(useColor ? { stroke: "series" } : {}),
        }),
        Plot.crosshair(longData, {
          x: "elapsedTime",
          y: "pressure",
        }),
        createWatermarkMark(t("chartWatermark"), {
          frameAnchor: "top-right",
          dx: -5,
          dy: 5,
        }),
      ],
    });

    return plot;
  }

  function renderConeResistance() {
    const excludeZero = timeScale !== "linear";
    const points = rows.flatMap((m) =>
      m.coneResistance === null || (excludeZero && m.elapsedTime <= 0)
        ? []
        : [{ elapsedTime: m.elapsedTime, coneResistance: m.coneResistance }],
    );
    if (points.length === 0) {
      return null;
    }

    return Plot.plot({
      width: 640,
      height: 300,
      marginRight: 40,
      style: {
        backgroundColor: "white",
        overflow: "visible",
      },
      x: getXScaleConfig(timeScale, t("elapsedTimeSeconds")),
      y: {
        label: `${t("cptColumn.coneResistance")} (MPa)`,
        grid: true,
      },
      marks: [
        Plot.frame(),
        Plot.line(points, { x: "elapsedTime", y: "coneResistance" }),
        Plot.crosshair(points, { x: "elapsedTime", y: "coneResistance" }),
        createWatermarkMark(t("chartWatermark"), {
          frameAnchor: "top-right",
          dx: -5,
          dy: 5,
        }),
      ],
    });
  }

  const hasConeResistance = rows.some((m) => m.coneResistance !== null);

  const options = [
    { value: "log", label: t("scaleLog") },
    { value: "sqrt", label: t("scaleSqrt") },
    { value: "linear", label: t("scaleLinear") },
  ] as const;

  return (
    <div>
      <SegmentedControl
        value={timeScale}
        onChange={(scale) => {
          analytics.capture("chart_option_changed", {
            chart: "cpt_dissipation",
            option: "time_scale",
            value: scale,
          });
          setTimeScale(scale);
        }}
        label={t("timeScale")}
        options={options}
        className="mbe-3"
      />
      <PlotFigure
        render={render}
        deps={[test, t, timeScale]}
        filename={filename}
      />
      {hasConeResistance && (
        <PlotFigure
          render={renderConeResistance}
          deps={[test, t, timeScale]}
          filename={`${filename}-qc`}
        />
      )}
    </div>
  );
}

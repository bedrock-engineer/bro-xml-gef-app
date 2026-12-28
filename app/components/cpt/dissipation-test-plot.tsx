import * as Plot from "@observablehq/plot";
import { analytics } from "~/util/analytics";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { Input, Label, NumberField } from "react-aria-components";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { createWatermarkMark } from "~/util/plot-config";
import { Card, CardTitle } from "~/components/card";
import { PlotFigure } from "~/components/plot-figure";
import { CsvDownloadButton } from "~/components/csv-download-button";
import { SegmentedControl } from "~/components/segmented-control";
import type { DissipationRow, DissipationTest } from "~/types/bro-data";
import { dissipationTestToCsv } from "~/util/bro-csv";
import { formatMeasure } from "~/util/format";
import { formatDate } from "~/util/format-date";

type TimeScale = "linear" | "log" | "sqrt";

interface DissipationTestPlotsProps {
  tests: Array<DissipationTest>;
  baseFilename: string;
  /** Shown under the title, e.g. which linked tests aren't loaded */
  note?: ReactNode;
  /** Groundwater level in m below the surface, from the file */
  groundwaterDepth: number | null;
}

/** Unit weight of water in kN/m³: hydrostatic pressure in kPa per metre */
const UNIT_WEIGHT_WATER = 9.81;

/**
 * Hydrostatic pore pressure u0 in kPa at a test's depth, for a groundwater level
 * at `groundwaterDepth` m below the surface. The penetration length stands in
 * for the depth, which slightly overstates u0 for an inclined CPT. Zero above
 * the groundwater level.
 */
function hydrostaticPressure(
  test: DissipationTest,
  groundwaterDepth: number | null,
): number | null {
  if (test.penetrationLength === null || groundwaterDepth === null) {
    return null;
  }
  const head = Math.max(0, test.penetrationLength - groundwaterDepth);
  return Math.round(UNIT_WEIGHT_WATER * head * 10) / 10;
}

type PorePressureKey = "porePressureU1" | "porePressureU2" | "porePressureU3";

const PORE_PRESSURE_SERIES: Array<{
  key: PorePressureKey;
  label: string;
}> = [
  { key: "porePressureU1", label: "u1" },
  { key: "porePressureU2", label: "u2" },
  { key: "porePressureU3", label: "u3" },
];

/** BRO gives pore pressures in MPa; dissipation readings read best in kPa. */
function toKPa(mpa: number): number {
  // Rounded to the Pa, so float noise (388.00000000000006) stays out of the
  // crosshair
  return Math.round(mpa * 1e6) / 1e3;
}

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

/**
 * The time axis every chart in the card shares, so a short test lines up with a
 * long one. Its unit follows the longest test: seconds stop reading well once a
 * test runs for many minutes.
 */
interface TimeAxis {
  scale: TimeScale;
  /** In `unit`; undefined without at least two distinct times */
  domain: [number, number] | undefined;
  unit: "s" | "min" | "h";
  /** Seconds per `unit` */
  seconds: number;
}

/** From the first unit whose threshold (s) the longest test passes */
const TIME_UNITS = [
  { unit: "h", seconds: 3600, from: 3 * 3600 },
  { unit: "min", seconds: 60, from: 10 * 60 },
  { unit: "s", seconds: 1, from: 0 },
] as const;

function getTimeAxis(
  tests: Array<DissipationTest>,
  scale: TimeScale,
): TimeAxis {
  const domain = getTimeDomain(tests, scale);
  const longest = domain?.[1] ?? 0;
  const { unit, seconds } =
    TIME_UNITS.find((candidate) => longest >= candidate.from) ?? TIME_UNITS[2];
  return {
    scale,
    domain: domain && [domain[0] / seconds, domain[1] / seconds],
    unit,
    seconds,
  };
}

/** An elapsed time in the axis unit, rounded so the crosshair stays legible */
function axisTime(elapsedTime: number, axis: TimeAxis): number {
  return Number((elapsedTime / axis.seconds).toPrecision(6));
}

/**
 * The time range of all tests in seconds. A log scale starts at the first
 * reading after t = 0.
 */
function getTimeDomain(
  tests: Array<DissipationTest>,
  scale: TimeScale,
): [number, number] | undefined {
  let min = Infinity;
  let max = -Infinity;
  for (const test of tests) {
    for (const { elapsedTime } of timedRows(test)) {
      if (scale === "log" && elapsedTime <= 0) {
        continue;
      }
      min = Math.min(min, elapsedTime);
      max = Math.max(max, elapsedTime);
    }
  }
  if (min >= max) {
    return undefined;
  }
  return scale === "log" ? [min, max] : [Math.min(0, min), max];
}

/** The pore pressure to normalise: u2 is the usual one, else u1 or u3 */
const NORMALISED_SERIES_ORDER: Array<PorePressureKey> = [
  "porePressureU2",
  "porePressureU1",
  "porePressureU3",
];

/** Excess pressure below this (kPa) is too little to normalise against */
const MIN_EXCESS_PRESSURE = 1;

interface NormalisedCurve {
  depth: number;
  /** Depth and series, for the legend ("12.5 m u2") */
  label: string;
  /** A null degree is a missing reading, which breaks the line */
  points: Array<{ elapsedTime: number; degree: number | null }>;
}

/**
 * A test's excess pore pressure as a share of its peak, in %: U = (u − u0) /
 * (ui − u0). ui is the peak reading rather than the first, so a test whose
 * pressure first rises (a dilatory response) still runs down from 100%. Null
 * without a depth or u0, or with too little excess pressure.
 */
function normalise(
  test: DissipationTest,
  hydrostatic: number | null,
): NormalisedCurve | null {
  if (test.penetrationLength === null || hydrostatic === null) {
    return null;
  }
  const rows = timedRows(test);
  const key = NORMALISED_SERIES_ORDER.find((candidate) =>
    rows.some((m) => m[candidate] != null),
  );
  const series = PORE_PRESSURE_SERIES.find((s) => s.key === key);
  if (!series) {
    return null;
  }
  const readings = rows.map((m) => {
    const pressure = m[series.key];
    return {
      elapsedTime: m.elapsedTime,
      pressure: pressure == null ? null : toKPa(pressure),
    };
  });
  const peak = Math.max(
    ...readings.flatMap((r) => (r.pressure === null ? [] : [r.pressure])),
  );
  const excess = peak - hydrostatic;
  if (excess < MIN_EXCESS_PRESSURE) {
    return null;
  }
  return {
    depth: test.penetrationLength,
    label: `${formatMeasure({ value: test.penetrationLength, uom: "m" })} ${series.label}`,
    points: readings.map((r) => ({
      elapsedTime: r.elapsedTime,
      degree:
        r.pressure === null
          ? null
          : Math.round(((r.pressure - hydrostatic) / excess) * 1000) / 10,
    })),
  };
}

/** Charts fit the card, between a phone's width and this */
const MAX_PLOT_WIDTH = 640;
const MIN_PLOT_WIDTH = 320;

export function DissipationTestPlots({
  tests: unsortedTests,
  baseFilename,
  note,
  groundwaterDepth,
}: DissipationTestPlotsProps) {
  const { t } = useTranslation();
  // Shallowest first, as a CPT is read; tests without a depth go last
  const tests = useMemo(
    () =>
      unsortedTests.toSorted(
        (a, b) =>
          (a.penetrationLength ?? Infinity) - (b.penetrationLength ?? Infinity),
      ),
    [unsortedTests],
  );
  const measureRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(MAX_PLOT_WIDTH);

  useEffect(() => {
    const element = measureRef.current;
    if (element === null) {
      return;
    }
    const observer = new ResizeObserver((entries) => {
      const measured = entries[0]?.contentRect.width;
      if (measured) {
        setWidth(
          Math.min(
            MAX_PLOT_WIDTH,
            Math.max(MIN_PLOT_WIDTH, Math.floor(measured)),
          ),
        );
      }
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, []);

  // A level entered here replaces the file's; clearing it goes back to that
  const [enteredDepth, setEnteredDepth] = useState<number | null>(null);
  const depth = enteredDepth ?? groundwaterDepth;
  // One time scale and time axis for every chart in the card
  const [timeScale, setTimeScale] = useState<TimeScale>("log");
  // Memoized: they are plot deps, so fresh objects would redraw every chart
  const timeAxis = useMemo(
    () => getTimeAxis(tests, timeScale),
    [tests, timeScale],
  );
  const curves = useMemo(
    () =>
      tests
        .map((test) => normalise(test, hydrostaticPressure(test, depth)))
        .filter((curve) => curve !== null),
    [tests, depth],
  );
  const leftOut = tests.length - curves.length;

  const scaleOptions = [
    { value: "log", label: t("scaleLog") },
    { value: "sqrt", label: t("scaleSqrt") },
    { value: "linear", label: t("scaleLinear") },
  ] as const;

  function getSourceText() {
    if (enteredDepth !== null) {
      return t("groundwaterEntered");
    }
    return groundwaterDepth === null
      ? t("groundwaterNotInFile")
      : t("groundwaterFromFile");
  }

  return (
    <Card>
      {/* Measures the card's content width for the charts */}
      <div ref={measureRef} />
      <CardTitle>{t("dissipationTests")}</CardTitle>
      {note && <p className="text-sm text-gray-11 mbe-4">{note}</p>}
      <NumberField
        value={depth ?? Number.NaN}
        onChange={(value) => {
          // NumberField reports a cleared input as NaN
          const entered = Number.isNaN(value) ? null : value;
          analytics.capture("chart_option_changed", {
            chart: "cpt_dissipation",
            option: "groundwater_level",
            value: entered === null ? "cleared" : "entered",
          });
          setEnteredDepth(entered);
        }}
        formatOptions={{ maximumFractionDigits: 3 }}
        className="flex flex-wrap items-center gap-x-2 gap-y-1 mbe-3 text-sm"
      >
        <Label className="text-gray-12">
          {t("groundwaterDepthBelowSurface")}
        </Label>
        <Input className="w-24 px-2 py-1 bg-gray-1 border border-gray-6 rounded-sm text-sm text-gray-12 tabular-nums" />
        <span className="text-gray-11">{getSourceText()}</span>
      </NumberField>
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
        options={scaleOptions}
        className="mbe-6"
      />
      {tests.length > 1 && (
        <div className="mbe-8">
          <h4 className="text-sm font-medium text-gray-12 mbe-2">
            {t("normalisedDissipation")}
          </h4>
          {curves.length > 1 ? (
            <>
              <p className="text-sm text-gray-11 mbe-2">
                {t("normalisedDissipationNote")}
                {leftOut > 0 &&
                  ` ${t("normalisedLeftOut", { count: leftOut })}`}
              </p>
              <NormalisedPlot
                curves={curves}
                timeAxis={timeAxis}
                width={width}
                filename={`${baseFilename}-dissipation-normalised`}
              />
            </>
          ) : (
            <p className="text-sm text-gray-11">
              {depth === null
                ? t("normalisedNeedsGroundwater")
                : t("normalisedTooFew")}
            </p>
          )}
        </div>
      )}
      <div className="space-y-8">
        {tests.map((test, index) => {
          const filename = `${baseFilename}-dissipation-${test.penetrationLength ?? "unknown"}m`;
          return (
            <div key={index}>
              <div className="flex flex-wrap items-center justify-between gap-2 mbe-2">
                <h4 className="text-sm font-medium text-gray-12">
                  {test.penetrationLength === null
                    ? t("dissipationTestDepthUnknown")
                    : t("dissipationTestAtDepth", {
                        depth: formatMeasure({
                          value: test.penetrationLength,
                          uom: "m",
                        }),
                      })}
                  {test.phenomenonTime && (
                    <span className="text-gray-11 ms-2">
                      ({formatDate(test.phenomenonTime.timePosition)})
                    </span>
                  )}
                </h4>
                <CsvDownloadButton
                  filename={filename}
                  fileType="DISS"
                  getCsv={() => dissipationTestToCsv(test)}
                />
              </div>
              <DissipationPlot
                test={test}
                filename={filename}
                hydrostatic={hydrostaticPressure(test, depth)}
                timeAxis={timeAxis}
                width={width}
              />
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
  /** Hydrostatic pore pressure u0 in kPa, when the groundwater level is known */
  hydrostatic: number | null;
  timeAxis: TimeAxis;
  width: number;
}

function getXScaleConfig(axis: TimeAxis, t: TFunction): Plot.ScaleOptions {
  const label = t("elapsedTimeIn", { unit: axis.unit });
  const { domain } = axis;
  switch (axis.scale) {
    case "log": {
      // Plain numbers: the default SI-prefix ticks ("20m" for 0.02) read as
      // metres or minutes
      return { type: "log", label, grid: true, domain, tickFormat: ",~g" };
    }
    case "sqrt": {
      return {
        type: "pow",
        exponent: 0.5,
        label: `√ ${label}`,
        grid: true,
        domain,
      };
    }
    case "linear": {
      return { label, grid: true, domain };
    }
  }
}

interface NormalisedPlotProps {
  curves: Array<NormalisedCurve>;
  timeAxis: TimeAxis;
  width: number;
  filename: string;
}

/** Every test's normalised dissipation on one chart, shallowest first */
function NormalisedPlot({
  curves,
  timeAxis,
  width,
  filename,
}: NormalisedPlotProps) {
  const { t } = useTranslation();

  function render() {
    const excludeZero = timeAxis.scale === "log";
    const points = curves.flatMap((curve) =>
      curve.points.flatMap((point) =>
        excludeZero && point.elapsedTime <= 0
          ? []
          : [
              {
                elapsedTime: axisTime(point.elapsedTime, timeAxis),
                degree: point.degree,
                label: curve.label,
              },
            ],
      ),
    );

    return Plot.plot({
      width,
      height: 400,
      marginRight: 40,
      style: {
        backgroundColor: "white",
        overflow: "visible",
      },
      x: getXScaleConfig(timeAxis, t),
      y: {
        label: "U = (u − u0) / (ui − u0) (%)",
        grid: true,
      },
      color: {
        legend: true,
        domain: curves.map((curve) => curve.label),
      },
      marks: [
        Plot.frame(),
        Plot.ruleY([0], { strokeOpacity: 0.6 }),
        // Where each curve crosses 50% is its t50
        Plot.ruleY([50], {
          stroke: "currentColor",
          strokeOpacity: 0.6,
          strokeDasharray: "4 3",
        }),
        Plot.text([50], {
          y: (value: number) => value,
          text: () => "U = 50%",
          frameAnchor: "right",
          textAnchor: "end",
          dx: -4,
          dy: -7,
          fill: "currentColor",
        }),
        Plot.line(points, {
          x: "elapsedTime",
          y: "degree",
          stroke: "label",
        }),
        Plot.crosshair(
          points.filter((point) => point.degree !== null),
          { x: "elapsedTime", y: "degree" },
        ),
        createWatermarkMark(t("chartWatermark"), {
          frameAnchor: "top-right",
          dx: -5,
          dy: 5,
        }),
      ],
    });
  }

  return (
    <PlotFigure
      render={render}
      deps={[curves, t, timeAxis, width]}
      filename={filename}
    />
  );
}

function DissipationPlot({
  test,
  filename,
  hydrostatic,
  timeAxis,
  width,
}: DissipationPlotProps) {
  const { t } = useTranslation();
  const rows = timedRows(test);
  const availableSeries = getAvailableSeries(rows);
  // A log scale can't place t ≤ 0; √t and linear can
  const excludeZero = timeAxis.scale === "log";

  // The first reading is usually at t = 0 and is the initial pore pressure the
  // dissipation is measured from, so say what the log scale leaves out
  const hiddenStart = excludeZero
    ? rows.find(
        (m) =>
          m.elapsedTime <= 0 &&
          availableSeries.some((series) => m[series.key] != null),
      )
    : undefined;

  function render() {
    if (availableSeries.length === 0) {
      return null;
    }

    // Long format for multi-series plotting. A missing reading stays in as
    // null, so the line breaks there instead of bridging the gap.
    const longData = availableSeries.flatMap((series) =>
      rows.flatMap((m) => {
        if (excludeZero && m.elapsedTime <= 0) {
          return [];
        }
        const pressure = m[series.key];
        return [
          {
            elapsedTime: axisTime(m.elapsedTime, timeAxis),
            pressure: pressure == null ? null : toKPa(pressure),
            series: series.label,
          },
        ];
      }),
    );

    const useColor = availableSeries.length > 1;

    const plot = Plot.plot({
      width,
      height: 400,
      marginRight: 40,
      style: {
        backgroundColor: "white",
        overflow: "visible",
      },
      x: getXScaleConfig(timeAxis, t),
      y: {
        // With one series there is no legend, so the label names it
        label: useColor
          ? `${t("porePressure")} (kPa)`
          : `${t("porePressure")} ${availableSeries[0]?.label} (kPa)`,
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
        ...(hydrostatic === null
          ? []
          : [
              // Hydrostatic pressure: where the pore pressure settles once the
              // excess has dissipated
              Plot.ruleY([hydrostatic], {
                stroke: "currentColor",
                strokeOpacity: 0.6,
                strokeDasharray: "4 3",
              }),
              Plot.text([hydrostatic], {
                y: (value: number) => value,
                text: (value: number) => `u0 ${value} kPa`,
                frameAnchor: "left",
                textAnchor: "start",
                dx: 4,
                dy: -7,
                fill: "currentColor",
              }),
            ]),
        Plot.line(longData, {
          x: "elapsedTime",
          y: "pressure",
          ...(useColor ? { stroke: "series" } : {}),
        }),
        Plot.crosshair(
          longData.filter((point) => point.pressure !== null),
          { x: "elapsedTime", y: "pressure" },
        ),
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
    // Missing readings stay in as null, so the line breaks there
    const points = rows.flatMap((m) =>
      excludeZero && m.elapsedTime <= 0
        ? []
        : [
            {
              elapsedTime: axisTime(m.elapsedTime, timeAxis),
              coneResistance: m.coneResistance,
            },
          ],
    );
    const measured = points.filter((point) => point.coneResistance !== null);
    if (measured.length === 0) {
      return null;
    }

    return Plot.plot({
      width,
      height: 300,
      marginRight: 40,
      style: {
        backgroundColor: "white",
        overflow: "visible",
      },
      x: getXScaleConfig(timeAxis, t),
      y: {
        label: `${t("cptColumn.coneResistance")} (MPa)`,
        grid: true,
      },
      marks: [
        Plot.frame(),
        Plot.line(points, { x: "elapsedTime", y: "coneResistance" }),
        Plot.crosshair(measured, { x: "elapsedTime", y: "coneResistance" }),
        createWatermarkMark(t("chartWatermark"), {
          frameAnchor: "top-right",
          dx: -5,
          dy: 5,
        }),
      ],
    });
  }

  const hasConeResistance = rows.some((m) => m.coneResistance !== null);

  if (rows.length === 0) {
    return <p className="text-sm text-gray-11">{t("dissipationNoReadings")}</p>;
  }

  return (
    <div>
      {hiddenStart && (
        <p className="text-sm text-gray-11 mbe-2">
          {t("dissipationStartHidden", {
            time: hiddenStart.elapsedTime,
            values: availableSeries
              .flatMap((series) => {
                const pressure = hiddenStart[series.key];
                return pressure == null
                  ? []
                  : [`${series.label} ${toKPa(pressure)} kPa`];
              })
              .join(", "),
          })}
        </p>
      )}
      <PlotFigure
        render={render}
        deps={[test, t, timeAxis, width, hydrostatic]}
        filename={filename}
      />
      {hasConeResistance && (
        <PlotFigure
          render={renderConeResistance}
          deps={[test, t, timeAxis, width]}
          filename={`${filename}-qc`}
        />
      )}
    </div>
  );
}

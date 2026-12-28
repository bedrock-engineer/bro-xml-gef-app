import * as Plot from "@observablehq/plot";
import { analytics } from "~/util/analytics";
import { useState } from "react";
import {
  Button,
  CheckboxButton,
  CheckboxField,
  CheckboxGroup,
  Input,
  Label,
  ListBox,
  ListBoxItem,
  NumberField,
  Popover,
  Select,
  SelectValue,
} from "react-aria-components";
import { useTranslation } from "react-i18next";
import {
  autoDomain,
  type ChartColumn,
  type CPTChartRow,
} from "~/util/chart-axes";
import { createWatermarkMark } from "~/util/plot-config";
import { nestPlots, type NestedPlotPanel } from "~/util/nest-plots";
import { useStickyState } from "~/util/use-sticky-state";
import { Card, CardTitle } from "~/components/card";
import { PlotFigure } from "~/components/plot-figure";
import { SegmentedControl } from "~/components/segmented-control";
import { CLASSIC_KEYS, ClassicCptPlot } from "./classic-cpt-plot";

const Y_AXIS_STORAGE_KEY = "cpt_y_axis";
const RANGE_MODE_STORAGE_KEY = "cpt_axis_range_mode";
const CUSTOM_RANGES_STORAGE_KEY = "cpt_axis_ranges";

type RangeMode = "auto" | "fixed" | "custom";

/** User-set ends of an x-axis; a missing end falls back to the automatic range. */
interface CustomRange {
  min?: number;
  max?: number;
}

type CustomRanges = Partial<Record<keyof CPTChartRow, CustomRange>>;

function isDepthChartColumn(col: ChartColumn): boolean {
  return (
    col.key === "penetrationLength" ||
    col.key === "depth" ||
    col.key === "elevationNAP"
  );
}

interface CptPlotsProps {
  data: Array<CPTChartRow>;
  xAxis: ChartColumn;
  yAxis: ChartColumn;
  availableChartColumns: Array<ChartColumn>;
  yAxisOptions?: Array<ChartColumn>;
  width?: number;
  height?: number;
  baseFilename: string;
}

export function CptPlots({
  data,
  xAxis: initialXAxis,
  yAxis: initialYAxis,
  availableChartColumns,
  yAxisOptions = [],
  width = 300,
  height = 800,
  baseFilename,
}: CptPlotsProps) {
  const { t } = useTranslation();
  const [selectedAxes, setSelectedAxes] = useState([initialXAxis.key]);
  // Sticky so the preference (e.g. plotting against NAP elevation) carries
  // over to the next CPT, also after clearing files or reloading the page.
  // A stored key the current file doesn't offer falls back to the detected
  // default via `currentYAxis` below, without overwriting the preference.
  const [selectedYAxis, setSelectedYAxis] = useStickyState<keyof CPTChartRow>(
    Y_AXIS_STORAGE_KEY,
    initialYAxis.key,
  );
  const [showClassic, setShowClassic] = useState(false);
  // Separate from `selectedAxes`: the classic chart draws all its parameters
  // by default, and switching views shouldn't lose either selection.
  const [selectedClassicAxes, setSelectedClassicAxes] = useState<
    Array<keyof CPTChartRow>
  >([...CLASSIC_KEYS]);
  // Sticky so the next CPT is drawn on the same scales, for comparison.
  const [rangeMode, setRangeMode] = useStickyState<RangeMode>(
    RANGE_MODE_STORAGE_KEY,
    "auto",
  );
  const [customRanges, setCustomRanges] = useStickyState<CustomRanges>(
    CUSTOM_RANGES_STORAGE_KEY,
    {},
  );

  const xAxisOptions = availableChartColumns.filter(
    (col) => !isDepthChartColumn(col),
  );

  const currentYAxis =
    yAxisOptions.find((opt) => opt.key === selectedYAxis) ?? initialYAxis;

  /** The x range in Auto mode, and the fallback for an empty Custom end */
  function autoXDomain(col: ChartColumn) {
    return autoDomain(data, col, { nice: true });
  }

  function domainFor(col: ChartColumn): [number, number] | undefined {
    if (rangeMode === "fixed") {
      return col.fixedDomain;
    }
    const range = customRanges[col.key];
    if (rangeMode === "auto" || range === undefined) {
      return autoXDomain(col);
    }
    const [autoMin, autoMax] = autoXDomain(col) ?? [];
    const min = range.min ?? autoMin;
    const max = range.max ?? autoMax;
    // An inverted or empty range would draw nothing; ignore it until fixed.
    if (min === undefined || max === undefined || min >= max) {
      return undefined;
    }
    return [min, max];
  }

  function setCustomRange(
    key: keyof CPTChartRow,
    end: keyof CustomRange,
    value: number,
  ) {
    setCustomRanges((previous) => ({
      ...previous,
      // NumberField reports a cleared input as NaN: back to the automatic range.
      [key]: {
        ...previous[key],
        [end]: Number.isNaN(value) ? undefined : value,
      },
    }));
  }

  const columnOptions = showClassic
    ? xAxisOptions.filter((col) => CLASSIC_KEYS.includes(col.key))
    : xAxisOptions;
  const checkedColumns = showClassic ? selectedClassicAxes : selectedAxes;
  const rangeColumns = columnOptions.filter((col) =>
    checkedColumns.includes(col.key),
  );

  return (
    <Card>
      <CardTitle>{t("graphs")}</CardTitle>

      <div className="mbe-4 grid gap-2">
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          <SegmentedControl
            value={showClassic ? "classic" : "columns"}
            onChange={(v) => {
              analytics.capture("chart_option_changed", {
                chart: "cpt",
                option: "chart_type",
                value: v,
              });
              setShowClassic(v === "classic");
            }}
            label={t("chartType")}
            options={[
              { value: "columns", label: t("columnCharts") },
              { value: "classic", label: t("classicCptChart") },
            ]}
          />

          <SegmentedControl
            value={rangeMode}
            onChange={(v) => {
              analytics.capture("chart_option_changed", {
                chart: "cpt",
                option: "axis_ranges",
                value: v,
              });
              setRangeMode(v);
            }}
            label={t("axisRanges")}
            options={[
              { value: "auto", label: t("autoDomains") },
              { value: "fixed", label: t("fixedDomains") },
              { value: "custom", label: t("customDomains") },
            ]}
          />
        </div>

        {rangeMode === "custom" && rangeColumns.length > 0 && (
          <div className="grid grid-cols-[auto_auto_auto] justify-start items-center gap-x-3 gap-y-1 text-sm text-gray-12">
            <span />
            <span className="text-gray-11">
              {showClassic ? "" : t("rangeMin")}
            </span>
            <span className="text-gray-11">{t("rangeMax")}</span>
            {rangeColumns.map((col) => {
              const [autoMin, autoMax] = autoXDomain(col) ?? [];
              const range = customRanges[col.key];
              return (
                <div key={col.key} className="contents">
                  <span>
                    {col.name} ({col.unit})
                  </span>
                  {/* The classic chart's scales all start at 0, so only the
                      max applies there. */}
                  {showClassic ? (
                    <span />
                  ) : (
                    <RangeInput
                      label={`${col.name} ${t("rangeMin")}`}
                      value={range?.min}
                      placeholder={autoMin}
                      onChange={(v) => {
                        setCustomRange(col.key, "min", v);
                      }}
                    />
                  )}
                  <RangeInput
                    label={`${col.name} ${t("rangeMax")}`}
                    value={range?.max}
                    placeholder={autoMax}
                    onChange={(v) => {
                      setCustomRange(col.key, "max", v);
                    }}
                  />
                </div>
              );
            })}
          </div>
        )}

        <CheckboxGroup
          value={checkedColumns}
          onChange={(v) => {
            analytics.capture("chart_option_changed", {
              chart: "cpt",
              option: showClassic ? "classic_columns" : "columns",
              value: v,
            });
            const keys = v as Array<keyof CPTChartRow>;
            if (showClassic) {
              setSelectedClassicAxes(keys);
            } else {
              setSelectedAxes(keys);
            }
          }}
        >
          <Label className="block text-sm font-medium text-gray-12 mbe-2">
            {t("columns")}
          </Label>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {columnOptions.map((x) => (
              <CheckboxField key={x.key} value={x.key}>
                <CheckboxButton className="flex items-center gap-2 group data-disabled:cursor-not-allowed">
                  <div className="size-4 border-2 border-gray-6 rounded-sm flex items-center justify-center group-data-selected:bg-green-9 group-data-selected:border-green-9 group-data-hovered:border-gray-8 group-data-selected:group-data-hovered:bg-green-10 group-data-pressed:scale-95 transition-colors motion-safe:transition-[color,background-color,border-color,scale]">
                    <svg
                      viewBox="0 0 18 18"
                      className="size-3 fill-none stroke-white stroke-2 opacity-0 group-data-selected:opacity-100"
                    >
                      <polyline points="1 9 7 14 15 4" />
                    </svg>
                  </div>

                  <span className="text-sm text-gray-12">
                    {x.name} ({x.unit})
                  </span>
                </CheckboxButton>
              </CheckboxField>
            ))}
          </div>
        </CheckboxGroup>

        <div className="flex-1">
          {yAxisOptions.length > 1 ? (
            <Select
              value={currentYAxis.key}
              onChange={(key) => {
                analytics.capture("chart_option_changed", {
                  chart: "cpt",
                  option: "y_axis",
                  value: key,
                });
                setSelectedYAxis(key as keyof CPTChartRow);
              }}
              className="w-full max-w-2xs"
            >
              <Label className="block text-sm font-medium text-gray-12 mbe-1">
                {t("yAxisVertical")}
              </Label>

              <Button className="w-full px-3 py-2 bg-gray-1 border border-gray-6 rounded-sm text-sm text-gray-12 text-start flex justify-between items-center hover:bg-gray-2">
                <SelectValue />
                <span aria-hidden="true">▼</span>
              </Button>

              <Popover className="w-(--trigger-width) bg-gray-1 border border-gray-6 rounded-sm shadow-lg">
                <ListBox className="max-h-60 overflow-auto p-1">
                  {yAxisOptions.map((opt) => (
                    <ListBoxItem
                      key={opt.key}
                      id={opt.key}
                      className="px-3 py-2 text-sm text-gray-12 cursor-pointer hover:bg-green-2 rounded-sm data-selected:bg-green-3"
                    >
                      {opt.name} ({opt.unit})
                    </ListBoxItem>
                  ))}
                </ListBox>
              </Popover>
            </Select>
          ) : (
            <div>
              <span className="block text-sm font-medium text-gray-12 mbe-1">
                {t("yAxisVertical")}
              </span>

              <div className="px-3 py-2 bg-gray-2 border border-gray-6 rounded-sm text-sm text-gray-12">
                {currentYAxis.name} ({currentYAxis.unit})
              </div>
            </div>
          )}
        </div>
      </div>

      {showClassic ? (
        <div className="flex justify-center flex-wrap">
          <ClassicCptPlot
            data={data}
            yAxis={currentYAxis}
            availableChartColumns={rangeColumns}
            height={height}
            baseFilename={baseFilename}
            domainFor={rangeMode === "auto" ? undefined : domainFor}
          />
        </div>
      ) : (
        <div className="overflow-x-auto">
          <CptTracksPlot
            data={data}
            height={height}
            width={width}
            yAxis={currentYAxis}
            xAxes={xAxisOptions.filter((col) => selectedAxes.includes(col.key))}
            reverseY={!currentYAxis.increasesUpward}
            domainFor={domainFor}
            filename={baseFilename}
          />
        </div>
      )}
    </Card>
  );
}

const FIRST_MARGIN_LEFT = 50;
const OTHER_MARGIN_LEFT = 15;
const MARGIN_RIGHT = 15;
// Set explicitly: Plot only makes room for the y-axis label on the first
// track, which would leave the later frames starting higher.
const MARGIN_TOP = 30;

interface CptTracksPlotProps {
  data: Array<CPTChartRow>;
  /** One track per x-axis, drawn left to right in this order. */
  xAxes: Array<ChartColumn>;
  yAxis: ChartColumn;
  /** Width of the first track; later tracks get the same frame width. */
  width: number;
  height: number;
  reverseY?: boolean;
  /** Base filename for the SVG/PNG download */
  filename: string;
  /** The x-domain of a track, or undefined when it has no values. */
  domainFor: (col: ChartColumn) => [number, number] | undefined;
}

/**
 * The selected CPT parameters as side-by-side tracks sharing one depth axis,
 * nested into a single SVG so they download as one figure.
 */
function CptTracksPlot({
  height,
  width,
  xAxes,
  yAxis,
  data,
  reverseY = true,
  filename,
  domainFor,
}: CptTracksPlotProps) {
  const { t } = useTranslation();

  // One shared depth domain, so the tracks line up row for row. It runs from
  // the surface (zero depth, or the surface level for elevation), not from
  // the first reading.
  const yDomain = autoDomain(data, yAxis);

  function render() {
    if (data.length === 0 || xAxes.length === 0) {
      return null;
    }

    const panels = xAxes.map((xAxis, index): NestedPlotPanel => {
      const isFirst = index === 0;
      const isLast = index === xAxes.length - 1;
      // Later tracks drop the y-axis margin, so they're narrower by the
      // difference and keep the same frame width as the first.
      const panelWidth = isFirst
        ? width
        : width - FIRST_MARGIN_LEFT + OTHER_MARGIN_LEFT;
      const xDomain = domainFor(xAxis);

      const plot = Plot.plot({
        height,
        width: panelWidth,
        marginLeft: isFirst ? FIRST_MARGIN_LEFT : OTHER_MARGIN_LEFT,
        marginRight: MARGIN_RIGHT,
        marginTop: MARGIN_TOP,
        style: {
          backgroundColor: "transparent",
          overflow: "visible",
        },
        x: {
          label: `${xAxis.name} (${xAxis.unit})`,
          grid: true,
          domain: xDomain,
        },
        y: {
          grid: true,
          reverse: reverseY,
          domain: yDomain,
          label: `${yAxis.name} (${yAxis.unit})`,
          ...(isFirst ? {} : { axis: null }),
        },
        marks: [
          Plot.frame(),
          Plot.lineX(data, {
            x: xAxis.key,
            y: yAxis.key,
            filter: (d: CPTChartRow) =>
              d[xAxis.key] != null && d[yAxis.key] != null,
            // Values outside a set domain (e.g. qc spikes above 30 MPa)
            // should clip at the frame instead of drawing past the axis.
            clip: xDomain !== undefined,
          }),
          Plot.crosshair(data, {
            x: xAxis.key,
            y: yAxis.key,
          }),
          // Once per figure, in its top-right corner.
          isLast
            ? createWatermarkMark(t("chartWatermark"), {
                frameAnchor: "top-right",
                dx: -5,
                dy: 5,
              })
            : null,
        ],
      });

      return { plot, width: panelWidth };
    });

    return nestPlots(panels, height);
  }

  return (
    <PlotFigure
      render={render}
      deps={[data, xAxes, yAxis, width, height, reverseY, domainFor, t]}
      filename={filename}
    />
  );
}

interface RangeInputProps {
  label: string;
  value: number | undefined;
  /** The automatic-range end shown while the input is empty. */
  placeholder: number | undefined;
  onChange: (value: number) => void;
}

function RangeInput({ label, value, placeholder, onChange }: RangeInputProps) {
  return (
    <NumberField
      aria-label={label}
      value={value ?? Number.NaN}
      onChange={onChange}
      formatOptions={{ maximumFractionDigits: 4 }}
    >
      <Input
        placeholder={placeholder?.toLocaleString(undefined, {
          maximumFractionDigits: 3,
        })}
        className="w-24 px-2 py-1 bg-gray-1 border border-gray-6 rounded-sm text-sm text-gray-12 tabular-nums placeholder:text-gray-9"
      />
    </NumberField>
  );
}

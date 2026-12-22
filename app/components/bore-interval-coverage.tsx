import {
  BHRG_UNITS,
  BHRGT_UNITS,
  type BHRG,
  type BHRGT,
} from "@bedrock-engineer/bro-xml-parser";
import * as Plot from "@observablehq/plot";
import { useFeatureFlagEnabled } from "~/util/analytics";
import { max } from "d3-array";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { type BHRGData, type BHRGTData, isBHRGTData } from "~/types/bro-data";
import { formatCode, formatQuantity } from "~/util/format";
import {
  createWatermarkMark,
  type TranslateFunction,
} from "~/util/plot-config";
import { Card, CardTitle } from "./card";
import { Legend, LegendItem } from "./legend-item";
import { PlotDownloadButtons } from "./plot-download-buttons";
import { PlotFigure } from "./plot-figure";

/** PostHog flag gating the whole card while the design is still settling. */
const FEATURE_FLAG = "bore-interval-coverage";

/** Half-width of a lane column in x-units (lanes are one unit apart). */
const LANE_HALF_WIDTH = 0.3;

/** An interval along the borehole; BHR-G leaves its depths optional. */
interface DepthInterval {
  /** In m. */
  beginDepth: number | null;
  /** In m. */
  endDepth: number | null;
}

interface CoverageInterval {
  top: number;
  bottom: number;
  details: Array<string>;
}

interface CoverageLane {
  label: string;
  color: string;
  /** BRO's unit code for the depths of the lane's intervals */
  depthUnit: string;
  intervals: Array<CoverageInterval>;
}

function toIntervals<T extends DepthInterval>(
  list: ReadonlyArray<T>,
  details: (interval: T) => Array<string | null>,
): Array<CoverageInterval> {
  const intervals: Array<CoverageInterval> = [];
  for (const interval of list) {
    const top = interval.beginDepth;
    const bottom = interval.endDepth;
    if (top === null || bottom === null) {
      continue;
    }
    intervals.push({
      top,
      bottom,
      details: details(interval).filter(
        (detail): detail is string => detail !== null,
      ),
    });
  }
  return intervals;
}

function buildLanes(
  data: BHRGTData | BHRGData,
  t: TranslateFunction,
): Array<CoverageLane> {
  const units = isBHRGTData(data) ? BHRGT_UNITS : BHRG_UNITS;
  const boring = data.boring;
  const logs = data.boreholeSampleDescription?.descriptiveBoreholeLog ?? [];
  const notDescribed = logs.flatMap((log) => log.notDescribedInterval);
  const investigated: ReadonlyArray<
    BHRG.InvestigatedInterval | BHRGT.InvestigatedInterval
  > = data.boreholeSampleAnalysis?.investigatedInterval ?? [];

  const lanes: Array<CoverageLane> = [
    {
      label: t("laneBored"),
      color: "#64748b", // slate-500
      depthUnit: units.boring.boredInterval.beginDepth,
      intervals: toIntervals(boring.boredInterval, (interval) => [
        formatCode(interval.boringTechnique),
        interval.boredDiameter == null
          ? null
          : `Ø ${formatQuantity(interval.boredDiameter, units.boring.boredInterval.boredDiameter)}`,
      ]),
    },
    {
      label: t("laneSampled"),
      color: "#16a34a", // green-600
      depthUnit: units.boring.sampledInterval.beginDepth,
      intervals: toIntervals(boring.sampledInterval, (interval) => [
        formatCode(interval.samplingMethod),
        formatCode(interval.samplingQuality),
      ]),
    },
    {
      label: t("laneCompleted"),
      color: "#9333ea", // purple-600
      depthUnit: units.boring.completedInterval.beginDepth,
      intervals: toIntervals(boring.completedInterval, (interval) => [
        interval.diameterPermanentCasing == null
          ? null
          : `Ø ${formatQuantity(interval.diameterPermanentCasing, units.boring.completedInterval.diameterPermanentCasing)}`,
      ]),
    },
    {
      label: t("laneNotDescribed"),
      color: "#dc2626", // red-600
      depthUnit:
        units.boreholeSampleDescription.descriptiveBoreholeLog
          .notDescribedInterval.beginDepth,
      intervals: toIntervals(notDescribed, (interval) => [
        formatCode(interval.noDescriptionReason),
      ]),
    },
    {
      label: t("laneInvestigated"),
      color: "#d97706", // amber-600
      depthUnit: units.boreholeSampleAnalysis.investigatedInterval.beginDepth,
      intervals: toIntervals(investigated, (interval) => [
        // BHR-G intervals have no analysis type
        "analysisType" in interval ? formatCode(interval.analysisType) : null,
        formatCode(interval.sampleQuality),
      ]),
    },
  ];

  return lanes.filter((lane) => lane.intervals.length > 0);
}

interface LaneSegment {
  x1: number;
  x2: number;
  y1: number;
  y2: number;
  color: string;
  title: string;
}

function buildCoveragePlot(
  lanes: Array<CoverageLane>,
  t: TranslateFunction,
  width: number,
  height: number,
): SVGSVGElement | HTMLElement {
  const segments: Array<LaneSegment> = lanes.flatMap((lane, index) =>
    lane.intervals.map((interval) => ({
      x1: index - LANE_HALF_WIDTH,
      x2: index + LANE_HALF_WIDTH,
      y1: interval.top,
      y2: interval.bottom,
      color: lane.color,
      title: [
        `${lane.label}: ${interval.top.toFixed(2)} – ${formatQuantity(interval.bottom, lane.depthUnit, 2)}`,
        ...interval.details,
      ].join("\n"),
    })),
  );

  const maxDepth = max(segments, (segment) => segment.y2) ?? 1;

  return Plot.plot({
    style: {
      overflow: "visible",
      backgroundColor: "white",
    },
    width,
    height,
    marginLeft: 55,
    marginRight: 30,
    marginTop: 34,
    marginBottom: 30,
    color: { type: "identity" },
    x: {
      axis: null,
      domain: [-0.6, lanes.length - 1 + 0.6],
    },
    y: {
      label: t("depthM"),
      grid: true,
      reverse: true,
      domain: [0, maxDepth * 1.02],
    },
    marks: [
      Plot.rect(segments, {
        x1: "x1",
        x2: "x2",
        y1: "y1",
        y2: "y2",
        fill: "color",
        fillOpacity: 0.85,
        stroke: "white",
        strokeWidth: 0.5,
        title: "title",
        tip: true,
      }),
      Plot.text(
        lanes.map((lane, index) => ({ x: index, label: lane.label })),
        {
          x: "x",
          y: () => 0,
          text: "label",
          textAnchor: "middle",
          dy: -14,
          fontSize: 10,
          fontWeight: "bold",
        },
      ),
      Plot.frame(),
      createWatermarkMark(t("chartWatermark")),
    ],
  });
}

interface BoreIntervalCoverageProps {
  data: BHRGTData | BHRGData;
  baseFilename: string;
  height?: number;
}

/**
 * Depth-coverage strips for a borehole: one column per evidence kind (bored,
 * sampled, completed, not described, lab analyzed), each showing its depth
 * intervals, so gaps and overlaps are visible at a glance. Renders nothing
 * when the file carries no intervals.
 *
 * Behind the `bore-interval-coverage` PostHog flag until the design settles;
 * with the flag off (and during SSR, where flags aren't loaded) it renders
 * nothing.
 */
export function BoreIntervalCoverage(props: BoreIntervalCoverageProps) {
  const enabled = useFeatureFlagEnabled(FEATURE_FLAG);

  if (!enabled) {
    return null;
  }

  return <BoreIntervalCoverageCard {...props} />;
}

function BoreIntervalCoverageCard({
  data,
  baseFilename,
  height = 420,
}: BoreIntervalCoverageProps) {
  const { t } = useTranslation();
  const containerRef = useRef<HTMLDivElement>(null);
  const lanes = buildLanes(data, t as TranslateFunction);
  const width = Math.max(300, lanes.length * 110 + 85);

  if (lanes.length === 0) {
    return null;
  }

  return (
    <Card>
      <CardTitle>{t("depthCoverage")}</CardTitle>

      {/* lanes is derived from data, so data stands in for it in deps */}
      <PlotFigure
        render={() =>
          buildCoveragePlot(lanes, t as TranslateFunction, width, height)
        }
        deps={[data, width, height, t]}
        containerRef={containerRef}
      />

      <Legend className="mbs-2">
        {lanes.map((lane) => (
          <LegendItem key={lane.label} color={lane.color} label={lane.label} />
        ))}
      </Legend>

      <PlotDownloadButtons
        containerRef={containerRef}
        filename={`${baseFilename}-trajecten`}
      />
    </Card>
  );
}

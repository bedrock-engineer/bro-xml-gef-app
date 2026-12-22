import { BHRGT_UNITS, type BHRGT } from "@bedrock-engineer/bro-xml-parser";
import * as Plot from "@observablehq/plot";
import { formatQuantity, withUnit } from "~/util/format";
import {
  CHART_COLORS,
  createWatermarkMark,
  type TranslateFunction,
} from "~/util/plot-config";

const STEP_UNITS =
  BHRGT_UNITS.boreholeSampleAnalysis.investigatedInterval
    .settlementCharacteristicsDetermination.determinationStep;

/**
 * Whether the determination is rate-controlled (CRS). Its steps carry no 24 h
 * point; the curve is in the stress records of each step instead.
 */
export function isRateControlled(
  data: BHRGT.SettlementCharacteristicsDetermination,
): boolean {
  return data.determinationMethod.code === "samendrukkenSnelheidgestuurd";
}

/** The steps in `stepNumber` order, the order the test went through them. */
export function stepsInOrder(
  data: BHRGT.SettlementCharacteristicsDetermination,
): Array<BHRGT.DeterminationStep> {
  return data.determinationStep.toSorted((a, b) => a.stepNumber - b.stepNumber);
}

export interface StepTypeStyle {
  /** Translation key of the legend label, null to name the step type by code */
  labelKey: "loading" | "unloading" | "relaxation" | null;
  color: string;
  dash: string | null;
}

/** Line style per BRO step type (code list `urn:bro:bhrgt:StepType`). */
const STEP_TYPE_STYLES: Record<string, StepTypeStyle> = {
  belastingstap: { labelKey: "loading", color: "#2563eb", dash: null },
  ontlastingstap: { labelKey: "unloading", color: "#dc2626", dash: "4,4" },
  relaxatiestap: { labelKey: "relaxation", color: "#16a34a", dash: "1,3" },
};

/** For a step type outside the code list; the legend names it by its code. */
const OTHER_STEP_TYPE_STYLE: StepTypeStyle = {
  labelKey: null,
  color: "#6b7280",
  dash: null,
};

export function stepTypeStyle(stepType: string): StepTypeStyle {
  return STEP_TYPE_STYLES[stepType] ?? OTHER_STEP_TYPE_STYLE;
}

interface CompressionPoint {
  stress: number;
  strain: number;
  stepNumber: number;
  stepType: string;
}

/**
 * The compression curve as one path through the steps in `stepNumber` order:
 * the 24 h point of each step for a load-controlled test, every stress record
 * (effective vertical stress, strain) of each step for a rate-controlled one.
 */
export function buildCompressionPath(
  data: BHRGT.SettlementCharacteristicsDetermination,
): Array<CompressionPoint> {
  const rateControlled = isRateControlled(data);
  // Stress must be positive for the log axis; a zero (seating) or malformed
  // point would otherwise break the whole plot rather than drop the point.
  return stepsInOrder(data).flatMap((step) =>
    stepCurvePoints(step, rateControlled)
      .filter((point) => point.stress > 0)
      .map((point) => ({
        ...point,
        stepNumber: step.stepNumber,
        stepType: step.stepType.code,
      })),
  );
}

/** The (stress, strain) points one step contributes to the compression curve. */
function stepCurvePoints(
  step: BHRGT.DeterminationStep,
  rateControlled: boolean,
): Array<{ stress: number; strain: number }> {
  if (rateControlled) {
    return step.stressChangeDuringSettlement.map((record) => ({
      stress: record.verticalEffectiveStress,
      strain: record.verticalStrain,
    }));
  }
  return step.verticalStress !== null && step.strainPoint24hours !== null
    ? [{ stress: step.verticalStress, strain: step.strainPoint24hours }]
    : [];
}

/** The step types along the path, in the order they first occur. */
export function compressionStepTypes(
  path: Array<CompressionPoint>,
): Array<string> {
  return [...new Set(path.map((point) => point.stepType))];
}

/**
 * Split the path into runs of the same step type. Each run starts at the last
 * point of the run before it, so the runs join into one continuous path and
 * every segment is styled by the step it leads into.
 */
function splitIntoRuns(
  path: Array<CompressionPoint>,
): Array<CompressionPoint & { run: number }> {
  const result: Array<CompressionPoint & { run: number }> = [];
  let run = -1;
  let previous: CompressionPoint | undefined;
  for (const point of path) {
    if (previous?.stepType !== point.stepType) {
      run += 1;
      if (previous) {
        result.push({ ...previous, stepType: point.stepType, run });
      }
    }
    result.push({ ...point, run });
    previous = point;
  }
  return result;
}

/** A load-controlled step's 24 h point is read at 1440 min (`strainPoint24hours`). */
const MINUTES_PER_DAY = 1440;

/**
 * Build per-step settlement time curves (log time axis in minutes, as lab
 * reports draw them), one line per step, colored by step and labeled with the
 * step's vertical stress when known. `getPoints` gives the records' elapsed
 * time in seconds, BRO's unit. BRO counts it from the start of the first step,
 * but some files restart it at every step, so each step is measured from its
 * own first record. That record falls at t = 0, which a log axis cannot show,
 * and is left out: in the files that restart the time it is a (0, 0) record
 * whose strain is not the step's. `markDay` draws the 24 h line. Returns null
 * when no step carries the series.
 */
function buildStepTimePlot(
  data: BHRGT.SettlementCharacteristicsDetermination,
  t: TranslateFunction,
  getPoints: (step: BHRGT.DeterminationStep) => Array<{ x: number; y: number }>,
  yConfig: { label: string; reverse?: boolean },
  markDay: boolean,
): (SVGSVGElement | HTMLElement) | null {
  const stepGroups = stepsInOrder(data).flatMap((step, stepIndex) => {
    const [first, ...rest] = getPoints(step);
    if (first === undefined) {
      return [];
    }
    const group = rest
      .map((point) => ({ x: (point.x - first.x) / 60, y: point.y }))
      .filter((point) => point.x > 0);
    return group.length > 0 ? [{ step, stepIndex, group }] : [];
  });

  if (stepGroups.length === 0) {
    return null;
  }

  const stepName = (step: BHRGT.DeterminationStep) =>
    `${t("step")} ${step.stepNumber}`;
  const stepStress = (step: BHRGT.DeterminationStep) =>
    formatQuantity(step.verticalStress, STEP_UNITS.verticalStress);

  return Plot.plot({
    width: 600,
    height: 400,
    // Room for the direct labels at the line ends
    marginRight: 60,
    style: { backgroundColor: "white" },
    x: {
      type: "log",
      label: withUnit(t("timeSinceStepStart"), "min"),
      // Plain numbers: d3's default log ticks use SI prefixes ("1k")
      tickFormat: "~g",
      grid: true,
    },
    y: {
      grid: true,
      ...yConfig,
    },
    marks: [
      Plot.frame(),
      ...(markDay
        ? [
            Plot.ruleX([MINUTES_PER_DAY], {
              stroke: "#9ca3af",
              strokeDasharray: "4,4",
            }),
            Plot.text(["24 h"], {
              x: MINUTES_PER_DAY,
              frameAnchor: "top",
              dy: 4,
              dx: -3,
              textAnchor: "end",
              fill: "#6b7280",
              fontSize: 9,
            }),
          ]
        : []),
      ...stepGroups.map(({ step, stepIndex, group }) => {
        const stress = stepStress(step);
        return Plot.line(group, {
          x: "x",
          y: "y",
          stroke: CHART_COLORS[stepIndex % CHART_COLORS.length],
          strokeWidth: 1.5,
          title: () =>
            stress === null ? stepName(step) : `${stepName(step)}: ${stress}`,
          tip: true,
        });
      }),
      // Each curve is labeled at its end with the step's stress (or number),
      // so steps can be told apart without hovering
      ...stepGroups.map(({ step, stepIndex, group }) =>
        Plot.text(group.slice(-1), {
          x: "x",
          y: "y",
          text: () => stepStress(step) ?? stepName(step),
          dx: 6,
          textAnchor: "start",
          fill: CHART_COLORS[stepIndex % CHART_COLORS.length],
          fontSize: 9,
        }),
      ),
      createWatermarkMark(t("chartWatermark"), {
        frameAnchor: "top-right",
        dx: -5,
        dy: 5,
      }),
    ],
  });
}

/**
 * Vertical strain vs time from the stress records of each step, reversed y.
 */
export function buildSettlementTimeSeriesPlot(
  data: BHRGT.SettlementCharacteristicsDetermination,
  t: TranslateFunction,
): (SVGSVGElement | HTMLElement) | null {
  return buildStepTimePlot(
    data,
    t,
    (step) =>
      step.stressChangeDuringSettlement.map((point) => ({
        x: point.elapsedTime,
        y: point.verticalStrain,
      })),
    {
      label: withUnit(
        t("verticalStrainAxisLabel"),
        STEP_UNITS.stressChangeDuringSettlement.verticalStrain,
      ),
      reverse: true,
    },
    !isRateControlled(data),
  );
}

/**
 * Vertical strain vs time from the height change records of each step (BRO
 * records the height change as strain), reversed y.
 */
export function buildSettlementHeightChangePlot(
  data: BHRGT.SettlementCharacteristicsDetermination,
  t: TranslateFunction,
): (SVGSVGElement | HTMLElement) | null {
  return buildStepTimePlot(
    data,
    t,
    (step) =>
      step.heightChangeDuringSettlement.map((point) => ({
        x: point.elapsedTime,
        y: point.verticalStrain,
      })),
    {
      label: withUnit(
        t("verticalStrainAxisLabel"),
        STEP_UNITS.heightChangeDuringSettlement.verticalStrain,
      ),
      reverse: true,
    },
    !isRateControlled(data),
  );
}

/**
 * Build the settlement compression curve (vertical strain vs effective
 * vertical stress, log x-axis, reversed y): one path through the steps in
 * order, each segment styled by the type of the step it leads into. A
 * load-controlled test also gets a dot per 24 h point. Returns null when there
 * are no compression points.
 */
export function buildSettlementCharacteristicsPlot(
  data: BHRGT.SettlementCharacteristicsDetermination,
  t: TranslateFunction,
): (SVGSVGElement | HTMLElement) | null {
  const path = buildCompressionPath(data);

  if (path.length === 0) {
    return null;
  }

  const runs = splitIntoRuns(path);
  const stepTypes = compressionStepTypes(path);
  const rateControlled = isRateControlled(data);
  const showDots = !rateControlled;
  // The path's points come from the stress records of a rate-controlled test
  // and from the 24 h points of a load-controlled one (`stepCurvePoints`).
  const stressUnit = rateControlled
    ? STEP_UNITS.stressChangeDuringSettlement.verticalEffectiveStress
    : STEP_UNITS.verticalStress;
  const strainUnit = rateControlled
    ? STEP_UNITS.stressChangeDuringSettlement.verticalStrain
    : STEP_UNITS.strainPoint24hours;

  return Plot.plot({
    width: 600,
    height: 400,
    style: { backgroundColor: "white" },
    x: {
      type: "log",
      label: withUnit(t("verticalStressAxisLabel"), stressUnit),
      grid: true,
    },
    y: {
      label: withUnit(t("verticalStrainAxisLabel"), strainUnit),
      reverse: true,
      grid: true,
    },
    marks: [
      Plot.frame(),
      ...stepTypes.map((stepType) => {
        const style = stepTypeStyle(stepType);
        return Plot.line(
          runs.filter((point) => point.stepType === stepType),
          {
            x: "stress",
            y: "strain",
            z: "run",
            stroke: style.color,
            strokeWidth: 2,
            strokeDasharray: style.dash ?? undefined,
          },
        );
      }),
      ...(showDots
        ? stepTypes.map((stepType) =>
            Plot.dot(
              path.filter((point) => point.stepType === stepType),
              {
                x: "stress",
                y: "strain",
                fill: stepTypeStyle(stepType).color,
                r: 5,
                title: (point: CompressionPoint) =>
                  `${t("step")} ${point.stepNumber}`,
              },
            ),
          )
        : []),
      createWatermarkMark(t("chartWatermark"), {
        frameAnchor: "top-right",
        dx: -5,
        dy: 5,
      }),
    ],
  });
}

const RECORD_UNITS = STEP_UNITS.stressChangeDuringSettlement;

interface RateRecord {
  /** Hours since the start of the test */
  hours: number;
  /** Effective vertical stress σ′v */
  stress: number;
  /** Excess pore water pressure Δu, null where not recorded (relaxation) */
  porePressure: number | null;
  stepNumber: number;
  stepType: string;
}

/**
 * The stress records of a rate-controlled test, in step order, with the time in
 * hours since the start of the test. BRO counts the elapsed time (in seconds)
 * from the start of the first step. Consecutive steps can share a few seconds
 * at their boundary, but a step whose time starts before the step before it
 * started restarts the count, and is moved on to follow that step.
 */
function rateRecords(
  data: BHRGT.SettlementCharacteristicsDetermination,
): Array<RateRecord> {
  const result: Array<RateRecord> = [];
  let offset = 0;
  let previousStart = -Infinity;
  let previousEnd = 0;
  for (const step of stepsInOrder(data)) {
    const records = step.stressChangeDuringSettlement;
    const first = records[0];
    const last = records.at(-1);
    if (first === undefined || last === undefined) {
      continue;
    }
    if (first.elapsedTime + offset <= previousStart) {
      offset = previousEnd - first.elapsedTime;
    }
    previousStart = first.elapsedTime + offset;
    for (const record of records) {
      result.push({
        hours: (record.elapsedTime + offset) / 3600,
        stress: record.verticalEffectiveStress,
        porePressure: record.excessPoreWaterPressure,
        stepNumber: step.stepNumber,
        stepType: step.stepType.code,
      });
    }
    previousEnd = last.elapsedTime + offset;
  }
  return result;
}

/** One line per step, styled by its step type as in the compression curve. */
function stepLines(
  records: Array<RateRecord>,
  x: (record: RateRecord) => number,
  y: (record: RateRecord) => number,
) {
  const stepTypes = [...new Set(records.map((record) => record.stepType))];
  return stepTypes.map((stepType) => {
    const style = stepTypeStyle(stepType);
    return Plot.line(
      records.filter((record) => record.stepType === stepType),
      {
        x,
        y,
        z: "stepNumber",
        stroke: style.color,
        strokeWidth: 1.5,
        strokeDasharray: style.dash ?? undefined,
      },
    );
  });
}

/** Δu/σv in percent, with the total vertical stress σv = σ′v + Δu. */
function porePressureRatio(record: RateRecord): number {
  const porePressure = record.porePressure ?? 0;
  return (100 * porePressure) / (record.stress + porePressure);
}

/**
 * Build the pore pressure ratio of a rate-controlled test, Δu/σv against σ′v
 * on the compression curve's log stress axis. The total vertical stress is
 * σv = σ′v + Δu, as BRO defines σ′v = σv − Δu (catalogue 6.3.49). The ratio
 * shows whether the rate of strain was slow enough for the pore pressure to
 * stay small. Records without Δu (relaxation steps) and with σ′v ≤ 0 are left
 * out. Returns null when no record has a ratio.
 */
export function buildPorePressureRatioPlot(
  data: BHRGT.SettlementCharacteristicsDetermination,
  t: TranslateFunction,
): (SVGSVGElement | HTMLElement) | null {
  const records = rateRecords(data).filter(
    (record) =>
      record.porePressure !== null &&
      record.stress > 0 &&
      record.stress + record.porePressure > 0,
  );
  if (records.length === 0) {
    return null;
  }

  return Plot.plot({
    width: 600,
    height: 300,
    style: { backgroundColor: "white" },
    x: {
      type: "log",
      label: withUnit(
        t("verticalStressAxisLabel"),
        RECORD_UNITS.verticalEffectiveStress,
      ),
      grid: true,
    },
    y: {
      label: withUnit(t("porePressureRatioAxisLabel"), "%"),
      grid: true,
    },
    marks: [
      Plot.frame(),
      Plot.ruleY([0], { stroke: "#9ca3af" }),
      ...stepLines(records, (record) => record.stress, porePressureRatio),
      createWatermarkMark(t("chartWatermark"), {
        frameAnchor: "top-right",
        dx: -5,
        dy: 5,
      }),
    ],
  });
}

/**
 * Build one quantity of a rate-controlled test against time in hours since the
 * start of the test, one line per step styled by its type. Returns null when
 * no record has the quantity.
 */
function buildRateHistoryPlot(
  data: BHRGT.SettlementCharacteristicsDetermination,
  t: TranslateFunction,
  value: (record: RateRecord) => number | null,
  yLabel: string,
): (SVGSVGElement | HTMLElement) | null {
  const records = rateRecords(data).filter((record) => value(record) !== null);
  if (records.length === 0) {
    return null;
  }

  return Plot.plot({
    width: 600,
    height: 220,
    style: { backgroundColor: "white" },
    x: {
      label: withUnit(t("timeSinceTestStart"), "h"),
      grid: true,
    },
    y: {
      label: yLabel,
      grid: true,
    },
    marks: [
      Plot.frame(),
      ...stepLines(
        records,
        (record) => record.hours,
        (record) => value(record) ?? 0,
      ),
      createWatermarkMark(t("chartWatermark"), {
        frameAnchor: "top-right",
        dx: -5,
        dy: 5,
      }),
    ],
  });
}

/** The effective vertical stress of a rate-controlled test over time. */
export function buildStressHistoryPlot(
  data: BHRGT.SettlementCharacteristicsDetermination,
  t: TranslateFunction,
): (SVGSVGElement | HTMLElement) | null {
  return buildRateHistoryPlot(
    data,
    t,
    (record) => record.stress,
    withUnit(
      t("verticalStressAxisLabel"),
      RECORD_UNITS.verticalEffectiveStress,
    ),
  );
}

/** The excess pore water pressure of a rate-controlled test over time. */
export function buildPorePressureHistoryPlot(
  data: BHRGT.SettlementCharacteristicsDetermination,
  t: TranslateFunction,
): (SVGSVGElement | HTMLElement) | null {
  return buildRateHistoryPlot(
    data,
    t,
    (record) => record.porePressure,
    withUnit(
      t("excessPorePressureAxisLabel"),
      RECORD_UNITS.excessPoreWaterPressure,
    ),
  );
}

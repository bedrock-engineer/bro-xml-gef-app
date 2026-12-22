import type { BHRGT, Coded } from "@bedrock-engineer/bro-xml-parser";

/** A test and the investigated interval its specimen was taken from. */
export interface Specimen<T> {
  test: T;
  interval: BHRGT.InvestigatedInterval;
}

/**
 * How far below the previous specimen's interval (in metres, BRO's unit for
 * interval depths) a specimen may start and still belong to the same series.
 * In BRO data the specimens of one series lie at most about 0.1 m apart, and
 * separate series at least a metre.
 */
const SERIES_GAP = 0.5;

/**
 * The specimens of a borehole grouped into test series. BRO registers each
 * specimen of a series (e.g. a triaxial test at three consolidation stresses)
 * in its own investigated interval, and does not group them. A series here is
 * a run of intervals, in the order of the document, whose tests share their
 * determination method and each start within `SERIES_GAP` of the previous
 * specimen's interval. A test on its own is a series of one.
 */
export function testSeries<T extends { determinationMethod: Coded }>(
  intervals: ReadonlyArray<BHRGT.InvestigatedInterval>,
  testsOf: (interval: BHRGT.InvestigatedInterval) => ReadonlyArray<T>,
): Array<Array<Specimen<T>>> {
  const series: Array<Array<Specimen<T>>> = [];
  let current: Array<Specimen<T>> = [];
  for (const interval of intervals) {
    for (const test of testsOf(interval)) {
      const previous = current.at(-1);
      const continues =
        previous?.test.determinationMethod.code ===
          test.determinationMethod.code &&
        Math.abs(interval.beginDepth - previous.interval.endDepth) <=
          SERIES_GAP;
      if (!continues && current.length > 0) {
        series.push(current);
        current = [];
      }
      current.push({ test, interval });
    }
  }
  if (current.length > 0) {
    series.push(current);
  }
  return series;
}

/** The series one of whose specimens comes from `interval`, if any. */
export function seriesOf<T>(
  series: ReadonlyArray<Array<Specimen<T>>>,
  interval: BHRGT.InvestigatedInterval,
): Array<Specimen<T>> | undefined {
  return series.find((specimens) =>
    specimens.some((specimen) => specimen.interval === interval),
  );
}

import { BHRGT_UNITS } from "@bedrock-engineer/bro-xml-parser";
import { useTranslation } from "react-i18next";
import { formatMeasure } from "~/util/format";
import type { Specimen } from "./test-series";

const DEPTH_UNIT =
  BHRGT_UNITS.boreholeSampleAnalysis.investigatedInterval.beginDepth;

/** A specimen's interval, as "3.62 – 3.72 m". */
export function specimenDepth(specimen: Specimen<unknown>): string {
  return `${specimen.interval.beginDepth.toFixed(2)} – ${formatMeasure({ value: specimen.interval.endDepth, uom: DEPTH_UNIT }, 2)}`;
}

interface SeriesHeadingProps {
  specimens: ReadonlyArray<Specimen<unknown>>;
}

/**
 * Under a test's title: for a series of specimens, how many, over which depths,
 * and that the app grouped them (BRO does not). Nothing for a single test.
 */
export function SeriesHeading({ specimens }: SeriesHeadingProps) {
  const { t } = useTranslation();
  const first = specimens[0];
  const last = specimens.at(-1);
  if (specimens.length < 2 || !first || !last) {
    return null;
  }
  return (
    <p className="text-sm text-gray-11 mbe-4">
      {t("testSeries", {
        count: specimens.length,
        from: first.interval.beginDepth.toFixed(2),
        to: formatMeasure(
          { value: last.interval.endDepth, uom: DEPTH_UNIT },
          2,
        ),
      })}
    </p>
  );
}

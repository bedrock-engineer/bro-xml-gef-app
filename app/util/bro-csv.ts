import {
  BHRG_UNITS,
  BHRGT_UNITS,
  CPT_UNITS,
} from "@bedrock-engineer/bro-xml-parser";
import { csvFormat } from "d3-dsv";
import {
  type BHRGData,
  type BHRGTData,
  type CPTData,
  type DissipationTest,
  type GLDData,
  getMeasurements,
} from "~/types/bro-data";
import { getObservationType } from "~/util/gld";

/** The BRO types with a table worth exporting; a GMW is metadata only. */
export type CsvBROData = CPTData | BHRGTData | BHRGData | GLDData;

type Cell = string | number | boolean;
type Row = Record<string, Cell>;

/** The units of a record's numbers, in its shape (the parser's `*_UNITS`). */
type Units = string | { readonly [field: string]: Units };

/**
 * The object's data as CSV, one row per measurement, layer or observation
 * point. Values are the BRO codes and numbers as registered.
 */
export function broToCsv(data: CsvBROData): string {
  switch (data.broType) {
    case "CPT": {
      const units =
        CPT_UNITS.conePenetrometerSurvey.conePenetrationTest.cptResult;
      return csvFormat(
        getMeasurements(data).map((row) => flattenRow(row, units)),
      );
    }
    case "BHR-GT":
    case "BHR-G": {
      const units = (data.broType === "BHR-GT" ? BHRGT_UNITS : BHRG_UNITS)
        .boreholeSampleDescription.descriptiveBoreholeLog.layer;
      const logs = data.boreholeSampleDescription?.descriptiveBoreholeLog ?? [];
      // Most boreholes have one log; only number them when there are more.
      const multipleLogs = logs.length > 1;
      return csvFormat(
        logs.flatMap((log, index) =>
          log.layer.map((layer) =>
            flattenRow(layer, units, multipleLogs ? { log: index + 1 } : {}),
          ),
        ),
      );
    }
    case "GLD": {
      return csvFormat(
        data.observation.flatMap((observation, index) => {
          const type = getObservationType(observation);
          return observation.result.point.map((point) =>
            flattenRow(point, undefined, {
              observation: index + 1,
              ...(type ? { observationType: type.code } : {}),
            }),
          );
        }),
      );
    }
  }
}

/**
 * A dissipation test as CSV, one row per reading, from BRO XML or GEF alike
 */
export function dissipationTestToCsv(test: DissipationTest): string {
  const units = CPT_UNITS.conePenetrometerSurvey.dissipationTest.disResult;
  return csvFormat(test.disResult.map((row) => flattenRow(row, units)));
}

/**
 * Flatten a parsed record into one CSV row. Nested fields get dotted column
 * names, a number puts its unit in the column name (`upperBoundary (m)`): the
 * unit BRO fixes for it, from `units`, or a measure's own; a coded value keeps
 * only its code (the codeSpace is the same throughout), lists of codes are
 * joined, and lists of records are numbered (`thinStratum[1].…`). Absent values
 * are left out, so columns that are empty throughout don't appear at all.
 */
function flattenRow(
  record: object,
  units: Units | undefined,
  leading: Row = {},
): Row {
  const row: Row = { ...leading };
  flattenInto(record, "", units, row);
  return row;
}

function flattenInto(
  input: unknown,
  key: string,
  units: Units | undefined,
  row: Row,
): void {
  const value = unwrapCode(input);
  if (value === null || value === undefined) {
    return;
  }
  if (typeof value === "number" && typeof units === "string") {
    row[unitColumn(key, units)] = value;
    return;
  }
  if (isMeasure(value)) {
    row[unitColumn(key, value.uom)] = value.value;
    return;
  }
  if (Array.isArray(value)) {
    const items = value.map((item) => unwrapCode(item));
    if (items.every((item) => typeof item !== "object" || item === null)) {
      if (items.length > 0) {
        row[key] = items.join("; ");
      }
      return;
    }
    // An array's units are those of its items.
    for (const [index, item] of items.entries()) {
      flattenInto(item, `${key}[${index + 1}]`, units, row);
    }
    return;
  }
  if (typeof value === "object") {
    for (const [childKey, child] of Object.entries(value)) {
      flattenInto(
        child,
        key ? `${key}.${childKey}` : childKey,
        typeof units === "object" ? units[childKey] : undefined,
        row,
      );
    }
    return;
  }
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    row[key] = value;
  }
}

/** A column with its unit; a dimensionless number ("1") has none. */
function unitColumn(key: string, uom: string): string {
  return uom === "1" ? key : `${key} (${uom})`;
}

/** A `{ code, codeSpace }` reference code as its bare code */
function unwrapCode(value: unknown): unknown {
  return typeof value === "object" &&
    value !== null &&
    "code" in value &&
    "codeSpace" in value &&
    Object.keys(value).length === 2
    ? value.code
    : value;
}

function isMeasure(value: unknown): value is { value: number; uom: string } {
  return (
    typeof value === "object" &&
    value !== null &&
    Object.keys(value).length === 2 &&
    "value" in value &&
    "uom" in value &&
    typeof value.value === "number" &&
    typeof value.uom === "string"
  );
}

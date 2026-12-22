import type {
  Coded,
  Location,
  Measure,
} from "@bedrock-engineer/bro-xml-parser";
import type { TFunction } from "i18next";
import type { HeaderItem } from "~/types/header-types";
import {
  describe,
  prettifyBroCode,
} from "@bedrock-engineer/bro-xml-parser/reference-codes";

/**
 * Short readable label for a BRO coded value ("kleiigZand" → "Kleiig zand").
 * Codes with acronyms or numbers ("ISO22476D1", "RTKGPS5tot10cm") are
 * identifiers readers know verbatim, so those are kept as-is.
 */
export function formatCode(coded: Coded | null | undefined): string | null {
  if (!coded) {
    return null;
  }
  return /[A-Z]{2}|\d/.test(coded.code)
    ? coded.code
    : prettifyBroCode(coded.code);
}

/**
 * BRO XML unit codes (GML `uom` attributes, UCUM-style) whose display form
 * differs from the code itself.
 */
const UOM_DISPLAY: Record<string, string> = {
  deg: "°",
  Cel: "°C",
  degC: "°C",
  mm2: "mm²",
  m2: "m²",
  um: "µm",
  "g/cm3": "g/cm³",
};

/**
 * Display form of a BRO unit code ("mm2" → "mm²"); dimensionless ("1") → null.
 * For table column headers that state the unit once.
 */
export function formatUom(uom: string): string | null {
  const display = UOM_DISPLAY[uom] ?? uom;
  return display === "1" || display === "" ? null : display;
}

/**
 * A label with the display form of a BRO unit code in parentheses
 * ("Vertical stress σ′v (kPa)"); a dimensionless unit ("1") adds nothing.
 * For axis labels and column headers, whose unit comes from the parser's unit
 * trees so it cannot disagree with the data.
 */
export function withUnit(label: string, uom: string): string {
  const display = formatUom(uom);
  return display === null ? label : `${label} (${display})`;
}

/**
 * Format a measured value with the unit its XML declares ("25.50 m").
 * Dimensionless measures (uom "1") render as the bare number; "°" and "%"
 * attach without a space. Value digits are kept as-is unless `fractionDigits`
 * is given.
 */
export function formatMeasure(
  measure: Measure,
  fractionDigits?: number,
): string;
export function formatMeasure(
  measure: Measure | null | undefined,
  fractionDigits?: number,
): string | null;
export function formatMeasure(
  measure: Measure | null | undefined,
  fractionDigits?: number,
): string | null {
  if (!measure) {
    return null;
  }
  const value =
    fractionDigits === undefined
      ? String(measure.value)
      : measure.value.toFixed(fractionDigits);
  const uom = UOM_DISPLAY[measure.uom] ?? measure.uom;
  if (uom === "1" || uom === "") {
    return value;
  }
  return uom === "°" || uom === "%" ? `${value}${uom}` : `${value} ${uom}`;
}

/**
 * Format a number in the unit BRO fixes for its field ("25.50 m"), which the
 * parser gives as a plain number. The unit is named by the caller: it is in the
 * field's documentation, not in its value.
 */
export function formatQuantity(
  value: number | null | undefined,
  uom: string,
  fractionDigits?: number,
): string | null {
  return value === null || value === undefined
    ? null
    : formatMeasure({ value, uom }, fractionDigits);
}

/** Format a depth, height or length in metres ("7.44 m"). */
export function formatMetres(
  value: number | null | undefined,
  fractionDigits?: number,
): string | null {
  return formatQuantity(value, "m", fractionDigits);
}

/**
 * Readable labels for a list of coded values, comma separated
 */
export function formatCodes(
  codes: ReadonlyArray<Coded | null> | null | undefined,
): string | null {
  const labels = (codes ?? [])
    .map((coded) => formatCode(coded))
    .filter((l) => l !== null);
  return labels.length > 0 ? labels.join(", ") : null;
}

/**
 * Distinct coded values (by code), in first-seen order
 */
export function uniqueCodes(codes: ReadonlyArray<Coded | null>): Array<Coded> {
  const seen = new Map<string, Coded>();
  for (const coded of codes) {
    if (coded && !seen.has(coded.code)) {
      seen.set(coded.code, coded);
    }
  }
  return [...seen.values()];
}

/**
 * Official (Dutch) BRO description of a coded value
 */
export function describeCode(coded: Coded | null | undefined): string | null {
  return describe(coded);
}

/**
 * Header item for a coded value: readable label, official description on hover
 */
export function codeItem(label: string, coded: Coded): HeaderItem {
  return { label, value: formatCode(coded), description: describe(coded) };
}

/**
 * BRO quality class ("klasse2") → number, other codes ("nvt", "onbekend") → label
 */
export function formatQualityClass(
  coded: Coded | null | undefined,
): string | null {
  if (!coded) {
    return null;
  }
  const match = /^klasse(\d)$/.exec(coded.code);
  return match?.[1] ?? prettifyBroCode(coded.code);
}

/**
 * Format location for detailed header display (with EPSG prefix and axis labels)
 */
export function formatDeliveredLocation(location: Location): string {
  return `${location.epsg} - X: ${location.x.toFixed(2)}, Y: ${location.y.toFixed(2)}`;
}

/**
 * Format standardized location (higher precision, no axis labels)
 */
export function formatStandardizedLocation(location: Location): string {
  return `${location.epsg} - ${location.x.toFixed(6)}, ${location.y.toFixed(6)}`;
}

/**
 * BRO yes/no/unknown indicator ("ja" | "nee" | "onbekend"), or a plain boolean
 */
export function formatIndication(
  value: string | boolean | null | undefined,
  t: TFunction,
): string | null {
  switch (value) {
    case true:
    case "ja": {
      return t("yes");
    }
    case false:
    case "nee": {
      return t("no");
    }
    case "onbekend": {
      return t("unknown");
    }
    default: {
      return null;
    }
  }
}

import type { GefWarning } from "@bedrock-engineer/gef-parser";
import type { TFunction } from "i18next";
import { isGefFile, type LoadedData } from "~/types/bro-data";

/** The parser warnings of a loaded file, as readable text */
export function translateWarnings(
  file: LoadedData,
  t: TFunction,
): Array<string> {
  return isGefFile(file)
    ? file.gef.warnings.map((warning) => translateGefWarning(warning, t))
    : file.meta.warnings.map((warning) => translateBroWarning(warning, t));
}

/**
 * Readable text for a bro-xml-parser warning: a key, with any arguments
 * after colons ("schemaVersionMismatch:1.0:2.0"). Unknown keys pass through.
 */
function translateBroWarning(warning: string, t: TFunction): string {
  const parts = warning.split(":");
  const key = parts[0];

  switch (key) {
    case "schemaVersionMismatch": {
      return t("schemaVersionMismatch", {
        expected: parts[1] ?? "?",
        found: parts[2] ?? "?",
      });
    }
    case "unknownNamespace": {
      return t("unknownNamespace", { namespace: parts[1] ?? "?" });
    }
    default: {
      return warning;
    }
  }
}

/**
 * Readable text for a gef-parser warning. The header-level warnings are
 * translated; the per-record ones are technical and stay in English.
 */
function translateGefWarning(warning: GefWarning, t: TFunction): string {
  switch (warning.type) {
    case "missingHeader": {
      return warning.header === "ZID"
        ? t("missingZidHeader", { filename: warning.filename })
        : t("missingXyidHeader", { filename: warning.filename });
    }
    case "unknownHeightSystem": {
      return t("unknownHeightSystem", {
        filename: warning.filename,
        heightCode: warning.heightCode,
      });
    }
    case "unknownCoordinateSystem": {
      return t("unknownCoordinateSystemWarning", {
        filename: warning.filename,
        coordinateCode: warning.coordinateCode,
      });
    }
    case "zidWithoutHeight": {
      return t("zidWithoutHeight", { filename: warning.filename });
    }
    case "missingColumnInfoQuantity": {
      const entry = t(
        warning.count === 1
          ? "missingColumnInfoQuantity_entry"
          : "missingColumnInfoQuantity_entry_plural",
      );
      return t("missingColumnInfoQuantity", {
        filename: warning.filename,
        count: warning.count,
        entry,
      });
    }
    case "invalidNumber": {
      return `Invalid number for column "${warning.column}" (value "${warning.rawValue}") at record ${String(warning.record)}, line ${String(warning.line)}.`;
    }
    case "missingColumnTextHeader": {
      return `Missing column text header for value "${warning.textValue}" at record ${String(warning.record)}, line ${String(warning.line)}.`;
    }
    case "missingColumns": {
      return `Missing columns at record ${String(warning.record)}, line ${String(warning.line)}: found ${String(warning.found)}, expected ${String(warning.expected)}.`;
    }
    case "extraColumns": {
      return `Extra columns at record ${String(warning.record)}, line ${String(warning.line)}: found ${String(warning.found)}, expected ${String(warning.expected)}.`;
    }
    case "invalidDepth": {
      return `Invalid depth at record ${String(warning.record)}, line ${String(warning.line)}: top ${String(warning.depthTop)}, bottom ${String(warning.depthBottom)}.`;
    }
    case "invertedDepth": {
      return `Inverted depth at record ${String(warning.record)}, line ${String(warning.line)}: top ${String(warning.depthTop)}, bottom ${String(warning.depthBottom)}.`;
    }
    case "duplicateQuantity": {
      return `Duplicate quantity ${String(warning.quantityNumber)} ("${warning.quantityName}") in file '${warning.filename}'.`;
    }
    case "missingRequiredColumn": {
      return `Missing required column for quantity ${String(warning.quantityNumber)} ("${warning.quantityName}") in file '${warning.filename}'.`;
    }
    case "columnMinMaxExceeded": {
      return `Column "${warning.columnName}" in file '${warning.filename}' exceeds declared range [${String(warning.declaredMin)}, ${String(warning.declaredMax)}] with actual [${String(warning.actualMin)}, ${String(warning.actualMax)}].`;
    }
    default: {
      warning satisfies never;
      return "";
    }
  }
}

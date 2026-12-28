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
 * Readable text for a gef-parser warning. Those that change what the app
 * shows are translated; the others are technical and stay in the parser's
 * English.
 */
function translateGefWarning(warning: GefWarning, t: TFunction): string {
  switch (warning.type) {
    case "unknownHeightSystem": {
      return t("unknownHeightSystem", { code: warning.code });
    }
    case "unknownCoordinateSystem": {
      return t("unknownCoordinateSystemWarning", { code: warning.code });
    }
    case "missingEndOfHeader": {
      return t("missingEndOfHeader");
    }
    case "binaryDataNotSupported": {
      return t("binaryDataNotSupported");
    }
    default: {
      return warning.message;
    }
  }
}

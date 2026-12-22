import {
  BHRG_UNITS,
  BHRGT_UNITS,
  CPT_UNITS,
  GMW_UNITS,
} from "@bedrock-engineer/bro-xml-parser";
import type { TFunction } from "i18next";
import type { BHRGData, BHRGTData, CPTData, GMWData } from "~/types/bro-data";
import type { HeaderItem } from "~/types/header-types";
import { formatKvkParty } from "./bronhouders";
import {
  codeItem,
  formatDeliveredLocation,
  formatQuantity,
  formatStandardizedLocation,
} from "./format";
import { formatDate, knownDate } from "./format-date";

/** The BRO types with a location of their own; a GLD is located through its well. */
type LocatedData = CPTData | BHRGTData | BHRGData | GMWData;

/** The units of the delivered vertical position, per BRO type. */
const VERTICAL_UNITS = {
  CPT: CPT_UNITS.deliveredVerticalPosition,
  "BHR-GT": BHRGT_UNITS.deliveredVerticalPosition,
  "BHR-G": BHRG_UNITS.deliveredVerticalPosition,
  GMW: GMW_UNITS.deliveredVerticalPosition,
} as const;

/** A positioning operator: CPT gives the KvK number, the boreholes an organization. */
function kvkNumberOf(
  operator: string | { chamberOfCommerceNumber: string | null } | null,
): string | null {
  return typeof operator === "string"
    ? operator
    : (operator?.chamberOfCommerceNumber ?? null);
}

/**
 * Location-related header items of a BRO object: its delivered and standardized
 * location, and its delivered vertical position.
 */
export function getLocationItems(
  data: LocatedData,
  t: TFunction,
): Array<HeaderItem> {
  const delivered = data.deliveredLocation;
  const standardized = data.standardizedLocation;
  const vertical = data.deliveredVerticalPosition;
  const items: Array<HeaderItem> = [
    {
      label: t("deliveredLocation"),
      value: formatDeliveredLocation(delivered.location),
    },
  ];

  if ("horizontalPositioningDate" in delivered) {
    const date = knownDate(delivered.horizontalPositioningDate);
    if (date) {
      items.push({
        label: t("horizontalPositioningDate"),
        value: formatDate(date),
      });
    }
  }
  items.push(
    codeItem(
      t("horizontalPositioningMethod"),
      delivered.horizontalPositioningMethod,
    ),
  );
  if ("horizontalPositioningOperator" in delivered) {
    const operator = kvkNumberOf(delivered.horizontalPositioningOperator);
    if (operator) {
      items.push({
        label: t("horizontalPositioningOperator"),
        value: formatKvkParty(operator),
      });
    }
  }

  items.push(
    {
      label: t("standardizedLocation"),
      value: formatStandardizedLocation(standardized.location),
    },
    codeItem(
      t("coordinateTransformation"),
      standardized.coordinateTransformation,
    ),
  );

  if (vertical.offset !== null) {
    items.push({
      label: t("verticalOffset"),
      value: formatQuantity(
        vertical.offset,
        VERTICAL_UNITS[data.broType].offset,
        2,
      ),
    });
  }
  if (data.broType !== "GMW") {
    const survey = data.deliveredVerticalPosition;
    if (survey.waterDepth !== null) {
      items.push({
        label: t("waterDepth"),
        value: formatQuantity(
          survey.waterDepth,
          VERTICAL_UNITS[data.broType].waterDepth,
          2,
        ),
      });
    }
  }
  items.push(
    { label: t("verticalDatum"), value: vertical.verticalDatum.code },
    codeItem(t("referencePoint"), vertical.localVerticalReferencePoint),
  );
  if ("verticalPositioningDate" in vertical) {
    const date = knownDate(vertical.verticalPositioningDate);
    if (date) {
      items.push({
        label: t("verticalPositioningDate"),
        value: formatDate(date),
      });
    }
  }
  if ("verticalPositioningMethod" in vertical) {
    items.push(
      codeItem(
        t("verticalPositioningMethod"),
        vertical.verticalPositioningMethod,
      ),
    );
  }
  if ("verticalPositioningOperator" in vertical) {
    const operator = kvkNumberOf(vertical.verticalPositioningOperator);
    if (operator) {
      items.push({
        label: t("verticalPositioningOperator"),
        value: formatKvkParty(operator),
      });
    }
  }
  if ("groundLevelPositioningMethod" in vertical) {
    items.push(
      codeItem(
        t("groundLevelPositioningMethod"),
        vertical.groundLevelPositioningMethod,
      ),
    );
  }

  return items;
}

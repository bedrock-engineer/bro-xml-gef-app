// Kept apart from ./format, which pulls in the BRO reference-code tables:
// the file table and map need only this, and load before any detail view.

/**
 * Format a BRO date or dateTime to its calendar date (YYYY-MM-DD).
 * BRO dates are ISO strings that may be partial (YYYY-MM, YYYY); those are
 * returned as-is. The calendar date of a dateTime is its Dutch-local date,
 * so we cut the string rather than converting through Date (which would
 * shift late-evening times to the previous UTC day).
 */
export function formatDate(date: string): string {
  return date.split("T")[0] ?? date;
}

/**
 * A BRO date, or null where BRO gives the reason it is unknown instead
 * (`{ voidReason: "onbekend" }`).
 */
export function knownDate(
  date: string | { voidReason: string } | null | undefined,
): string | null {
  return typeof date === "string" ? date : null;
}

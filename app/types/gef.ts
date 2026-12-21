import type {
  Child,
  GefBoreData,
  GefCptData,
  GefData,
  GefDissData,
} from "@bedrock-engineer/gef-parser";
import type {
  CPTMeasurement,
  DissipationMeasurement,
  DissipationTest,
  Location,
  Measure,
} from "@bedrock-engineer/bro-xml-parser";
import type { LoadedData } from "./bro-data";

/**
 * A CPT loaded from a GEF file. The parsed GEF stays available as `gef` for
 * GEF-specific views (header details, comments, pre-excavation); the
 * measurements are converted to the BRO CPT row shape so the CPT charts work
 * the same for both formats.
 */
export interface GefCPTFile {
  dataType: "GEF-CPT";
  gef: GefCptData;
  measurements: Array<CPTMeasurement>;
}

/** A borehole log (boorstaat) loaded from a GEF-BORE file. */
interface GefBoreFile {
  dataType: "GEF-BORE";
  gef: GefBoreData;
}

/**
 * A dissipation test loaded from a GEF-DISS file. The data is converted to
 * the BRO dissipation test shape, so it shares the BRO CPT dissipation plot.
 */
interface GefDissFile {
  dataType: "GEF-DISS";
  gef: GefDissData;
  test: DissipationTest;
}

export type GefFile = GefCPTFile | GefBoreFile | GefDissFile;

/**
 * GEF CPT column quantity numbers (GEF-CPT-Report spec) and the BRO CPT
 * measurement field holding the same quantity. Quantities without a BRO
 * counterpart (derived values such as unit weight or vertical stress) are not
 * charted.
 */
const QUANTITY_TO_FIELD: Partial<Record<number, keyof CPTMeasurement>> = {
  1: "penetrationLength",
  2: "coneResistance",
  3: "localFriction",
  4: "frictionRatio",
  5: "porePressureU1",
  6: "porePressureU2",
  7: "porePressureU3",
  8: "inclinationResultant",
  9: "inclinationNS",
  10: "inclinationEW",
  11: "depth",
  12: "elapsedTime",
  13: "correctedConeResistance",
  14: "netConeResistance",
  15: "poreRatio",
  21: "inclinationX",
  22: "inclinationY",
  23: "electricalConductivity",
  31: "magneticFieldStrengthX",
  32: "magneticFieldStrengthY",
  33: "magneticFieldStrengthZ",
  34: "magneticFieldStrengthTotal",
  35: "magneticInclination",
  36: "magneticDeclination",
  // Temperature: 39 in the GEF-CPT-Report spec, 129 in the BRO GEF extension
  39: "temperature",
  129: "temperature",
};

function numeric(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/**
 * Convert GEF CPT rows (keyed by column name) to BRO CPT measurement rows
 * (keyed by quantity). Rows without a penetration length are dropped: every
 * CPT chart plots against depth.
 */
function toCptMeasurements(gef: GefCptData): Array<CPTMeasurement> {
  const fields: Array<[columnName: string, field: keyof CPTMeasurement]> = [];
  const taken = new Set<keyof CPTMeasurement>();
  for (const column of gef.columnInfo) {
    const field = QUANTITY_TO_FIELD[column.quantityNumber];
    // A field is filled from its first column only (e.g. both 39 and 129)
    if (field !== undefined && !taken.has(field)) {
      fields.push([column.name, field]);
      taken.add(field);
    }
  }

  const lengthColumn = fields.find(
    ([, field]) => field === "penetrationLength",
  )?.[0];
  if (lengthColumn === undefined) {
    return [];
  }

  const measurements: Array<CPTMeasurement> = [];
  for (const row of gef.data) {
    const penetrationLength = numeric(row[lengthColumn]);
    if (penetrationLength === null) {
      continue;
    }
    const measurement: CPTMeasurement = {
      penetrationLength,
      coneResistance: null,
    };
    for (const [columnName, field] of fields) {
      if (field !== "penetrationLength") {
        (measurement as unknown as Record<string, number | null>)[field] =
          numeric(row[columnName]);
      }
    }
    measurements.push(measurement);
  }
  return measurements;
}

/** GEF-DISS column quantity numbers (GEF-CPT-Report spec) */
const DISS_QUANTITY_TO_FIELD: Partial<
  Record<number, keyof DissipationMeasurement>
> = {
  2: "coneResistance",
  5: "porePressureU1",
  6: "porePressureU2",
  7: "porePressureU3",
  12: "elapsedTime",
};

/**
 * Convert a GEF dissipation test to the BRO shape. Rows without an elapsed
 * time are dropped. The test depth is the parent CPT reference's depth.
 */
function toDissipationTest(gef: GefDissData): DissipationTest {
  const fields: Array<
    [columnName: string, field: keyof DissipationMeasurement]
  > = [];
  const taken = new Set<keyof DissipationMeasurement>();
  for (const column of gef.columnInfo) {
    const field = DISS_QUANTITY_TO_FIELD[column.quantityNumber];
    if (field !== undefined && !taken.has(field)) {
      fields.push([column.name, field]);
      taken.add(field);
    }
  }

  const measurements: Array<DissipationMeasurement> = [];
  for (const row of gef.data) {
    const measurement: DissipationMeasurement = {
      elapsedTime: Number.NaN,
      coneResistance: null,
      porePressureU1: null,
      porePressureU2: null,
      porePressureU3: null,
    };
    for (const [columnName, field] of fields) {
      const value = numeric(row[columnName]);
      if (field === "elapsedTime") {
        measurement.elapsedTime = value ?? Number.NaN;
      } else {
        measurement[field] = value;
      }
    }
    if (Number.isFinite(measurement.elapsedTime)) {
      measurements.push(measurement);
    }
  }

  return {
    penetrationLength: getGefDissDepth(gef),
    phenomenonTime: gef.processed.startDate ?? null,
    measurements,
  };
}

/**
 * Depth of a dissipation test, from its parent CPT reference. Files spell the
 * unit out in various ways ("m", "m (meter)"); only the symbol is kept.
 */
function getGefDissDepth(gef: GefDissData): Measure | null {
  const { parent } = gef.processed;
  if (parent?.value === undefined) {
    return null;
  }
  return { value: parent.value, uom: parent.unit?.split(" ")[0] ?? "m" };
}

/** Parse a GEF file (CPT, borehole or dissipation test). */
export async function parseGEF(
  text: string,
  filename: string,
): Promise<GefFile> {
  // Zod must be configured before gef-parser builds its schemas (see
  // zod-config.ts), and both are split out of the initial bundle.
  await import("~/util/zod-config");
  const { parseGefFile } = await import("@bedrock-engineer/gef-parser");
  let gef: GefData;
  try {
    gef = await parseGefFile(text, filename);
  } catch (error) {
    throw isWasmUnsupportedError(error)
      ? new Error("wasmUnsupported", { cause: error })
      : error;
  }
  switch (gef.fileType) {
    case "CPT": {
      return { dataType: "GEF-CPT", gef, measurements: toCptMeasurements(gef) };
    }
    case "BORE": {
      return { dataType: "GEF-BORE", gef };
    }
    case "DISS": {
      return { dataType: "GEF-DISS", gef, test: toDissipationTest(gef) };
    }
  }
}

/**
 * The gef-parser runs on WebAssembly. Engines that don't honour the CSP
 * 'wasm-unsafe-eval' token (Safari < 16.4, iOS ≤ 15, older in-app WebViews)
 * block its compilation, so every GEF parse fails. Detected here so the user
 * sees "update your browser" instead of a compiler message.
 */
function isWasmUnsupportedError(reason: unknown): boolean {
  if (typeof WebAssembly === "undefined") {
    return true;
  }
  const message =
    reason instanceof Error
      ? `${reason.name}: ${reason.message}`
      : String(reason);
  const haystack = message.toLowerCase();
  return [
    "webassembly",
    "wasm",
    "unsafe-eval",
    "code generation", // Chrome: "Wasm code generation disallowed by embedder"
    "content security policy",
    "compileerror",
  ].some((needle) => haystack.includes(needle));
}

/** True for a GEF file name, which is how uploads are routed to a parser. */
export function isGefFilename(filename: string): boolean {
  return /\.gef$/i.test(filename);
}

/** The file's location in its own coordinate system, when it has one. */
export function getGefLocation(data: GefFile): Location | null {
  const location = data.gef.processed.location;
  const epsg = location?.coordinateSystem?.epsg;
  if (
    location?.originalX === undefined ||
    location.originalY === undefined ||
    !epsg
  ) {
    return null;
  }
  return { x: location.originalX, y: location.originalY, epsg };
}

/** Surface elevation and its height system abbreviation (e.g. NAP). */
export function getGefSurfaceLevel(
  data: GefFile,
): { value: number; datum: string | null } | null {
  const elevation = data.gef.processed.elevation;
  if (elevation?.surfaceElevation === undefined) {
    return null;
  }
  return {
    value: elevation.surfaceElevation,
    datum: elevation.heightSystem?.abbreviation ?? null,
  };
}

/**
 * Final depth in metres: the end depth the file reports, else the deepest
 * row or layer in its data. Dissipation tests have none.
 */
export function getGefFinalDepth(data: GefFile): number | null {
  switch (data.dataType) {
    case "GEF-CPT": {
      return (
        data.gef.processed.measurements.endDepthOfPenetrationTest?.value ??
        deepest(data.measurements.map((row) => row.penetrationLength))
      );
    }
    case "GEF-BORE": {
      return (
        data.gef.processed.measurements.einddiepte?.value ??
        deepest(data.gef.layers.map((layer) => layer.depthBottom))
      );
    }
    case "GEF-DISS": {
      return null;
    }
  }
}

function deepest(depths: Array<number>): number | null {
  let result: number | null = null;
  for (const depth of depths) {
    if (result === null || depth > result) {
      result = depth;
    }
  }
  return result;
}

/** A file name or test ID reduced to what references to it have in common */
function referenceKey(name: string): string {
  const basename = name.split(/[\\/]/).pop() ?? name;
  return basename
    .replace(/\.gef$/i, "")
    .trim()
    .toLowerCase();
}

function fileKeys(file: GefFile, filename: string): Set<string> {
  const keys = new Set([referenceKey(filename)]);
  if (file.gef.processed.testId) {
    keys.add(referenceKey(file.gef.processed.testId));
  }
  return keys;
}

export interface LinkedDissipationTests {
  /** Loaded dissipation tests of this CPT, shallowest first */
  loaded: Array<DissipationTest>;
  /** The CPT's CHILD references that match no loaded file */
  missing: Array<Child>;
}

/**
 * The dissipation tests of a GEF CPT among the loaded files. A GEF CPT and its
 * dissipation tests are separate files that reference each other: the CPT
 * lists its tests as #CHILD, each test names the CPT as #PARENT. References
 * are file names or test IDs, so a match on either side is enough.
 */
export function findLinkedDissipationTests(
  cpt: GefCPTFile,
  cptFilename: string,
  files: Record<string, LoadedData>,
): LinkedDissipationTests {
  const cptKeys = fileKeys(cpt, cptFilename);
  const children = cpt.gef.processed.children;
  const matchedChildren = new Set<Child>();
  const loaded: Array<DissipationTest> = [];

  for (const [filename, file] of Object.entries(files)) {
    if (!isGefDissFile(file)) {
      continue;
    }
    const dissKeys = fileKeys(file, filename);
    const child = children.find((candidate) =>
      dissKeys.has(referenceKey(candidate.reference)),
    );
    const parent = file.gef.processed.parent?.reference;
    if (child !== undefined) {
      matchedChildren.add(child);
    }
    if (
      child !== undefined ||
      (parent !== undefined && cptKeys.has(referenceKey(parent)))
    ) {
      loaded.push(file.test);
    }
  }

  loaded.sort(
    (a, b) =>
      (a.penetrationLength?.value ?? Infinity) -
      (b.penetrationLength?.value ?? Infinity),
  );
  return {
    loaded,
    missing: children.filter((child) => !matchedChildren.has(child)),
  };
}

function isGefDissFile(file: LoadedData): file is GefDissFile {
  return "dataType" in file && file.dataType === "GEF-DISS";
}

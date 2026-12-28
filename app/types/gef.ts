import type {
  FileReference,
  GefBore,
  GefCpt,
  GefDiss,
} from "@bedrock-engineer/gef-parser";
import type { Location } from "@bedrock-engineer/bro-xml-parser";
import type {
  CPTMeasurement,
  DissipationRow,
  DissipationTest,
  LoadedData,
} from "./bro-data";

/**
 * A CPT loaded from a GEF file. The parsed GEF stays available as `gef` for
 * GEF-specific views (header details, comments, pre-excavation); the
 * measurements are converted to the BRO CPT row shape so the CPT charts work
 * the same for both formats.
 */
export interface GefCPTFile {
  dataType: "GEF-CPT";
  gef: GefCpt;
  measurements: Array<CPTMeasurement>;
}

/** A borehole log (boorstaat) loaded from a GEF-BORE file. */
interface GefBoreFile {
  dataType: "GEF-BORE";
  gef: GefBore;
}

/**
 * A dissipation test loaded from a GEF-DISS file. The data is converted to
 * the BRO dissipation test shape, so it shares the BRO CPT dissipation plot.
 */
interface GefDissFile {
  dataType: "GEF-DISS";
  gef: GefDiss;
  test: DissipationTest;
}

export type GefFile = GefCPTFile | GefBoreFile | GefDissFile;

/** The translation keys of the names of the GEF file types */
export const GEF_TYPE_LABELS = {
  "GEF-CPT": "gefConePenetrationTest",
  "GEF-BORE": "gefBorehole",
  "GEF-DISS": "gefDissipationTest",
} as const satisfies Record<GefFile["dataType"], string>;

/**
 * The gef-parser row keys that are also BRO CPT measurement fields. Quantities
 * without a BRO counterpart (derived values such as unit weight or vertical
 * stress) are not charted.
 */
const CPT_FIELDS = [
  "coneResistance",
  "localFriction",
  "frictionRatio",
  "porePressureU1",
  "porePressureU2",
  "porePressureU3",
  "inclinationResultant",
  "inclinationNS",
  "inclinationEW",
  "elapsedTime",
  "correctedConeResistance",
  "netConeResistance",
  "poreRatio",
  "inclinationX",
  "inclinationY",
  "electricalConductivity",
  "magneticFieldStrengthX",
  "magneticFieldStrengthY",
  "magneticFieldStrengthZ",
  "magneticFieldStrengthTotal",
  "magneticInclination",
  "magneticDeclination",
  "temperature",
] as const satisfies ReadonlyArray<keyof CPTMeasurement & keyof CptRow>;

type CptRow = GefCpt["rows"][number];

/**
 * Convert GEF CPT rows to BRO CPT measurement rows. Rows without a
 * penetration length are dropped: every CPT chart plots against depth. The
 * depth is the parser's, corrected for inclination.
 */
function toCptMeasurements(gef: GefCpt): Array<CPTMeasurement> {
  const fields = CPT_FIELDS.filter((field) =>
    gef.columns.some((column) => column.key === field),
  );
  const measurements: Array<CPTMeasurement> = [];
  for (const row of gef.rows) {
    const { penetrationLength, depth } = row;
    if (penetrationLength == null) {
      continue;
    }
    const measurement: CPTMeasurement = {
      penetrationLength,
      depth,
      coneResistance: null,
    };
    for (const field of fields) {
      measurement[field] = row[field] ?? null;
    }
    measurements.push(measurement);
  }
  return measurements;
}

const DISS_FIELDS = [
  "coneResistance",
  "porePressureU1",
  "porePressureU2",
  "porePressureU3",
] as const satisfies ReadonlyArray<keyof DissipationRow>;

/**
 * Convert a GEF dissipation test to the BRO shape. Rows without an elapsed
 * time are dropped. The test depth is the parent CPT reference's depth.
 */
function toDissipationTest(gef: GefDiss): DissipationTest {
  const disResult: Array<DissipationRow> = [];
  for (const row of gef.rows) {
    const elapsedTime = row.elapsedTime ?? null;
    if (elapsedTime === null) {
      continue;
    }
    const record: DissipationRow = {
      elapsedTime,
      coneResistance: null,
      porePressureU1: null,
      porePressureU2: null,
      porePressureU3: null,
    };
    for (const field of DISS_FIELDS) {
      record[field] = row[field] ?? null;
    }
    disResult.push(record);
  }

  return {
    penetrationLength: getGefDissDepth(gef),
    phenomenonTime: gef.startDate ? { timePosition: gef.startDate } : null,
    disResult,
  };
}

/**
 * Depth of a dissipation test in metres, from its parent CPT reference. Files
 * spell the unit out in various ways ("m", "m (meter)"); a depth in another unit
 * is left out.
 */
function getGefDissDepth(gef: GefDiss): number | null {
  const { parent } = gef;
  if (parent?.value === undefined) {
    return null;
  }
  const unit = parent.unit?.split(" ")[0] ?? "m";
  return unit === "m" ? parent.value : null;
}

/**
 * Parse a GEF file (CPT, borehole or dissipation test). Given as bytes, so
 * the parser can tell UTF-8 from Windows-1252.
 */
export async function parseGEF(bytes: ArrayBuffer): Promise<GefFile> {
  // Split out of the initial bundle
  const { parseGefFile } = await import("@bedrock-engineer/gef-parser");
  const gef = parseGefFile(bytes);
  switch (gef.type) {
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

/** True for a GEF file name, which is how uploads are routed to a parser. */
export function isGefFilename(filename: string): boolean {
  return /\.gef$/i.test(filename);
}

/** The file's location in its own coordinate system, when it has one. */
export function getGefLocation(data: GefFile): Location | null {
  const { location } = data.gef;
  const epsg = location?.system?.epsg;
  if (location === undefined || !epsg) {
    return null;
  }
  return { x: location.x, y: location.y, epsg };
}

/** Surface elevation and its height system abbreviation (e.g. NAP). */
export function getGefSurfaceLevel(
  data: GefFile,
): { value: number; datum: string | null } | null {
  const { elevation } = data.gef;
  if (elevation === undefined) {
    return null;
  }
  return {
    value: elevation.height,
    datum: elevation.system?.abbreviation ?? null,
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
        data.gef.measurements.finalDepth?.value ??
        deepest(data.measurements.map((row) => row.penetrationLength))
      );
    }
    case "GEF-BORE": {
      return (
        data.gef.measurements.finalDepth?.value ??
        deepest(data.gef.layers.map((layer) => layer.depthBottom))
      );
    }
    case "GEF-DISS": {
      return null;
    }
  }
}

function deepest(depths: Array<number | null | undefined>): number | null {
  let result: number | null = null;
  for (const depth of depths) {
    if (depth != null && (result === null || depth > result)) {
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
  if (file.gef.testId) {
    keys.add(referenceKey(file.gef.testId));
  }
  return keys;
}

export interface LinkedDissipationTests {
  /** Loaded dissipation tests of this CPT, shallowest first */
  loaded: Array<DissipationTest>;
  /** The CPT's CHILD references that match no loaded file */
  missing: Array<FileReference>;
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
  const { children } = cpt.gef;
  const matchedChildren = new Set<FileReference>();
  const loaded: Array<DissipationTest> = [];

  for (const [filename, file] of Object.entries(files)) {
    if (!isGefDissFile(file)) {
      continue;
    }
    const dissKeys = fileKeys(file, filename);
    const child = children.find((candidate) =>
      dissKeys.has(referenceKey(candidate.reference)),
    );
    const parent = file.gef.parent?.reference;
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
      (a.penetrationLength ?? Infinity) - (b.penetrationLength ?? Infinity),
  );
  return {
    loaded,
    missing: children.filter((child) => !matchedChildren.has(child)),
  };
}

export interface ReferencedFile {
  filename: string;
  file: GefFile;
  /** Found by its test ID, so the reference is not its file name */
  byTestId: boolean;
}

/**
 * The loaded GEF file that a #CHILD or #PARENT reference names, by its file
 * name or else its test ID
 */
export function findReferencedFile(
  reference: string,
  files: Record<string, LoadedData>,
): ReferencedFile | undefined {
  const key = referenceKey(reference);
  const gefFiles = Object.entries(files).flatMap(([filename, file]) =>
    isGefData(file) ? [{ filename, file }] : [],
  );
  const byName = gefFiles.find(
    ({ filename }) => referenceKey(filename) === key,
  );
  if (byName) {
    return { ...byName, byTestId: false };
  }
  const byTestId = gefFiles.find(
    ({ file }) => file.gef.testId && referenceKey(file.gef.testId) === key,
  );
  return byTestId && { ...byTestId, byTestId: true };
}

function isGefData(file: LoadedData): file is GefFile {
  return "dataType" in file && Object.hasOwn(GEF_TYPE_LABELS, file.dataType);
}

function isGefDissFile(file: LoadedData): file is GefDissFile {
  return "dataType" in file && file.dataType === "GEF-DISS";
}

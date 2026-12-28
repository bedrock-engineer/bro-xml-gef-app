import type {
  BHRGData,
  BHRGTData,
  CPT,
  CPTData,
  GLDData,
  GMWData,
  Location,
} from "@bedrock-engineer/bro-xml-parser";
import {
  type GefCPTFile,
  type GefFile,
  getGefFinalDepth,
  getGefLocation,
  getGefSurfaceLevel,
} from "./gef";

export type {
  BHRGData,
  BHRGTData,
  CPTData,
  GLDData,
  GMWData,
} from "@bedrock-engineer/bro-xml-parser";

/**
 * One row of CPT measurements, from BRO XML or a GEF file. The columns are BRO's
 * (`ConePenetrationTestResultRecord`); a GEF file fills the ones it has.
 */
export type CPTMeasurement = Partial<CPT.ConePenetrationTestResultRecord>;

/** One monitoring tube of a groundwater monitoring well (GMW). */
export type GMWMonitoringTube = GMWData["monitoringTube"][number];
/** One groundwater level observation series of a GLD registration. */
export type GLDObservation = GLDData["observation"][number];

/**
 * BRO data types this app can display.
 */
export type BROData = CPTData | BHRGTData | BHRGData | GMWData | GLDData;
export type BROFileType = "CPT" | "BHR-GT" | "BHR-G" | "GMW" | "GLD";
/** Every object type the app shows: the BRO types plus GEF boreholes and
 *  dissipation tests (GEF CPTs are "CPT") */
export type FileType = BROFileType | "BORE" | "DISS";

/**
 * Everything the app can load: BRO objects (XML upload or registry) and GEF
 * files. GEF CPTs share the CPT views; helpers below dispatch on the format so
 * callers rarely need to.
 */
export type LoadedData = BROData | GefFile;
export type DataFormat = "BRO" | "GEF";

const GEF_DATA_TYPES = new Set(["GEF-CPT", "GEF-BORE", "GEF-DISS"]);

/** Narrow to any GEF file */
export function isGefFile(data: LoadedData): data is GefFile {
  return "dataType" in data && GEF_DATA_TYPES.has(data.dataType);
}

/** Narrow to a GEF-file CPT */
function isGefCPTData(data: LoadedData): data is GefCPTFile {
  return "dataType" in data && data.dataType === "GEF-CPT";
}

export function getFormat(data: LoadedData): DataFormat {
  return isGefFile(data) ? "GEF" : "BRO";
}

/** BRO ID of a registry object; null for GEF files and unregistered XML */
export function getBroId(data: LoadedData): string | null {
  return isGefFile(data) ? null : data.broId;
}

/** BRO quality regime; GEF files have none */
export function getQualityRegime(data: LoadedData): string | null {
  return isGefFile(data) ? null : data.qualityRegime;
}

/**
 * Report date (BRO research report date, GEF start date), as an ISO date or
 * datetime string.
 */
export function getReportDate(data: LoadedData): string | null {
  if (isGefFile(data)) {
    return data.gef.startDate ?? null;
  }
  // BRO gives `{ voidReason }` instead of a date it does not know.
  return "researchReportDate" in data &&
    typeof data.researchReportDate === "string"
    ? data.researchReportDate
    : null;
}

/**
 * Parse BRO XML into one of the data types the app can display.
 * Throws "unknownBROFileType" for other (valid) BRO types.
 */
export async function parseBRO(xml: string): Promise<BROData> {
  // Dynamically imported so the parser (and its object schemas) is split out of
  // the initial bundle and only fetched when a file is actually parsed. It reads
  // every BRO type the app displays, and throws a `BROParseError` with code
  // `UNKNOWN_BRO_TYPE` for any other.
  const { parse } = await import("@bedrock-engineer/bro-xml-parser");
  return parse(xml);
}

/**
 * Type guard for CPT data
 */
export function isCPTData(data: LoadedData): data is CPTData {
  return "broType" in data && data.broType === "CPT";
}

/**
 * Type guard for BHR-GT (geotechnical borehole) data
 */
export function isBHRGTData(data: LoadedData): data is BHRGTData {
  return "broType" in data && data.broType === "BHR-GT";
}

/**
 * Type guard for BHR-G (geological borehole) data
 */
export function isBHRGData(data: LoadedData): data is BHRGData {
  return "broType" in data && data.broType === "BHR-G";
}

/**
 * Type guard for GMW (groundwater monitoring well) data
 */
export function isGMWData(data: LoadedData): data is GMWData {
  return "broType" in data && data.broType === "GMW";
}

/**
 * Type guard for GLD (groundwater level research) data
 */
export function isGLDData(data: LoadedData): data is GLDData {
  return "broType" in data && data.broType === "GLD";
}

/**
 * The data type, narrowed to the types the app displays
 */
export function getFileType(data: LoadedData): FileType {
  if (!isGefFile(data)) {
    return data.broType;
  }
  switch (data.dataType) {
    case "GEF-CPT": {
      return "CPT";
    }
    case "GEF-BORE": {
      return "BORE";
    }
    case "GEF-DISS": {
      return "DISS";
    }
  }
}

/**
 * The final depth from any BRO data type, in metres (the unit BRO fixes). GMW and
 * GLD have no single survey depth, so they return null.
 */
export function getFinalDepth(data: LoadedData): number | null {
  if (isGefFile(data)) {
    return getGefFinalDepth(data);
  }
  if (isCPTData(data)) {
    return data.conePenetrometerSurvey.trajectory.finalDepth;
  }
  if ("boring" in data) {
    return data.boring.finalDepthBoring;
  }
  return null;
}

/**
 * Delivered location.
 * GLD has no location of its own (it references a GMW well), so returns null.
 */
export function getLocation(data: LoadedData): Location | null {
  if (isGefFile(data)) {
    return getGefLocation(data);
  }
  if ("deliveredLocation" in data) {
    return data.deliveredLocation.location;
  }
  return null;
}

/**
 * Surface (ground) level relative to the vertical datum (usually NAP), in
 * metres.
 *
 * For a GMW the maaiveld is its own `groundLevelPosition`; `offset` there is the
 * local reference point's offset (often 0, coinciding with NAP), not the ground
 * level. For CPT/BHR the delivered vertical `offset` is the surface level.
 */
export function getSurfaceLevel(data: LoadedData): number | null {
  if (isGefFile(data)) {
    return getGefSurfaceLevel(data)?.value ?? null;
  }
  if (isGMWData(data)) {
    return (
      data.deliveredVerticalPosition.groundLevelPosition ??
      data.deliveredVerticalPosition.offset
    );
  }
  if ("deliveredVerticalPosition" in data) {
    return data.deliveredVerticalPosition.offset;
  }
  return null;
}

/**
 * Vertical datum code (e.g. "NAP")
 */
export function getVerticalDatum(data: LoadedData): string | null {
  if (isGefFile(data)) {
    return getGefSurfaceLevel(data)?.datum ?? null;
  }
  if ("deliveredVerticalPosition" in data) {
    return data.deliveredVerticalPosition.verticalDatum.code;
  }
  return null;
}

/**
 * Groundwater level of a CPT or dissipation test, as a depth below the surface
 * in metres (negative above it). BRO gives it as a depth, the way the BHR-GT
 * views read it; a GEF file gives it against the height datum (#MEASUREMENTVAR
 * 14), so it needs the surface level to become a depth.
 */
export function getGroundwaterDepth(data: LoadedData): number | null {
  if (isCPTData(data)) {
    return data.additionalInvestigation?.groundwaterLevel ?? null;
  }
  if (!isGefFile(data) || data.dataType === "GEF-BORE") {
    return null;
  }
  const level = data.gef.measurements.groundwaterLevel;
  const surface = getSurfaceLevel(data);
  return level?.unit.split(" ")[0] === "m" && surface !== null
    ? surface - level.value
    : null;
}

/** A CPT from either source: BRO XML or a GEF file */
export type AnyCPTData = CPTData | GefCPTFile;

/** True for a CPT from either source */
export function isAnyCPTData(data: LoadedData): data is AnyCPTData {
  return isCPTData(data) || isGefCPTData(data);
}

/**
 * CPT measurement rows
 */
export function getMeasurements(data: AnyCPTData): Array<CPTMeasurement> {
  if (isGefCPTData(data)) {
    return data.measurements;
  }
  return data.conePenetrometerSurvey.conePenetrationTest.cptResult;
}

/**
 * A dissipation test from BRO XML or a GEF-DISS file. A BRO test is one as the
 * parser gives it; a GEF file can lack the depth (in metres) and the time.
 */
export interface DissipationTest {
  penetrationLength: number | null;
  phenomenonTime: CPT.TimeInstant | null;
  disResult: Array<DissipationRow>;
}

/** One row of a dissipation test: BRO's `DissipationTestResultRecord`. */
export type DissipationRow = CPT.DissipationTestResultRecord;

/**
 * CPT dissipation tests
 */
export function getDissipationTests(data: CPTData): Array<DissipationTest> {
  return data.conePenetrometerSurvey.dissipationTest;
}

/** A layer removed before the CPT (voorontgraving), from BRO XML or GEF */
export interface RemovedLayer {
  sequenceNumber: number | null;
  upperBoundary: number;
  lowerBoundary: number;
  description: string | null;
}

/**
 * Layers removed before the CPT was performed (voorontgraving): the BRO
 * removed layers, or a GEF file's pre-excavation layers
 */
export function getRemovedLayers(data: AnyCPTData): Array<RemovedLayer> {
  return memoize(removedLayerCache, data, () =>
    isGefCPTData(data)
      ? data.gef.preExcavationLayers.map((layer, index) => ({
          sequenceNumber: index + 1,
          upperBoundary: layer.depthTop,
          lowerBoundary: layer.depthBottom,
          description: layer.description,
        }))
      : (data.additionalInvestigation?.removedLayer ?? []),
  );
}

const removedLayerCache = new WeakMap<AnyCPTData, Array<RemovedLayer>>();

/**
 * One descriptive log (the first by default). A borehole can carry several
 * (e.g. field and lab descriptions of the same interval); pass `logIndex` to
 * pick another.
 */
export function getDescriptiveLog(
  data: BHRGTData,
  logIndex?: number,
): BHRGTLog | null;
export function getDescriptiveLog(
  data: BHRGData,
  logIndex?: number,
): BHRGLog | null;
export function getDescriptiveLog(
  data: BHRGTData | BHRGData,
  logIndex = 0,
): BHRGTLog | BHRGLog | null {
  return (
    data.boreholeSampleDescription?.descriptiveBoreholeLog[logIndex] ?? null
  );
}

/**
 * Described layers of a descriptive log (the first by default), with their
 * boundaries in metres.
 */
export function getLayers(data: BHRGTData, logIndex?: number): Array<BoreLayer>;
export function getLayers(
  data: BHRGData,
  logIndex?: number,
): Array<BHRGBoreLayer>;
export function getLayers(
  data: BHRGTData | BHRGData,
  logIndex = 0,
): Array<BoreLayer> | Array<BHRGBoreLayer> {
  return (
    data.boreholeSampleDescription?.descriptiveBoreholeLog[logIndex]?.layer ??
    NO_LAYERS
  );
}

const NO_LAYERS: Array<BoreLayer> = [];

/**
 * Depth extent `[min, max]` across *every* descriptive log, so switching logs
 * keeps the depth axis fixed (both logs plot on the same scale). `[0, 0]` when
 * no log has layers.
 */
export function getDepthRange(data: BHRGTData | BHRGData): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (const log of data.boreholeSampleDescription?.descriptiveBoreholeLog ??
    []) {
    for (const layer of log.layer) {
      lo = Math.min(lo, layer.upperBoundary);
      hi = Math.max(hi, layer.lowerBoundary);
    }
  }
  return lo <= hi ? [lo, hi] : [0, 0];
}

/**
 * Derived arrays are cached per parsed object so their identity is stable
 * across renders (they feed effect and memo dependencies).
 */
function memoize<K extends object, V>(
  cache: WeakMap<K, V>,
  key: K,
  compute: () => V,
): V {
  let value = cache.get(key);
  if (value === undefined) {
    value = compute();
    cache.set(key, value);
  }
  return value;
}

/** A BHR-GT layer */
export type BoreLayer = BHRGTLog["layer"][number];
/** A BHR-G layer */
export type BHRGBoreLayer = BHRGLog["layer"][number];

type BHRGTLog = NonNullable<
  BHRGTData["boreholeSampleDescription"]
>["descriptiveBoreholeLog"][number];

type BHRGLog = NonNullable<
  BHRGData["boreholeSampleDescription"]
>["descriptiveBoreholeLog"][number];

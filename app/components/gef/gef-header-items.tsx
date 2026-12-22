import type {
  ColumnInfo,
  GefCptHeaders,
  ProcessedMetadata,
} from "@bedrock-engineer/gef-parser";
import {
  belgianMeasurementTextVariables,
  belgianMeasurementVariables,
  broMeasurementTextVariables,
  broMeasurementVariables,
  findCptMeasurementVariable,
  type GefExtension,
  klasse1MeasurementTextVariables,
  klasse1MeasurementVariables,
  votbMeasurementTextVariables,
  votbMeasurementVariables,
} from "@bedrock-engineer/gef-parser/cpt";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { CardTitle } from "~/components/card";
import { HeaderSections } from "~/components/header-section";
import type { Locale } from "~/site/site-config";
import { useLocale } from "~/site/use-site";
import type { GefFile } from "~/types/gef";
import type { HeaderItem, HeaderSection } from "~/types/header-types";
import { formatMetres } from "~/util/format";

/** Up to three decimals, trailing zeros dropped */
function formatNumber(value: number): string {
  return String(Number(value.toFixed(3)));
}

function withUnit(value: string, unit: string | undefined): string {
  return unit && unit !== "-" ? `${value} ${unit}` : value;
}

interface Described {
  description?: string;
  descriptionNl?: string;
  descriptionEn?: string;
}

/** The spec tables name their description fields inconsistently */
function describe(info: Described, locale: Locale): string {
  return locale === "nl"
    ? (info.descriptionNl ?? info.description ?? info.descriptionEn ?? "")
    : (info.description ?? info.descriptionEn ?? info.descriptionNl ?? "");
}

/** Header texts (MEASUREMENTTEXT) in the given spec categories */
function textItems(
  processed: ProcessedMetadata,
  categories: ReadonlyArray<string>,
  locale: Locale,
): Array<HeaderItem> {
  const items: Array<HeaderItem> = [];
  for (const text of Object.values(processed.texts)) {
    const { category } = text.metadata;
    if (
      !categories.includes(category) ||
      !text.value ||
      text.value === "-" ||
      text.value === "0"
    ) {
      continue;
    }
    items.push({
      label: describe(text.metadata, locale),
      value: text.decoded ?? text.value,
    });
  }
  return items;
}

/** Meaning of a coded header value, e.g. a CPT's test type */
type DecodeOption = (id: number, value: number) => string | undefined;

/** Header values (MEASUREMENTVAR) in the given spec categories */
function measurementItems(
  processed: ProcessedMetadata,
  categories: ReadonlyArray<string>,
  locale: Locale,
  decodeOption?: DecodeOption,
): Array<HeaderItem> {
  const items: Array<HeaderItem> = [];
  for (const { metadata, value, unit } of Object.values(
    processed.measurements,
  )) {
    if (categories.includes(metadata.category)) {
      const meaning = decodeOption?.(metadata.id, value);
      items.push({
        label: describe(metadata, locale),
        value: meaning ?? withUnit(formatNumber(value), unit),
      });
    }
  }
  return items;
}

/** Decodes CPT header values that the spec lists options for */
function cptOptionDecoder(extension: GefExtension): DecodeOption {
  return (id, value) => {
    const info = findCptMeasurementVariable(id, extension);
    if (info === undefined || !("options" in info)) {
      return;
    }
    const options = info.options as ReadonlyArray<{
      value: number;
      meaning: string;
    }>;
    return options.find((option) => option.value === value)?.meaning;
  };
}

const COUNTRY_KEYS = {
  "31": "countryNetherlands",
  "32": "countryBelgium",
  "49": "countryGermany",
} as const;

function projectItems(
  processed: ProcessedMetadata,
  t: TFunction,
  locale: Locale,
): Array<HeaderItem> {
  const items: Array<HeaderItem> = [];
  const { company } = processed;
  if (processed.projectId) {
    items.push({ label: t("projectId"), value: processed.projectId });
  }
  if (processed.testId) {
    items.push({ label: t("testId"), value: processed.testId });
  }
  if (company?.name) {
    items.push({ label: t("operator"), value: company.name });
  }
  if (company?.address) {
    items.push({ label: t("address"), value: company.address });
  }
  const countryKey =
    company?.countryCode === undefined
      ? undefined
      : COUNTRY_KEYS[company.countryCode as keyof typeof COUNTRY_KEYS];
  if (countryKey) {
    items.push({ label: t("country"), value: t(countryKey) });
  }
  return [
    ...items,
    ...textItems(
      processed,
      [
        "project_info",
        "standards",
        "location",
        "personnel",
        "data_management",
        "related_investigations",
      ],
      locale,
    ),
  ];
}

function plusMinus(uncertainty: number | undefined): string {
  return uncertainty === undefined ? "" : ` ± ${uncertainty}`;
}

function coordinateItems(
  processed: ProcessedMetadata,
  t: TFunction,
  locale: Locale,
): Array<HeaderItem> {
  const items = textItems(
    processed,
    [
      "coordinates",
      "reference_system",
      "elevation_determination",
      "position_determination",
    ],
    locale,
  );
  const { location, elevation } = processed;

  if (location?.coordinateSystem) {
    const { name, epsg } = location.coordinateSystem;
    items.push({
      label: t("coordinateSystem"),
      value: epsg ? `${name} (${epsg})` : name,
    });
    if (location.originalX !== undefined) {
      items.push({
        label: t("xCoordinate"),
        value: `${location.originalX} m${plusMinus(location.xUncertainty)}`,
      });
    }
    if (location.originalY !== undefined) {
      items.push({
        label: t("yCoordinate"),
        value: `${location.originalY} m${plusMinus(location.yUncertainty)}`,
      });
    }
  }
  if (elevation?.heightSystem) {
    items.push({
      label: t("heightSystem"),
      value: elevation.heightSystem.name,
    });
  }
  if (elevation?.surfaceElevation !== undefined) {
    items.push({
      label: t("surfaceLevel"),
      value: `${elevation.surfaceElevation} m${plusMinus(elevation.uncertainty)}`,
    });
  }
  return items;
}

function testItems(
  processed: ProcessedMetadata,
  t: TFunction,
  locale: Locale,
  decodeOption?: DecodeOption,
): Array<HeaderItem> {
  const items: Array<HeaderItem> = [];
  if (processed.startDate) {
    items.push({ label: t("startDate"), value: processed.startDate });
  }
  if (processed.startTime) {
    items.push({ label: t("startTime"), value: processed.startTime });
  }
  return [
    ...items,
    ...measurementItems(
      processed,
      ["test_type", "test_execution", "site_conditions"],
      locale,
      decodeOption,
    ),
  ];
}

const EQUIPMENT_TEXT_CATEGORIES = [
  "equipment",
  "drilling_methods",
  "drilling_equipment",
  "drilling_segments",
];
const EQUIPMENT_VALUE_CATEGORIES = [
  "equipment",
  "capabilities",
  "drilling_equipment",
  "drilling_segments",
  "borehole_geometry",
  "groundwater",
  "monitoring_wells",
];

function equipmentItems(
  processed: ProcessedMetadata,
  locale: Locale,
  decodeOption?: DecodeOption,
): Array<HeaderItem> {
  return [
    ...textItems(processed, EQUIPMENT_TEXT_CATEGORIES, locale),
    ...measurementItems(
      processed,
      EQUIPMENT_VALUE_CATEGORIES,
      locale,
      decodeOption,
    ),
  ];
}

function fileItems(processed: ProcessedMetadata, t: TFunction) {
  const entries: Array<[string, string | undefined]> = [
    [t("gefVersion"), processed.gefVersion],
    [t("reportCode"), processed.reportCode],
    [t("measurementCode"), processed.measurementCode],
    [t("fileDate"), processed.fileDate],
    [t("fileOwner"), processed.fileOwner],
    [t("operatingSystem"), processed.operatingSystem],
  ];
  return entries.flatMap(([label, value]) => (value ? [{ label, value }] : []));
}

function commentItems(
  processed: ProcessedMetadata,
  t: TFunction,
): Array<HeaderItem> {
  return processed.comments.map((comment, index) => ({
    label: `${t("comment")} ${index + 1}`,
    value: comment,
  }));
}

const cell = "border border-gray-6 px-2 py-1";

interface ColumnTableProps {
  columns: Array<ColumnInfo>;
  minMax: Map<number, { min: number; max: number }>;
}

function ColumnTable({ columns, minMax }: ColumnTableProps) {
  const { t } = useTranslation();
  return (
    <table className="tabular-nums">
      <thead>
        <tr>
          <th className={`${cell} text-start`}>{t("name")}</th>
          <th className={`${cell} text-start`}>{t("unit")}</th>
          {minMax.size > 0 && (
            <>
              <th className={`${cell} text-end`}>Min</th>
              <th className={`${cell} text-end`}>Max</th>
            </>
          )}
        </tr>
      </thead>
      <tbody>
        {columns.map((column, index) => {
          const range = minMax.get(index + 1);
          return (
            <tr key={column.name}>
              <td className={cell}>{column.name}</td>
              <td className={cell}>{column.unit}</td>
              {minMax.size > 0 && (
                <>
                  <td className={`${cell} text-end`}>{range?.min}</td>
                  <td className={`${cell} text-end`}>{range?.max}</td>
                </>
              )}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

type DataStructureHeaders = Pick<
  GefCptHeaders,
  "COLUMN" | "LASTSCAN" | "DATAFORMAT" | "COLUMNMINMAX"
>;

function dataStructureItems(
  headers: DataStructureHeaders,
  columns: Array<ColumnInfo>,
  t: TFunction,
): Array<HeaderItem> {
  const items: Array<HeaderItem> = [];
  if (headers.COLUMN) {
    items.push({ label: t("numberOfColumns"), value: headers.COLUMN });
  }
  if (headers.LASTSCAN) {
    items.push({ label: t("numberOfScans"), value: headers.LASTSCAN });
  }
  if (headers.DATAFORMAT) {
    items.push({ label: t("dataFormat"), value: headers.DATAFORMAT });
  }
  if (columns.length > 0) {
    const minMax = new Map(
      headers.COLUMNMINMAX?.map(
        ({ columnNumber, min, max }) => [columnNumber, { min, max }] as const,
      ),
    );
    items.push({
      label: t("dataColumns"),
      value: <ColumnTable columns={columns} minMax={minMax} />,
    });
  }
  return items;
}

/** Calibration values (MEASUREMENTVAR) of a CPT */
function calibrationItems(
  headers: GefCptHeaders,
  extension: GefExtension,
  locale: Locale,
): Array<HeaderItem> {
  const items: Array<HeaderItem> = [];
  for (const { id, value, unit } of headers.MEASUREMENTVAR ?? []) {
    const info = findCptMeasurementVariable(id, extension);
    if (
      value !== undefined &&
      value !== 0 &&
      info?.category === "calibration"
    ) {
      items.push({
        label: describe(info, locale),
        value: withUnit(formatNumber(value), unit),
      });
    }
  }
  return items;
}

type SpecTable = Record<number, Described>;

// Header fields of the GEF-CPT dialects ("extensions"). The standard dialect
// has none of its own.
const EXTENSIONS: Partial<
  Record<GefExtension, { label: string; vars: SpecTable; texts: SpecTable }>
> = {
  bro: {
    label: "Basisregistratie Ondergrond (BRO)",
    vars: broMeasurementVariables,
    texts: broMeasurementTextVariables,
  },
  votb: {
    label: "VOTB (GEF-CPT v1.1.3)",
    vars: votbMeasurementVariables,
    texts: votbMeasurementTextVariables,
  },
  klasse1: {
    label: "Klasse 1",
    vars: klasse1MeasurementVariables,
    texts: klasse1MeasurementTextVariables,
  },
  belgian: {
    label: "Databank Ondergrond Vlaanderen",
    vars: belgianMeasurementVariables,
    texts: belgianMeasurementTextVariables,
  },
};

function extensionItems(
  headers: GefCptHeaders,
  extension: GefExtension,
  t: TFunction,
  locale: Locale,
): Array<HeaderItem> {
  const spec = EXTENSIONS[extension];
  if (!spec) {
    return [];
  }
  const items: Array<HeaderItem> = [
    { label: t("extensionType"), value: spec.label },
  ];
  for (const { id, text } of headers.MEASUREMENTTEXT ?? []) {
    const info = spec.texts[id];
    if (info) {
      items.push({ label: describe(info, locale), value: text });
    }
  }
  for (const { id, value, unit } of headers.MEASUREMENTVAR ?? []) {
    const info = spec.vars[id];
    if (info && value !== undefined) {
      items.push({
        label: describe(info, locale),
        value: withUnit(formatNumber(value), unit),
      });
    }
  }
  return items;
}

/** Dissipation tests and other files the CPT refers to (#CHILD) */
function childItems(headers: GefCptHeaders, t: TFunction): Array<HeaderItem> {
  const children = headers.CHILD ?? [];
  if (children.length === 0) {
    return [];
  }
  return [
    {
      label: t("childGefFilesCount", { count: children.length }),
      value: (
        <table className="tabular-nums">
          <thead>
            <tr>
              <th className={`${cell} text-start`}>#</th>
              <th className={`${cell} text-start`}>{t("reference")}</th>
              <th className={`${cell} text-end`}>{t("depth")}</th>
              <th className={`${cell} text-start`}>{t("description")}</th>
            </tr>
          </thead>
          <tbody>
            {children.map((child) => (
              <tr key={child.index}>
                <td className={cell}>{child.index}</td>
                <td className={cell}>{child.reference}</td>
                <td className={`${cell} text-end`}>
                  {child.value === undefined
                    ? ""
                    : `${child.value} ${child.unit ?? ""}`}
                </td>
                <td className={cell}>
                  {[child.quantity, child.explanation]
                    .filter(Boolean)
                    .join(" – ")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ),
    },
  ];
}

/** The CPT a dissipation test belongs to (#PARENT) */
function parentItems(file: GefFile, t: TFunction): Array<HeaderItem> {
  if (file.dataType !== "GEF-DISS") {
    return [];
  }
  const { parent } = file.gef.processed;
  const depth = file.test.penetrationLength;
  const items: Array<HeaderItem> = [];
  if (parent?.reference) {
    items.push({ label: t("parentCpt"), value: parent.reference });
  }
  if (depth !== null) {
    items.push({ label: t("dissipationDepth"), value: formatMetres(depth) });
  }
  return items;
}

interface DetailedGefHeadersProps {
  file: GefFile;
}

/** Every GEF header, grouped by subject, as collapsible sections */
export function DetailedGefHeaders({ file }: DetailedGefHeadersProps) {
  const { t } = useTranslation();
  const locale = useLocale();
  const { processed } = file.gef;

  const cpt =
    file.dataType === "GEF-CPT"
      ? { headers: file.gef.headers, extension: file.gef.processed.extension }
      : null;
  const decodeOption = cpt ? cptOptionDecoder(cpt.extension) : undefined;

  const sections: Array<HeaderSection> = [
    { id: "parent", title: t("parentCpt"), items: parentItems(file, t) },
    {
      id: "project",
      title: t("projectInformation"),
      items: projectItems(processed, t, locale),
    },
    {
      id: "test_info",
      title: t("testInformation"),
      items: testItems(processed, t, locale, decodeOption),
    },
    {
      id: "coordinates",
      title: t("coordinatesLocation"),
      items: coordinateItems(processed, t, locale),
    },
    {
      id: "equipment",
      title: t("equipmentCapabilities"),
      items: equipmentItems(processed, locale, decodeOption),
    },
    {
      id: "conditions",
      title: t("testConditionsRemarks"),
      items: textItems(
        processed,
        [
          "conditions",
          "general",
          "infrastructure",
          "measurements",
          "sample_condition",
          "monitoring_wells",
        ],
        locale,
      ),
    },
    {
      id: "processing",
      title: t("dataProcessing"),
      items: textItems(processed, ["processing"], locale),
    },
    {
      id: "calculations",
      title: t("calculationsFormulas"),
      items: textItems(processed, ["calculations"], locale),
    },
    {
      id: "comments",
      title: t("comments"),
      items: commentItems(processed, t),
    },
    {
      id: "data_structure",
      title: t("dataStructure"),
      items:
        file.dataType === "GEF-BORE"
          ? []
          : dataStructureItems(file.gef.headers, file.gef.columnInfo, t),
    },
    {
      id: "calibration",
      title: t("calibrationData"),
      items: cpt ? calibrationItems(cpt.headers, cpt.extension, locale) : [],
    },
    {
      id: "extension",
      title: t("extension"),
      items: cpt ? extensionItems(cpt.headers, cpt.extension, t, locale) : [],
    },
    {
      id: "child",
      title: t("childGefFiles"),
      items: cpt ? childItems(cpt.headers, t) : [],
    },
    {
      id: "metadata",
      title: t("fileMetadata"),
      items: fileItems(processed, t),
    },
  ].filter((section) => section.items.length > 0);

  return (
    <div className="space-y-2">
      <CardTitle>{t("technicalDetails")}</CardTitle>
      <HeaderSections sections={sections} />
    </div>
  );
}

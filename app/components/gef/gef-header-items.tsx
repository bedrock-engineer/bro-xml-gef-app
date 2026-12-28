import type {
  Column,
  CommentedText,
  CptDialect,
  DrillingSection,
  FileReference,
  GefCpt,
  Measurement,
  TextItem,
} from "@bedrock-engineer/gef-parser";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { CardTitle } from "~/components/card";
import { HeaderSections } from "~/components/header-section";
import {
  CPT_MEASUREMENT_LABELS_NL,
  CPT_TEXT_LABELS_NL,
} from "~/locales/gef-cpt-labels-nl";
import type { Locale } from "~/site/site-config";
import { useLocale } from "~/site/use-site";
import type { LoadedData } from "~/types/bro-data";
import { findReferencedFile, type GefFile } from "~/types/gef";
import type { HeaderItem, HeaderSection } from "~/types/header-types";
import { formatMetres } from "~/util/format";
import { formatCoded } from "./specimen-table";

/** Up to three decimals, trailing zeros dropped */
function formatNumber(value: number): string {
  return String(Number(value.toFixed(3)));
}

function withUnit(value: string, unit: string | undefined): string {
  return unit && unit !== "-" ? `${value} ${unit}` : value;
}

/** A header item with its label in the language of the page */
type Labelled<Item> = Item & { label: string };
type LabelledText = Labelled<TextItem>;
type LabelledMeasurement = Labelled<Measurement>;

/**
 * Label each item. gef-parser describes CPT and DISS items in English and
 * BORE items in Dutch, so CPT and DISS items get a Dutch label on a Dutch page.
 */
function labelItems<Item extends TextItem | Measurement>(
  items: Partial<Record<string, Item>>,
  labelsNl: Partial<Record<string, string>> | undefined,
  locale: Locale,
): Array<Labelled<Item>> {
  return Object.values(items).flatMap((item) =>
    item
      ? [
          {
            ...item,
            label:
              (locale === "nl" ? labelsNl?.[item.key] : undefined) ??
              item.description,
          },
        ]
      : [],
  );
}

/** A code with its meaning, "Name (CODE)", or the text as in the file */
function formatText({ value, text }: TextItem): string {
  return text === undefined ? value : `${text} (${value})`;
}

function formatMeasurement({ value, unit, text }: Measurement): string {
  return text ?? withUnit(formatNumber(value), unit);
}

/** Header texts (MEASUREMENTTEXT) in the given spec categories */
function textItems(
  texts: Array<LabelledText>,
  categories: ReadonlyArray<string>,
): Array<HeaderItem> {
  return texts.flatMap((text) =>
    categories.includes(text.category) && text.value !== "0"
      ? [{ label: text.label, value: formatText(text) }]
      : [],
  );
}

/** Header values (MEASUREMENTVAR) in the given spec categories */
function measurementItems(
  measurements: Array<LabelledMeasurement>,
  categories: ReadonlyArray<string>,
): Array<HeaderItem> {
  return measurements.flatMap((measurement) =>
    categories.includes(measurement.category)
      ? [{ label: measurement.label, value: formatMeasurement(measurement) }]
      : [],
  );
}

/** Texts that the file explains in a comment of its own */
function commentedItems(
  texts: Array<CommentedText>,
  label: (text: CommentedText) => string,
): Array<HeaderItem> {
  return texts.map((text) => ({
    label: text.comment ?? label(text),
    value: text.value,
  }));
}

const COUNTRY_KEYS = {
  "31": "countryNetherlands",
  "32": "countryBelgium",
  "49": "countryGermany",
} as const;

function projectItems(
  file: GefFile,
  texts: Array<LabelledText>,
  t: TFunction,
): Array<HeaderItem> {
  const { projectId, projectName, testId, company } = file.gef;
  const entries: Array<[string, string | undefined]> = [
    [t("projectId"), projectId],
    [t("projectName"), projectName],
    [t("testId"), testId],
    [t("operator"), company?.name],
    [t("companyNumber"), company?.number],
  ];
  const countryKey =
    company?.countryCode === undefined
      ? undefined
      : COUNTRY_KEYS[company.countryCode as keyof typeof COUNTRY_KEYS];
  if (company?.countryCode !== undefined) {
    // A telephone code; the ones without a name stay as they are: "+33"
    entries.push([
      t("country"),
      countryKey ? t(countryKey) : `+${company.countryCode}`,
    ]);
  }
  return [
    ...entries.flatMap(([label, value]) => (value ? [{ label, value }] : [])),
    ...textItems(texts, [
      "project_info",
      "standards",
      "location",
      "personnel",
      "data_management",
      "related_investigations",
    ]),
  ];
}

function plusMinus(uncertainty: number | undefined): string {
  return uncertainty === undefined ? "" : ` ± ${uncertainty}`;
}

function coordinateItems(
  file: GefFile,
  texts: Array<LabelledText>,
  measurements: Array<LabelledMeasurement>,
  t: TFunction,
): Array<HeaderItem> {
  const items = [
    ...textItems(texts, [
      "coordinates",
      "reference_system",
      "elevation_determination",
      "position_determination",
    ]),
    // Such as the mileage along a road or dike
    ...measurementItems(measurements, ["location"]),
  ];
  const { location, elevation } = file.gef;

  if (location) {
    if (location.system) {
      const { name, epsg } = location.system;
      items.push({
        label: t("coordinateSystem"),
        value: epsg ? `${name} (${epsg})` : name,
      });
    }
    items.push(
      {
        label: t("xCoordinate"),
        value: `${location.x} m${plusMinus(location.xUncertainty)}`,
      },
      {
        label: t("yCoordinate"),
        value: `${location.y} m${plusMinus(location.yUncertainty)}`,
      },
    );
  }
  if (elevation) {
    if (elevation.system) {
      items.push({ label: t("heightSystem"), value: elevation.system.name });
    }
    items.push({
      label: t("surfaceLevel"),
      value: `${elevation.height} m${plusMinus(elevation.uncertainty)}`,
    });
  }
  return items;
}

function testItems(
  file: GefFile,
  measurements: Array<LabelledMeasurement>,
  t: TFunction,
): Array<HeaderItem> {
  const items: Array<HeaderItem> = [];
  if (file.gef.startDate) {
    items.push({ label: t("startDate"), value: file.gef.startDate });
  }
  if (file.gef.startTime) {
    items.push({ label: t("startTime"), value: file.gef.startTime });
  }
  return [
    ...items,
    ...measurementItems(measurements, [
      "test_type",
      "test_execution",
      "site_conditions",
    ]),
  ];
}

/** The parts of a borehole, each with its own drilling method */
function drillingItems(
  drilling: Array<DrillingSection>,
  t: TFunction,
): Array<HeaderItem> {
  let depthTop = 0;
  return drilling.map((section, index) => {
    const depths =
      section.depthBottom === undefined
        ? undefined
        : `${formatNumber(depthTop)} – ${formatMetres(section.depthBottom)}`;
    depthTop = section.depthBottom ?? depthTop;
    return {
      label: `${t("drillingSection")} ${index + 1}`,
      value:
        [
          depths,
          formatCoded(section.method),
          section.diameter === undefined
            ? undefined
            : `Ø ${formatNumber(section.diameter)} mm`,
        ]
          .filter(Boolean)
          .join(", ") || "–",
    };
  });
}

function equipmentItems(
  file: GefFile,
  texts: Array<LabelledText>,
  measurements: Array<LabelledMeasurement>,
  t: TFunction,
): Array<HeaderItem> {
  return [
    ...textItems(texts, [
      "equipment",
      "drilling_methods",
      "drilling_equipment",
    ]),
    ...measurementItems(measurements, [
      "equipment",
      "capabilities",
      "drilling_equipment",
      "borehole_geometry",
      "groundwater",
      "monitoring_wells",
    ]),
    ...(file.dataType === "GEF-BORE"
      ? drillingItems(file.gef.drilling, t)
      : []),
  ];
}

function conditionItems(
  file: GefFile,
  texts: Array<LabelledText>,
  t: TFunction,
): Array<HeaderItem> {
  const remarks = file.dataType === "GEF-BORE" ? [] : file.gef.remarks;
  return [
    ...textItems(texts, [
      "conditions",
      "general",
      "infrastructure",
      "measurements",
      "sample_condition",
      "monitoring_wells",
    ]),
    ...remarks.map((remark, index) => ({
      label: `${t("remark")} ${index + 1}`,
      value: remark,
    })),
  ];
}

/** Text at the end of a row, by where the row is */
function rowRemarkItems(file: GefFile): Array<HeaderItem> {
  switch (file.dataType) {
    case "GEF-CPT": {
      return file.gef.rows.flatMap(({ penetrationLength, comment }) =>
        comment
          ? [{ label: formatMetres(penetrationLength) ?? "–", value: comment }]
          : [],
      );
    }
    case "GEF-DISS": {
      return file.gef.rows.flatMap(({ elapsedTime, comment }) =>
        comment
          ? [
              {
                label: elapsedTime == null ? "–" : `${elapsedTime} s`,
                value: comment,
              },
            ]
          : [],
      );
    }
    case "GEF-BORE": {
      return [];
    }
  }
}

function fileItems(file: GefFile, t: TFunction): Array<HeaderItem> {
  const { gefVersion, report, measurement, date, owner, operatingSystem } =
    file.gef.file;
  const entries: Array<[string, string | undefined]> = [
    [t("gefVersion"), gefVersion],
    [t("reportCode"), report && withVersion(report)],
    [t("measurementCode"), measurement && withVersion(measurement)],
    [t("fileDate"), date],
    [t("fileOwner"), owner],
    [t("operatingSystem"), operatingSystem],
  ];
  return entries.flatMap(([label, value]) => (value ? [{ label, value }] : []));
}

function withVersion({
  code,
  version,
}: {
  code: string;
  version: string | undefined;
}): string {
  return version ? `${code} ${version}` : code;
}

function commentItems(file: GefFile, t: TFunction): Array<HeaderItem> {
  return file.gef.comments.map((comment, index) => ({
    label: `${t("comment")} ${index + 1}`,
    value: comment,
  }));
}

const cell = "border border-gray-6 px-2 py-1";

interface ColumnTableProps {
  columns: Array<Column<string>>;
}

function ColumnTable({ columns }: ColumnTableProps) {
  const { t } = useTranslation();
  // The range that the file declares for its columns, if any
  const hasRange = columns.some((column) => column.range !== undefined);
  return (
    <table className="tabular-nums">
      <thead>
        <tr>
          <th className={`${cell} text-start`}>{t("name")}</th>
          <th className={`${cell} text-start`}>{t("unit")}</th>
          {hasRange && (
            <>
              <th className={`${cell} text-end`}>Min</th>
              <th className={`${cell} text-end`}>Max</th>
            </>
          )}
        </tr>
      </thead>
      <tbody>
        {columns.map((column) => {
          const { range } = column;
          return (
            <tr key={column.number}>
              <td className={cell}>{column.name}</td>
              <td className={cell}>{column.unit}</td>
              {hasRange && (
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

/**
 * The columns and rows as read. Where the file declares other numbers, the
 * parser warns about it.
 */
function dataStructureItems(
  columns: Array<Column<string>>,
  rowCount: number,
  t: TFunction,
): Array<HeaderItem> {
  if (columns.length === 0) {
    return [];
  }
  return [
    { label: t("numberOfColumns"), value: columns.length },
    { label: t("numberOfScans"), value: rowCount },
    { label: t("dataColumns"), value: <ColumnTable columns={columns} /> },
  ];
}

/** Calibration values (MEASUREMENTVAR) of a CPT */
function calibrationItems(
  measurements: Array<LabelledMeasurement>,
): Array<HeaderItem> {
  return measurementItems(
    measurements.filter((measurement) => measurement.value !== 0),
    ["calibration"],
  );
}

const DIALECT_LABELS: Record<Exclude<CptDialect, "standard">, string> = {
  dutch: "BRO, VOTB, Klasse 1",
  belgian: "Databank Ondergrond Vlaanderen (DOV)",
};

/** The header items of the Dutch or Belgian additions to GEF-CPT */
function dialectItems(
  cpt: GefCpt,
  locale: Locale,
  t: TFunction,
): Array<HeaderItem> {
  if (cpt.dialect === "standard") {
    return [];
  }
  return [
    { label: t("extensionType"), value: DIALECT_LABELS[cpt.dialect] },
    ...labelItems(cpt.texts, CPT_TEXT_LABELS_NL, locale)
      .filter((item) => item.dialect !== "standard")
      .map((text) => ({ label: text.label, value: formatText(text) })),
    ...labelItems(cpt.measurements, CPT_MEASUREMENT_LABELS_NL, locale)
      .filter((item) => item.dialect !== "standard")
      .map((measurement) => ({
        label: measurement.label,
        value: formatMeasurement(measurement),
      })),
  ];
}

interface ReferenceTableProps {
  references: Array<FileReference>;
  /** Every loaded file, to find the referenced ones among them */
  files: Record<string, LoadedData>;
}

/**
 * Files that a GEF file names in #CHILD or #PARENT. A reference can be a test
 * ID, so for a loaded file that it names that way, the file name is given too.
 */
function ReferenceTable({ references, files }: ReferenceTableProps) {
  const { t } = useTranslation();
  return (
    <table className="tabular-nums">
      <thead>
        <tr>
          <th className={`${cell} text-start`}>{t("filename")}</th>
          <th className={`${cell} text-start`}>{t("position")}</th>
          <th className={`${cell} text-start`}>{t("description")}</th>
        </tr>
      </thead>
      <tbody>
        {references.map((reference, index) => {
          const loaded = findReferencedFile(reference.reference, files);
          const position = [
            reference.value === undefined
              ? undefined
              : withUnit(formatNumber(reference.value), reference.unit),
            reference.quantity,
          ]
            .filter(Boolean)
            .join(" ");
          return (
            <tr key={index}>
              <td className={cell}>
                {reference.reference}
                {loaded?.byTestId && (
                  <div className="text-gray-10">
                    {t("loadedAs", { filename: loaded.filename })}
                  </div>
                )}
              </td>
              <td className={cell}>{position}</td>
              <td className={cell}>{reference.comment}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** Dissipation tests and other files that belong to this one (#CHILD) */
function childItems(
  children: Array<FileReference>,
  files: Record<string, LoadedData>,
  t: TFunction,
): Array<HeaderItem> {
  if (children.length === 0) {
    return [];
  }
  return [
    {
      label: t("childGefFilesCount", { count: children.length }),
      value: <ReferenceTable references={children} files={files} />,
    },
  ];
}

/** The CPT a dissipation test belongs to (#PARENT) */
function parentItems(
  file: GefFile,
  files: Record<string, LoadedData>,
  t: TFunction,
): Array<HeaderItem> {
  if (file.dataType !== "GEF-DISS") {
    return [];
  }
  const { parent } = file.gef;
  const depth = file.test.penetrationLength;
  const items: Array<HeaderItem> = [];
  if (parent) {
    items.push({
      label: t("parentCpt"),
      value: <ReferenceTable references={[parent]} files={files} />,
    });
  }
  if (depth !== null) {
    items.push({ label: t("dissipationDepth"), value: formatMetres(depth) });
  }
  return items;
}

interface DetailedGefHeadersProps {
  file: GefFile;
  /** Every loaded file, to find the files that this one names */
  files: Record<string, LoadedData>;
}

/** Every GEF header, grouped by subject, as collapsible sections */
export function DetailedGefHeaders({ file, files }: DetailedGefHeadersProps) {
  const { t } = useTranslation();
  const locale = useLocale();
  const { gef } = file;
  const isBore = file.dataType === "GEF-BORE";
  const texts = labelItems<TextItem>(
    gef.texts,
    isBore ? undefined : CPT_TEXT_LABELS_NL,
    locale,
  );
  const measurements = labelItems<Measurement>(
    gef.measurements,
    isBore ? undefined : CPT_MEASUREMENT_LABELS_NL,
    locale,
  );
  const cpt = file.dataType === "GEF-CPT" ? file.gef : null;

  const sections: Array<HeaderSection> = [
    {
      id: "parent",
      title: t("parentCpt"),
      items: parentItems(file, files, t),
    },
    {
      id: "project",
      title: t("projectInformation"),
      items: projectItems(file, texts, t),
    },
    {
      id: "test_info",
      title: t("testInformation"),
      items: testItems(file, measurements, t),
    },
    {
      id: "coordinates",
      title: t("coordinatesLocation"),
      items: coordinateItems(file, texts, measurements, t),
    },
    {
      id: "equipment",
      title: t("equipmentCapabilities"),
      items: equipmentItems(file, texts, measurements, t),
    },
    {
      id: "conditions",
      title: t("testConditionsRemarks"),
      items: conditionItems(file, texts, t),
    },
    {
      id: "row_remarks",
      title: t("rowRemarks"),
      items: rowRemarkItems(file),
    },
    {
      id: "processing",
      title: t("dataProcessing"),
      items: textItems(texts, ["processing"]),
    },
    {
      id: "calculations",
      title: t("calculationsFormulas"),
      items:
        file.dataType === "GEF-BORE"
          ? []
          : commentedItems(
              file.gef.columnFormulas,
              ({ id }) => `#MEASUREMENTTEXT ${id}`,
            ),
    },
    {
      id: "user_defined",
      title: t("otherTexts"),
      items: commentedItems(
        gef.userDefined,
        ({ id }) => `#MEASUREMENTTEXT ${id}`,
      ),
    },
    {
      id: "comments",
      title: t("comments"),
      items: commentItems(file, t),
    },
    {
      id: "data_structure",
      title: t("dataStructure"),
      items:
        file.dataType === "GEF-BORE"
          ? []
          : dataStructureItems(file.gef.columns, file.gef.rows.length, t),
    },
    {
      id: "calibration",
      title: t("calibrationData"),
      items: cpt ? calibrationItems(measurements) : [],
    },
    {
      id: "extension",
      title: t("extension"),
      items: cpt ? dialectItems(cpt, locale, t) : [],
    },
    {
      id: "child",
      title: t("childGefFiles"),
      items:
        file.dataType === "GEF-DISS"
          ? []
          : childItems(file.gef.children, files, t),
    },
    {
      id: "metadata",
      title: t("fileMetadata"),
      items: fileItems(file, t),
    },
  ].filter((section) => section.items.length > 0);

  return (
    <div className="space-y-2">
      <CardTitle>{t("technicalDetails")}</CardTitle>
      <HeaderSections sections={sections} />
    </div>
  );
}

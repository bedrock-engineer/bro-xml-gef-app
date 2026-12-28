import type {
  BoreCode,
  BoreLayer,
  BoreLayerDetails,
  GefColumn,
} from "@bedrock-engineer/gef-parser";
import {
  BORE_COLUMNS,
  describeSoilCode,
} from "@bedrock-engineer/gef-parser/spec";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import type { GrainSizeRange } from "~/components/bhr-gt/grain-size";
import {
  type DepthTableCell,
  type DepthTableColumn,
  type DepthTableRow,
  type DetailsTableLayout,
  DepthTable,
} from "~/components/depth-table";

type DetailKey = Exclude<
  keyof BoreLayerDetails,
  "colors" | "unknown" | "sandMedianClass"
>;

/**
 * The characteristics of a layer's codes, in the order of their columns. A
 * Record, so a characteristic that gef-parser adds fails the typecheck until it
 * has a place here. The sand median class goes in the grain-size column.
 */
const DETAIL_ORDER: Record<DetailKey, true> = {
  soil: true,
  consistency: true,
  sandCompaction: true,
  peatAmorphosity: true,
  peatType: true,
  rockHardness: true,
  sandSpread: true,
  grainShape: true,
  gravelMedianClass: true,
  gravelFraction: true,
  gravelShape: true,
  gravelKind: true,
  coarseAdmixture: true,
  admixture: true,
  shellContent: true,
  shells: true,
  plantRemains: true,
  carbonateContentClass: true,
  glauconiteContent: true,
  mineralContent: true,
  anthropogenicAdmixture: true,
  layering: true,
  sublayer: true,
  sublayerThickness: true,
  mottles: true,
  sandVariegation: true,
  neoformation: true,
  layerBoundary: true,
  trend: true,
  pedology: true,
  geologicalInterpretation: true,
  formations: true,
};
const DETAIL_KEYS = Object.keys(DETAIL_ORDER) as Array<DetailKey>;

type BoreColumnSpec = (typeof BORE_COLUMNS)[number];
type ValueColumnSpec = Exclude<
  BoreColumnSpec,
  { key: "depthTop" | "depthBottom" | "sandMedian" }
>;

/** The measured values of a layer, other than its depths and sand median */
const VALUE_COLUMNS = BORE_COLUMNS.filter(
  (spec): spec is ValueColumnSpec =>
    spec.key !== "depthTop" &&
    spec.key !== "depthBottom" &&
    spec.key !== "sandMedian",
);

/**
 * Limits in µm of the sand median classes: those of NEN 5104 and of
 * Wentworth (DINO's "W" codes). DINO's "(O)" classes have no known limits.
 */
const SAND_MEDIAN_CLASS_RANGES: Record<string, [number, number]> = {
  ZUF: [63, 105],
  ZZF: [105, 150],
  ZMF: [150, 210],
  ZMG: [210, 300],
  ZZG: [300, 420],
  ZUG: [420, 2000],
  WZF: [63, 125],
  WF: [125, 250],
  WM: [250, 500],
  WG: [500, 1000],
  WZG: [1000, 2000],
};

const REMARK_COL = 220;
// Room for "Formatie van Kreftenheye" on two lines
const FORMATION_COL = 120;
const SOIL_COL = 150;

const withUnit = (label: string, unit: string | undefined) =>
  unit && unit !== "-" ? `${label} (${unit})` : label;

const codesCell = (codes: Array<BoreCode>): DepthTableCell => ({
  value: codes.map(({ text }) => text).join(", "),
  description: codes.map(({ code }) => code).join(" "),
});

/**
 * The sand median in µm, from the measured value or else the class code.
 * Medians should be in mm, but files are known to give µm whatever their
 * unit says. Sand is 0.063–2 mm, so a value up to 2 is taken as mm.
 */
function grainSize(layer: BoreLayer): GrainSizeRange | null {
  const median = layer.sandMedian;
  if (median != null && median > 0) {
    const micrometres = median <= 2 ? median * 1000 : median;
    return { min: micrometres, max: micrometres, mid: micrometres };
  }
  const range =
    SAND_MEDIAN_CLASS_RANGES[layer.details.sandMedianClass?.[0]?.code ?? ""];
  return range
    ? { min: range[0], max: range[1], mid: Math.sqrt(range[0] * range[1]) }
    : null;
}

function layerRow(layer: BoreLayer, units: Map<string, string>): DepthTableRow {
  const cells = new Map<string, DepthTableCell>();
  const { details } = layer;

  if (details.colors.length > 0) {
    cells.set("colors", {
      value: details.colors.map(({ text }) => text).join(", "),
      description: details.colors
        .map(
          (color) =>
            color.munsell ??
            [color.intensity, color.secondary, color.main]
              .filter(Boolean)
              .join(" "),
        )
        .join(", "),
    });
  }
  for (const key of DETAIL_KEYS) {
    const codes = details[key];
    if (codes && codes.length > 0) {
      cells.set(key, codesCell(codes));
    }
  }
  if (details.unknown.length > 0) {
    cells.set("unknown", { value: details.unknown.join(" ") });
  }

  const sandClass = details.sandMedianClass;
  if (layer.sandMedian != null) {
    cells.set("sandMedian", {
      value: `${layer.sandMedian} ${units.get("sandMedian") ?? ""}`.trim(),
    });
  } else if (sandClass && sandClass.length > 0) {
    cells.set("sandMedian", codesCell(sandClass));
  }

  for (const { key } of VALUE_COLUMNS) {
    const value = layer[key];
    if (value != null) {
      cells.set(key, { value: String(value) });
    }
  }
  for (const { name, value } of layer.userDefined) {
    if (value !== null) {
      cells.set(`userDefined:${name}`, { value: String(value) });
    }
  }
  if (layer.remark) {
    cells.set("remark", { value: layer.remark });
  }

  return {
    depthTop: layer.depthTop,
    depthBottom: layer.depthBottom,
    // Qualifiers such as GCZ in "Zs1 GCZ" have their own columns
    soilName: describeSoilCode({ ...layer.soil, qualifiers: [] }),
    cells,
    grain: grainSize(layer),
  };
}

/** Every possible column, in order; only those with a value are shown */
function allColumns(
  layers: Array<BoreLayer>,
  units: Map<string, string>,
  t: TFunction,
): Array<DepthTableColumn> {
  const userDefined = new Map<string, string>();
  for (const layer of layers) {
    for (const { name, unit } of layer.userDefined) {
      userDefined.set(name, unit);
    }
  }
  return [
    { key: "colors", label: t("gefBoreDetail.colors") },
    {
      key: "sandMedian",
      label: `${t("sandMedian")} (µm)`,
      grain: true,
    },
    ...DETAIL_KEYS.map((key) =>
      key === "formations"
        ? {
            key,
            label: t(`gefBoreDetail.${key}`),
            width: FORMATION_COL,
            wrap: true,
          }
        : { key, label: t(`gefBoreDetail.${key}`) },
    ),
    { key: "unknown", label: t("gefBoreDetail.unknown") },
    ...VALUE_COLUMNS.map(({ key, unit }) => ({
      key,
      label: withUnit(t(`gefBoreDetail.${key}`), units.get(key) ?? unit),
    })),
    ...[...userDefined].map(([name, unit]) => ({
      key: `userDefined:${name}`,
      label: withUnit(name, unit),
    })),
    { key: "remark", label: t("remark"), width: REMARK_COL, wrap: true },
  ];
}

interface GefLayerTableProps {
  layers: Array<BoreLayer>;
  /** The file's columns, for the units of the layer values */
  columns: Array<GefColumn>;
  /** Must match the chart's height so rows align with the SVG. */
  height: number;
  depthRange: [number, number];
  surfaceNap: number | null;
  napMode: boolean;
  layout: DetailsTableLayout;
}

/**
 * What the codes and columns of each layer of a GEF borehole say, beside its
 * bore log: a column per characteristic that a layer has, the measured values
 * in the units of the file, and the driller's remark.
 */
export function GefLayerTable({
  layers,
  columns,
  ...tableProps
}: GefLayerTableProps) {
  const { t } = useTranslation();

  // The unit of each value as the file gives it; the first column of a
  // quantity has its name, as in gef-parser
  const units = new Map<string, string>();
  for (const { key, quantity } of BORE_COLUMNS) {
    const column = columns.find((item) => item.quantity === quantity);
    if (column) {
      units.set(key, column.unit);
    }
  }

  const rows = layers.map((layer) => layerRow(layer, units));
  const present = new Set(rows.flatMap(({ cells }) => [...cells.keys()]));
  const shown = allColumns(layers, units, t).filter(({ key }) =>
    present.has(key),
  );

  return (
    <DepthTable
      rows={rows}
      columns={shown}
      soilWidth={SOIL_COL}
      {...tableProps}
    />
  );
}

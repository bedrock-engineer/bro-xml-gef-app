import type { BoreLayer } from "~/types/bro-data";
import { useTranslation } from "react-i18next";
import { sandMedianRange } from "./grain-size";
import {
  getLayerAttributes,
  LAYER_ATTRIBUTE_KEYS,
  layerSoilName,
} from "./bhr-gt-plot-render";
import type { TranslateFunction } from "~/util/plot-config";
import {
  type DepthTableCell,
  type DepthTableColumn,
  type DetailsTableLayout,
  DepthTable,
} from "~/components/depth-table";

/** The one property column rendered as a chart rather than text. */
const GRAIN_KEY = "sandMedian";

interface BhrgtDetailsTableProps {
  layers: Array<BoreLayer>;
  /** Must match the height passed to buildBhrgtPlot so rows align with the SVG. */
  height: number;
  /** Depth axis extent [min, max]; must match the plot's so rows line up.
   *  Defaults to this log's own layers. */
  depthRange?: [number, number];
  /** Surface elevation (m NAP); enables the NAP depth labels when napMode is on. */
  surfaceNap?: number | null;
  /** Show depths as m NAP elevation rather than m below surface. */
  napMode?: boolean;
  /** Body layout: depth-scaled (aligned to chart) or uniform rows. */
  layout?: DetailsTableLayout;
}

/**
 * Per-layer secondary attributes of a BHR-GT layer beside its bore plot.
 * Columns are the secondary properties actually present; the sand-median
 * column is a grain-size sparkline.
 */
export function BhrgtDetailsTable({
  layers,
  ...tableProps
}: BhrgtDetailsTableProps) {
  const { t } = useTranslation();
  const translate = t as TranslateFunction;

  const rows = layers.map((layer) => ({
    depthTop: layer.upperBoundary,
    depthBottom: layer.lowerBoundary,
    soilName: layerSoilName(layer),
    cells: new Map<string, DepthTableCell>(
      getLayerAttributes(layer, translate).map((attribute) => [
        attribute.key,
        attribute,
      ]),
    ),
    grain: sandMedianRange(layer.soil?.sandMedianClass),
  }));

  const present = new Set(rows.flatMap(({ cells }) => [...cells.keys()]));
  const columns: Array<DepthTableColumn> = LAYER_ATTRIBUTE_KEYS.filter((key) =>
    present.has(key),
  ).map((key) =>
    key === GRAIN_KEY
      ? { key, label: `${translate("sandMedian")} (µm)`, grain: true }
      : { key, label: translate(key) },
  );

  return <DepthTable rows={rows} columns={columns} {...tableProps} />;
}

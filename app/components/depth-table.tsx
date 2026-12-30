import { useTranslation } from "react-i18next";
import { CodeTooltip } from "~/components/code-tooltip";
import { GrainAxis, GrainCell } from "~/components/bhr-gt/grain-cell";
import type { GrainSizeRange } from "~/components/bhr-gt/grain-size";
import { makeDepthToPixel } from "~/util/plot-config";

/** Height of the table's header band. The chart reserves a matching spacer
 *  above its (flush) plot frame so the bodies line up on the same depths. */
export const DETAILS_HEADER_HEIGHT = 30;

/** Minimum row height for the uniform "rows" layout (fits the stacked
 *  upper/lower depth labels plus padding). */
const ROW_MIN_HEIGHT = 28;

/** Scaled rows shorter than the 11px glyphs would slice them, so below this
 *  height a row shows only its border (values move to a tooltip). */
const TEXT_MIN_HEIGHT = 12;

/** Line height of the body text: 11px, leading-tight (1.25) */
const LINE_HEIGHT = 13.75;

/**
 * Body layout:
 * - "scaled": rows positioned + sized on the chart's depth scale so they line
 *   up with the SVG bands (thin layers collapse to a few px).
 * - "rows": uniform-height rows in normal flow, decoupled from the chart, so
 *   thin/intermittent layers stay legible. The depth column then shows the full
 *   upper–lower interval since row height no longer encodes thickness.
 */
export type DetailsTableLayout = "scaled" | "rows";

// Fixed left columns (depth + soil name) followed by one column per present
// property. Widths are explicit px so the header and every depth-positioned
// row share the same template and their columns line up.
const DEPTH_COL = 44;
const DEFAULT_SOIL_COL = 96;
const PROP_COL = 84;
// The grain-size column is a sparkline, so it needs more room.
const GRAIN_COL = 120;

export interface DepthTableColumn {
  key: string;
  label: string;
  /** Width in px; property columns default to a narrow one */
  width?: number;
  /** A grain-size sparkline instead of text, from each row's `grain` */
  grain?: boolean;
  /**
   * Long text that wraps, such as a remark: in the "rows" layout as far as it
   * needs, in the "scaled" layout as far as the row is tall
   */
  wrap?: boolean;
}

export interface DepthTableCell {
  value: string;
  /** What a coded value means, shown on hover */
  description?: string | null;
}

export interface DepthTableRow {
  depthTop: number;
  depthBottom: number;
  soilName: string;
  cells: Map<string, DepthTableCell>;
  /** Median grain size in µm, for the grain column */
  grain?: GrainSizeRange | null;
}

function columnWidth(column: DepthTableColumn): number {
  return column.width ?? (column.grain ? GRAIN_COL : PROP_COL);
}

interface DepthTableProps {
  rows: Array<DepthTableRow>;
  columns: Array<DepthTableColumn>;
  /** Must match the chart's height so rows align with the SVG. */
  height: number;
  /** Depth axis extent [min, max]; must match the plot's so rows line up.
   *  Defaults to the rows' own. */
  depthRange?: [number, number];
  /** Surface elevation (m NAP); enables the NAP depth labels when napMode is on. */
  surfaceNap?: number | null;
  /** Show depths as m NAP elevation rather than m below surface. */
  napMode?: boolean;
  /** Body layout: depth-scaled (aligned to chart) or uniform rows. */
  layout?: DetailsTableLayout;
  soilWidth?: number;
}

/**
 * Per-layer attributes as a depth-aligned HTML table beside an SVG bore plot.
 * In the "scaled" layout the body rows are positioned on the chart's y scale
 * (via makeDepthToPixel with a flush, zero top margin) so they line up with the
 * chart's bands; the column headers sit in a fixed band above. Text cells
 * truncate; a grain column is a sparkline (a range bar or dot per
 * layer on a shared log µm axis).
 */
export function DepthTable({
  rows,
  columns,
  height,
  depthRange,
  surfaceNap,
  napMode,
  layout = "scaled",
  soilWidth = DEFAULT_SOIL_COL,
}: DepthTableProps) {
  const { t } = useTranslation();

  if (rows.length === 0) {
    return null;
  }

  const [minDepth, maxDepth] = depthRange ?? [
    Math.min(...rows.map((row) => row.depthTop)),
    Math.max(...rows.map((row) => row.depthBottom)),
  ];
  const toPixel = makeDepthToPixel(height, minDepth, maxDepth, 0);

  const useNap = napMode === true && surfaceNap != null;
  const formatDepth = (depth: number): string =>
    useNap ? (surfaceNap - depth).toFixed(2) : depth.toFixed(2);

  const gridTemplateColumns = `${DEPTH_COL}px ${soilWidth}px ${columns
    .map((column) => `${columnWidth(column)}px`)
    .join(" ")}`;

  const width =
    DEPTH_COL +
    soilWidth +
    columns.reduce((sum, column) => sum + columnWidth(column), 0);

  /** One property cell; `fitsText` is false for scaled rows too thin to read */
  function renderCell(
    row: DepthTableRow,
    column: DepthTableColumn,
    cellHeight: number,
    fitsText: boolean,
  ) {
    const cell = row.cells.get(column.key);
    // A grain size without a known µm range shows as text. Without any, the
    // cell keeps the class-break lines that run down the column.
    if (column.grain && (row.grain || !cell)) {
      return (
        <div
          key={column.key}
          className={layout === "rows" ? "flex items-center" : undefined}
          role="cell"
        >
          <GrainCell
            height={cellHeight}
            range={row.grain ?? null}
            label={cell?.value}
          />
        </div>
      );
    }
    const textClass =
      layout === "rows"
        ? `flex items-center px-1 text-gray-11 ${column.wrap ? "py-0.5" : "truncate"}`
        : `px-1 text-gray-11 ${column.wrap ? "overflow-hidden" : "truncate"}`;
    // A scaled row has room for this many lines, the last one ends in "…"
    const clamp =
      layout === "scaled" && column.wrap
        ? {
            display: "-webkit-box",
            WebkitBoxOrient: "vertical" as const,
            WebkitLineClamp: Math.max(1, Math.floor(cellHeight / LINE_HEIGHT)),
          }
        : undefined;
    return (
      <span
        key={column.key}
        className={textClass}
        style={clamp}
        // The whole text of a truncated cell; a coded one has its own tooltip
        title={cell?.description ? undefined : cell?.value}
        role="cell"
      >
        {fitsText && (
          <CodeTooltip description={cell?.description}>
            {cell?.value ?? ""}
          </CodeTooltip>
        )}
      </span>
    );
  }

  return (
    <div
      className="shrink-0"
      style={{ width }}
      role="table"
      aria-label={t("layerDetails")}
    >
      {/* Column headers — a fixed band above the (flush) body. */}
      <div
        className="grid items-end divide-x divide-gray-5 border-be border-gray-6 pbe-0.5 text-[10px] font-semibold text-gray-11"
        style={{ height: DETAILS_HEADER_HEIGHT, gridTemplateColumns }}
        role="row"
      >
        <span className="px-1" role="columnheader">
          {useNap ? "m NAP" : "m -mv"}
        </span>

        <span
          className="truncate px-1"
          title={t("soilTypes")}
          role="columnheader"
        >
          {t("soilTypes")}
        </span>

        {columns.map((column) =>
          column.grain ? (
            <div key={column.key} role="columnheader">
              <GrainAxis height={DETAILS_HEADER_HEIGHT} label={column.label} />
            </div>
          ) : (
            <span
              key={column.key}
              className="px-1 leading-tight"
              title={column.label}
              role="columnheader"
            >
              {column.label}
            </span>
          ),
        )}
      </div>

      {layout === "rows" ? (
        /* Uniform-row body: normal flow, decoupled from the chart. Each row
           shows its full upper–lower interval so thin layers stay legible. */
        <div role="rowgroup">
          {rows.map((row) => (
            <div
              key={`${row.depthTop}-${row.depthBottom}`}
              className="grid items-stretch divide-x divide-gray-5 border-bs border-gray-5 text-[11px] leading-tight"
              style={{ gridTemplateColumns, minHeight: ROW_MIN_HEIGHT }}
              role="row"
            >
              <span
                className="flex flex-col justify-center px-1 font-mono text-[10px] text-gray-9"
                role="cell"
              >
                <span>{formatDepth(row.depthTop)}</span>
                <span className="text-gray-8">
                  {formatDepth(row.depthBottom)}
                </span>
              </span>

              <span
                className="flex items-center truncate px-1 font-medium text-gray-12"
                title={row.soilName}
                role="cell"
              >
                {row.soilName}
              </span>

              {columns.map((column) =>
                renderCell(row, column, ROW_MIN_HEIGHT, true),
              )}
            </div>
          ))}
        </div>
      ) : (
        /* Depth-aligned body: rows positioned + sized on the chart's y scale. */
        <div className="relative" style={{ height }} role="rowgroup">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 grid divide-x divide-gray-5"
            style={{ gridTemplateColumns }}
          >
            <div />

            <div />
            {columns.map((column) => (
              <div key={column.key} />
            ))}
          </div>

          {rows.map((row, index) => {
            const top = toPixel(row.depthTop);
            const rowHeight = toPixel(row.depthBottom) - top;
            const fitsText = rowHeight >= TEXT_MIN_HEIGHT;
            // Logs (lab ones especially) can skip undescribed intervals. Close
            // the row off above such a gap so it doesn't read as part of it.
            const next = rows[index + 1];
            const gapBelow =
              next === undefined || next.depthTop > row.depthBottom;

            return (
              <div
                key={`${row.depthTop}-${row.depthBottom}`}
                className={`absolute inset-x-0 grid items-center overflow-clip border-bs border-gray-5 text-[11px] leading-tight ${gapBelow ? "border-be" : ""}`}
                style={{
                  insetBlockStart: top,
                  height: rowHeight,
                  gridTemplateColumns,
                }}
                title={
                  fitsText
                    ? undefined
                    : `${formatDepth(row.depthTop)}–${formatDepth(row.depthBottom)} · ${row.soilName}`
                }
                role="row"
              >
                <span
                  className="px-1 font-mono text-[10px] text-gray-9"
                  role="cell"
                >
                  {fitsText && formatDepth(row.depthTop)}
                </span>

                <span
                  className="truncate px-1 font-medium text-gray-12"
                  title={row.soilName}
                  role="cell"
                >
                  {fitsText && row.soilName}
                </span>

                {columns.map((column) =>
                  renderCell(row, column, rowHeight, fitsText),
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

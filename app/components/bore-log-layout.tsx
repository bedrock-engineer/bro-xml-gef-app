import { type ReactNode, type RefObject, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  DETAILS_HEADER_HEIGHT,
  type DetailsTableLayout,
} from "~/components/depth-table";
import { PlotFigure } from "~/components/plot-figure";
import { SegmentedControl } from "~/components/segmented-control";
import { analytics } from "~/util/analytics";

export type TableLayoutChoice = DetailsTableLayout | "hidden";

/** The bore log options both table-backed bore logs offer: depths in m below
 *  surface or m NAP, and how the details table beside the chart is laid out. */
export function useBoreLogOptions(surfaceNap: number | null | undefined) {
  const [napMode, setNapMode] = useState(false);
  const [tableLayout, setTableLayout] = useState<TableLayoutChoice>("scaled");
  return {
    // NAP needs a NAP surface level to count from
    napSurface: napMode && surfaceNap != null ? surfaceNap : null,
    canShowNap: surfaceNap != null,
    napMode,
    setNapMode,
    tableLayout,
    setTableLayout,
  };
}

type BoreLogOptions = ReturnType<typeof useBoreLogOptions>;

interface BoreLogToolbarProps {
  title: ReactNode;
  options: BoreLogOptions;
  /** Analytics name of the chart */
  chart: string;
}

/** Card title with the depth reference and table layout controls */
export function BoreLogToolbar({ title, options, chart }: BoreLogToolbarProps) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      {title}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {options.canShowNap && (
          <SegmentedControl
            aria-label={t("verticalReference")}
            label={t("depth")}
            value={options.napMode ? "nap" : "mv"}
            onChange={(reference) => {
              analytics.capture("chart_option_changed", {
                chart,
                option: "vertical_reference",
                value: reference,
              });
              options.setNapMode(reference === "nap");
            }}
            options={[
              { value: "mv", label: "m -mv" },
              { value: "nap", label: "m NAP" },
            ]}
          />
        )}

        <SegmentedControl
          aria-label={t("tableLayout")}
          label={t("detailsTable")}
          value={options.tableLayout}
          onChange={(layout) => {
            analytics.capture("chart_option_changed", {
              chart,
              option: "table_layout",
              value: layout,
            });
            options.setTableLayout(layout);
          }}
          options={[
            { value: "scaled", label: t("tableLayoutScaled") },
            { value: "rows", label: t("tableLayoutRows") },
            { value: "hidden", label: t("tableLayoutHidden") },
          ]}
        />
      </div>
    </div>
  );
}

interface PlotBesideTableProps {
  render: () => SVGSVGElement | HTMLElement | null;
  deps: Array<unknown>;
  containerRef: RefObject<HTMLDivElement | null>;
  /** Whether the depth labels are m NAP */
  nap: boolean;
  /** The details table, or null when hidden */
  table: ReactNode;
}

/**
 * The bore log chart with its details table beside it, the chart's plot frame
 * level with the table body so both show the same depths side by side.
 */
export function PlotBesideTable({
  render,
  deps,
  containerRef,
  nap,
  table,
}: PlotBesideTableProps) {
  return (
    // No wrapping: the table reads the chart's depths, so it must stay
    // beside it.
    <div className="flex items-start justify-center gap-2">
      {/* Spacer matches the table's header band so the chart's flush plot
          frame lines up with the table body on the same depths. */}
      <div className="flex shrink-0 flex-col">
        <div
          className="flex items-end px-1 pbe-0.5 text-[10px] font-semibold text-gray-11"
          style={{ height: DETAILS_HEADER_HEIGHT }}
        >
          {nap ? "m NAP" : "m -mv"}
        </div>

        <PlotFigure render={render} deps={deps} containerRef={containerRef} />
      </div>

      {/* On narrow screens the table scrolls sideways within its own box
          rather than widening the page. */}
      {table && <div className="scroll-fade-x min-w-0">{table}</div>}
    </div>
  );
}

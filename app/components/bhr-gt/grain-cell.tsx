import { scaleLog } from "d3-scale";
import { Focusable, TooltipTrigger } from "react-aria-components";
import { TooltipBubble } from "~/components/code-tooltip";
import {
  type GrainSizeRange,
  SAND_MEDIAN_BREAKS,
} from "~/components/bhr-gt/grain-size";
import { SAND_MEDIAN_DOMAIN, SAND_MEDIAN_TICKS } from "./grain-size";

const GRAIN_COL = 120;

const GRAIN_PAD = 16;

const GRAIN_COLOR = "#b45309";

/** How far the hover target reaches beyond the mark (px). */
const HIT_PAD = 6;

// Shared log grain-size scale: same domain + pixel range in every cell and the
// header, so marks are comparable down the column (fine → coarse, left → right).
const xGrain = scaleLog()
  .domain(SAND_MEDIAN_DOMAIN)
  .range([GRAIN_PAD, GRAIN_COL - GRAIN_PAD]);

interface GrainCellProps {
  height: number;
  range: GrainSizeRange | null;
  label: string | undefined;
}

/** One layer's grain-size cell: faint class-break lines + a bar over the
 *  median class range, or a dot for a measured median. */
export function GrainCell({ height, range, label }: GrainCellProps) {
  const chart = (
    <svg width={GRAIN_COL} height={height} className="block">
      {SAND_MEDIAN_BREAKS.map((break_) => (
        <line
          key={break_}
          x1={xGrain(break_)}
          x2={xGrain(break_)}
          y1={0}
          y2={height}
          stroke="var(--gray-5)"
          strokeWidth={0.5}
        />
      ))}

      {/* A measured median is one value (dot), a class a range (bar) */}
      {range &&
        (range.min === range.max ? (
          <circle
            cx={xGrain(range.mid)}
            cy={height / 2}
            r={2.5}
            fill={GRAIN_COLOR}
          />
        ) : (
          <line
            x1={xGrain(range.min)}
            x2={xGrain(range.max)}
            y1={height / 2}
            y2={height / 2}
            stroke={GRAIN_COLOR}
            strokeWidth={4}
            strokeLinecap="round"
          />
        ))}
    </svg>
  );

  if (!range) {
    return chart;
  }

  const value =
    range.min === range.max
      ? `${range.min} µm`
      : `${range.min}–${range.max} µm`;

  // A hit area over the mark, a little larger than it, so the tooltip
  // anchors to the mark rather than to the (possibly tall) cell
  const left = xGrain(range.min) - HIT_PAD;
  const width = xGrain(range.max) - xGrain(range.min) + 2 * HIT_PAD;
  const hitHeight = Math.min(height, 2 * HIT_PAD);

  return (
    <div className="relative">
      {chart}
      <TooltipTrigger delay={150}>
        <Focusable>
          <span
            role="button"
            tabIndex={0}
            className="absolute cursor-help"
            style={{
              left,
              width,
              top: (height - hitHeight) / 2,
              height: hitHeight,
            }}
          />
        </Focusable>
        <TooltipBubble>
          {[label, value].filter(Boolean).join(" · ")}
        </TooltipBubble>
      </TooltipTrigger>
    </div>
  );
}

interface GrainAxisProps {
  height: number;
  label: string;
}

/** Shared grain-size axis, drawn once in the header: the column title on top,
 *  then the µm tick labels (fine → coarse) along the bottom. */
export function GrainAxis({ height, label }: GrainAxisProps) {
  return (
    <svg width={GRAIN_COL} height={height} className="block">
      <title>{label}</title>

      <text x={4} y={9} fontSize={9} fontWeight={600} fill="var(--gray-11)">
        {label}
      </text>

      {SAND_MEDIAN_TICKS.map((tick, index) => (
        <text
          key={tick}
          x={xGrain(tick)}
          y={height - 3}
          fontSize={8}
          fill="var(--gray-9)"
          textAnchor={tickAnchor(index, SAND_MEDIAN_TICKS.length)}
        >
          {tick >= 1000 ? `${tick / 1000}k` : tick}
        </text>
      ))}
    </svg>
  );
}

function tickAnchor(index: number, count: number): "start" | "middle" | "end" {
  if (index === 0) {
    return "start";
  }

  if (index === count - 1) {
    return "end";
  }

  return "middle";
}

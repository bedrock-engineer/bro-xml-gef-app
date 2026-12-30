import type { ReactNode } from "react";
import {
  Focusable,
  OverlayArrow,
  Tooltip,
  TooltipTrigger,
} from "react-aria-components";

interface CodeTooltipProps {
  /** Official BRO description; when absent the children render plain. */
  description: string | null | undefined;
  children: ReactNode;
}

/**
 * Reveals the official BRO description of a coded value on hover or focus,
 * using a react-aria-components Tooltip. When there is no description the
 * children render as plain text with no trigger.
 */
export function CodeTooltip({ description, children }: CodeTooltipProps) {
  if (!description) {
    return <>{children}</>;
  }

  return (
    <TooltipTrigger delay={300}>
      <Focusable>
        <span
          role="button"
          tabIndex={0}
          className="underline decoration-dotted decoration-gray-8 cursor-help"
        >
          {children}
        </span>
      </Focusable>
      <TooltipBubble>{description}</TooltipBubble>
    </TooltipTrigger>
  );
}

/** The dark tooltip bubble with arrow, for use inside a TooltipTrigger. */
export function TooltipBubble({ children }: { children: ReactNode }) {
  return (
    <Tooltip className="max-w-xs rounded-sm bg-gray-12 px-2 py-1 text-xs text-white shadow-lg">
      <OverlayArrow>
        <svg width={8} height={8} viewBox="0 0 8 8" className="fill-gray-12">
          <path d="M0 0 L4 4 L8 0" />
        </svg>
      </OverlayArrow>
      {children}
    </Tooltip>
  );
}

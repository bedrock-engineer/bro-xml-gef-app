import { useId } from "react";
import { ToggleButton, ToggleButtonGroup } from "react-aria-components";

interface SegmentedControlProps<V extends string> {
  value: V;
  onChange: (value: V) => void;
  options: ReadonlyArray<{ value: V; label: string }>;
  /** Short visible caption before the buttons, naming what the control sets.
   *  Also serves as the group's accessible name unless aria-label is given. */
  label?: string;
  /** Accessible name, for a fuller description than the visible label or for
   *  groups without one. */
  "aria-label"?: string;
  className?: string;
}

/**
 * A compact row of mutually exclusive toggle buttons, for switching a chart
 * between a few views. Exactly one option is always selected.
 */
export function SegmentedControl<V extends string>({
  value,
  onChange,
  options,
  label,
  "aria-label": ariaLabel,
  className,
}: SegmentedControlProps<V>) {
  const labelId = useId();
  const labelledBy = label !== undefined && ariaLabel === undefined;

  return (
    <div className={`inline-flex items-center gap-1.5 ${className ?? ""}`}>
      {label !== undefined && (
        <span
          id={labelId}
          aria-hidden={labelledBy ? undefined : true}
          className="text-xs text-gray-10"
        >
          {label}
        </span>
      )}

      <ToggleButtonGroup
        aria-label={ariaLabel}
        aria-labelledby={labelledBy ? labelId : undefined}
        selectionMode="single"
        disallowEmptySelection
        selectedKeys={[value]}
        onSelectionChange={(keys) => {
          const [selected] = keys;
          if (selected !== undefined) {
            onChange(selected as V);
          }
        }}
        className="inline-flex overflow-clip rounded-sm border border-gray-6 text-xs"
      >
        {options.map((option) => (
          <ToggleButton
            key={option.value}
            id={option.value}
            className="cursor-pointer border-s border-gray-6 first:border-s-0 px-2 py-0.5 text-gray-11 transition-colors hover:bg-gray-2 data-pressed:bg-gray-3 data-selected:bg-gray-11 data-selected:text-white data-selected:hover:bg-gray-11"
          >
            {option.label}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
    </div>
  );
}

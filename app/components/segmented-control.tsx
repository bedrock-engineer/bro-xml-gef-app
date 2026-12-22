import { ToggleButton, ToggleButtonGroup } from "react-aria-components";

interface SegmentedControlProps<V extends string> {
  value: V;
  onChange: (value: V) => void;
  options: ReadonlyArray<{ value: V; label: string }>;
  "aria-label": string;
  /** Short visible caption before the buttons, naming what the control sets. */
  label?: string;
}

/**
 * A compact row of mutually exclusive toggle buttons, for switching a chart
 * between a few views. Exactly one option is always selected.
 */
export function SegmentedControl<V extends string>({
  value,
  onChange,
  options,
  "aria-label": ariaLabel,
  label,
}: SegmentedControlProps<V>) {
  const group = (
    <ToggleButtonGroup
      aria-label={ariaLabel}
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
  );

  if (label === undefined) {
    return group;
  }

  return (
    <div className="inline-flex items-center gap-1.5">
      <span aria-hidden className="text-xs text-gray-10">
        {label}
      </span>
      {group}
    </div>
  );
}

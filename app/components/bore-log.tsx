import type { Coded } from "@bedrock-engineer/bro-xml-parser";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { BHRGData, BHRGTData } from "~/types/bro-data";
import { getDepthRange } from "~/types/bro-data";
import { formatCode } from "~/util/format";
import { SegmentedControl } from "./segmented-control";

/** The one log field the selector labels by (field vs lab description). */
interface LabelableLog {
  descriptionLocation: Coded | null;
}

interface LogSelection {
  /** Every descriptive log of the borehole. */
  logs: ReadonlyArray<LabelableLog>;
  /** Selected log index, clamped to the current borehole's log count. */
  activeLogIndex: number;
  setLogIndex: (index: number) => void;
  /** Depth extent across *all* logs, so switching logs keeps the axis fixed. */
  depthRange: [number, number];
}

/** BRO code for a log described in the field (vs. "laboratorium"). */
const FIELD_LOCATION = "veld";

function isFieldLog(log: LabelableLog): boolean {
  return log.descriptionLocation?.code === FIELD_LOCATION;
}

/** The field log when there is one, else the first log. */
function defaultLogIndex(logs: ReadonlyArray<LabelableLog>): number {
  return Math.max(
    logs.findIndex((log) => isFieldLog(log)),
    0,
  );
}

/**
 * Shared log-selection state for the BHR-GT and BHR-G bore plots. A borehole
 * can carry several descriptive logs (e.g. field and lab); this tracks which is
 * selected and the depth range spanning them all.
 */
export function useLogSelection(data: BHRGTData | BHRGData): LogSelection {
  // null = no explicit choice yet, so the default (field) log applies.
  const [logIndex, setLogIndex] = useState<number | null>(null);

  // The selection is state that survives file switches (same component
  // position). Reset it during render when the borehole changes — the
  // documented alternative to a setState-in-effect.
  const [selectedForData, setSelectedForData] = useState(data);
  if (selectedForData !== data) {
    setSelectedForData(data);
    setLogIndex(null);
  }

  const logs: ReadonlyArray<LabelableLog> =
    data.boreholeSampleDescription?.descriptiveBoreholeLog ?? [];
  const activeLogIndex =
    logIndex !== null && logIndex < logs.length
      ? logIndex
      : defaultLogIndex(logs);

  return {
    logs,
    activeLogIndex,
    setLogIndex,
    depthRange: getDepthRange(data),
  };
}

interface LogSelectorProps {
  logs: ReadonlyArray<LabelableLog>;
  value: number;
  onChange: (index: number) => void;
}

/**
 * Toggle buttons to switch descriptive logs, labeled by each log's description location.
 * Field logs are listed first; other logs keep their document order. Renders
 * nothing for a single-log borehole.
 */
export function LogSelector({ logs, value, onChange }: LogSelectorProps) {
  const { t } = useTranslation();

  if (logs.length <= 1) {
    return null;
  }

  return (
    <SegmentedControl
      label={t("descriptionLog")}
      value={String(value)}
      onChange={(next) => {
        onChange(Number(next));
      }}
      options={logs
        .map((log, index) => ({
          value: String(index),
          label:
            formatCode(log.descriptionLocation) ??
            `${t("descriptionLog")} ${index + 1}`,
          isField: isFieldLog(log),
        }))
        .toSorted((a, b) => Number(b.isField) - Number(a.isField))}
    />
  );
}

import type { BHRGT } from "@bedrock-engineer/bro-xml-parser";

/**
 * Lab test category definitions for visualization
 * Categories group related determinations together for plotting
 */
export const LAB_TEST_CATEGORIES = {
  basic: {
    color: "#2563eb", // blue
    determinations: [
      "waterContentDetermination",
      "volumetricMassDensityDetermination",
      "organicMatterContentDetermination",
      "carbonateContentDetermination",
      "volumetricMassDensitySolidsDetermination",
    ],
  },
  particleSize: {
    color: "#eab308", // yellow
    determinations: ["particleSizeDistributionDetermination"],
  },
  atterberg: {
    color: "#dc2626", // red
    determinations: ["consistencyLimitsDetermination"],
  },
  settlement: {
    color: "#16a34a", // green
    determinations: ["settlementCharacteristicsDetermination"],
  },
  triaxial: {
    color: "#9333ea", // purple
    determinations: ["shearStressChangeDuringLoadingDetermination"],
  },
  permeability: {
    color: "#0891b2", // cyan
    determinations: ["saturatedPermeabilityDetermination"],
  },
  undrainedShearStrength: {
    color: "#ea580c", // orange
    determinations: ["maximumUndrainedShearStrengthDetermination"],
  },
  directShear: {
    color: "#d946ef", // fuchsia
    determinations: [
      "shearStressChangeDuringHorizontalDeformationDetermination",
    ],
  },
} as const satisfies Record<
  string,
  { color: string; determinations: ReadonlyArray<DeterminationType> }
>;

export type LabTestCategory = keyof typeof LAB_TEST_CATEGORIES;

/**
 * Individual determination types for detailed display, in display order.
 * Labels are the `determinationType.*` locale keys.
 */
const DETERMINATION_TYPES = [
  "waterContentDetermination",
  "organicMatterContentDetermination",
  "carbonateContentDetermination",
  "volumetricMassDensityDetermination",
  "volumetricMassDensitySolidsDetermination",
  "particleSizeDistributionDetermination",
  "consistencyLimitsDetermination",
  "settlementCharacteristicsDetermination",
  "saturatedPermeabilityDetermination",
  "shearStressChangeDuringLoadingDetermination",
  "maximumUndrainedShearStrengthDetermination",
  "shearStressChangeDuringHorizontalDeformationDetermination",
] as const;

export type DeterminationType = (typeof DETERMINATION_TYPES)[number];

/** Whether the interval holds a determination: `null` when not performed. */
function hasDetermination(
  interval: BHRGT.InvestigatedInterval,
  type: DeterminationType,
): boolean {
  const value = interval[type];
  return Array.isArray(value) ? value.length > 0 : value !== null;
}

/**
 * Get lab test categories present in an interval (for plotting)
 */
export function getLabTestCategories(
  interval: BHRGT.InvestigatedInterval,
): Array<LabTestCategory> {
  return (Object.keys(LAB_TEST_CATEGORIES) as Array<LabTestCategory>).filter(
    (category) =>
      LAB_TEST_CATEGORIES[category].determinations.some((type) =>
        hasDetermination(interval, type),
      ),
  );
}

/**
 * Get individual determination types present in an interval (for display)
 */
function getDeterminationTypes(
  interval: BHRGT.InvestigatedInterval,
): Array<DeterminationType> {
  return DETERMINATION_TYPES.filter((type) => hasDetermination(interval, type));
}

/**
 * Get unique determination types across all intervals
 */
export function getUniqueDeterminationTypes(
  intervals: Array<BHRGT.InvestigatedInterval>,
): Array<DeterminationType> {
  const allTypes = intervals.flatMap((interval) =>
    getDeterminationTypes(interval),
  );
  return [...new Set(allTypes)];
}

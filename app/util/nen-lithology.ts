/**
 * Soil bands for NEN 5104 coded layers (GEF boreholes), in the same colours,
 * hatches and legend as the BRO bore logs (see bro-lithology.ts).
 *
 * A NEN 5104 code is a main soil plus graded admixtures ("Kz2h1": clay,
 * moderately sandy, slightly humic). The main soil and each admixture's
 * material become side-by-side sub-bands; admixture widths follow the grade.
 */
import {
  NEN5104_ADMIXTURES,
  type SoilCode,
} from "@bedrock-engineer/gef-parser/spec";
import {
  type BaseLithology,
  compositionBands,
  legendFromBands,
  type SoilBand,
  type SoilLegendEntry,
  type SubBand,
  unknownLithologyBand,
} from "./bro-lithology";

const MAIN_SOIL: Record<string, BaseLithology> = {
  G: "grind",
  Z: "zand",
  L: "leem",
  K: "klei",
  V: "veen",
};

/** Codes for "no description": not described (NBE) and no sample (GM) */
const NOT_DETERMINED_CODES = new Set(["NBE", "GM"]);

// Width of an admixture's sub-band per grade (1 zwak … 4 uiterst), after
// pygef's GEF table (zwak 0.2, matig 0.3, sterk 0.4, uiterst 0.5).
const ADMIXTURE_WIDTH: Record<number, number> = {
  1: 0.2,
  2: 0.3,
  3: 0.4,
  4: 0.5,
};
// Admixtures together never take more than this, so the main soil stays visible.
const MAX_ADMIXTURE_TOTAL = 0.8;

/** A layer with a parsed NEN 5104 soil code */
export interface NenCodedLayer {
  depthTop: number;
  depthBottom: number;
  soil: SoilCode;
}

function layerSpec(soil: SoilCode): Array<SubBand> | null {
  if (NOT_DETERMINED_CODES.has(soil.lithology)) {
    return [{ soil: "nietBepaald", width: 1 }];
  }
  const main = MAIN_SOIL[soil.main];
  if (main === undefined) {
    return null;
  }

  const admixtures: Array<SubBand> = [];
  for (const { letter, grade } of soil.admixtures) {
    // Qualifiers such as "m" (mineraalarm) add no material
    const material = MAIN_SOIL[NEN5104_ADMIXTURES[letter]?.soil ?? ""];
    if (material !== undefined) {
      admixtures.push({
        soil: material,
        width: ADMIXTURE_WIDTH[grade ?? 1] ?? ADMIXTURE_WIDTH[1] ?? 0.2,
      });
    }
  }

  const total = admixtures.reduce((sum, band) => sum + band.width, 0);
  if (total > MAX_ADMIXTURE_TOTAL) {
    for (const band of admixtures) {
      band.width *= MAX_ADMIXTURE_TOTAL / total;
    }
  }
  const mainWidth = 1 - Math.min(total, MAX_ADMIXTURE_TOTAL);
  return [{ soil: main, width: mainWidth }, ...admixtures];
}

/** Composition bands of every layer */
export function buildNenSoilBands(
  layers: ReadonlyArray<NenCodedLayer>,
): Array<SoilBand> {
  return layers.flatMap((layer) => {
    const spec = layerSpec(layer.soil);
    return spec === null
      ? [
          unknownLithologyBand(
            layer.depthTop,
            layer.depthBottom,
            layer.soil.lithology,
          ),
        ]
      : compositionBands(layer.depthTop, layer.depthBottom, spec);
  });
}

/** Legend entries for the soils present in the layers */
export function collectNenSoilLegend(
  layers: ReadonlyArray<NenCodedLayer>,
): Array<SoilLegendEntry> {
  return legendFromBands(buildNenSoilBands(layers));
}

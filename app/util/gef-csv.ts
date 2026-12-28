import { csvFormat } from "d3-dsv";
import type { GefFile } from "~/types/gef";

/**
 * The file's data as CSV: the measurement rows of a CPT or dissipation test,
 * or the layers of a borehole.
 */
export function gefToCsv(file: GefFile): string {
  switch (file.dataType) {
    // The parsed rows: the file's columns plus the parser's computed depths
    case "GEF-CPT": {
      return csvFormat(file.gef.rows);
    }
    case "GEF-DISS": {
      return csvFormat(file.gef.rows);
    }
    case "GEF-BORE": {
      return csvFormat(
        file.gef.layers.map((layer) => ({
          depthTop: layer.depthTop,
          depthBottom: layer.depthBottom,
          soilCode: layer.soilCode,
          soilText: layer.soilText,
          codes: layer.codes.join(" "),
          remark: layer.remark ?? "",
          sandMedian: layer.sandMedian ?? "",
          gravelMedian: layer.gravelMedian ?? "",
          clayPercent: layer.clayPercent ?? "",
          siltPercent: layer.siltPercent ?? "",
          sandPercent: layer.sandPercent ?? "",
          gravelPercent: layer.gravelPercent ?? "",
          organicPercent: layer.organicPercent ?? "",
          // Columns that the file adds, with their unit
          ...Object.fromEntries(
            layer.userDefined.map(({ name, unit, value }) => [
              unit && unit !== "-" ? `${name} (${unit})` : name,
              value ?? "",
            ]),
          ),
        })),
      );
    }
  }
}

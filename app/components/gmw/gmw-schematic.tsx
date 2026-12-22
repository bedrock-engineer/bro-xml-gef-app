import { useRef } from "react";
import { useTranslation } from "react-i18next";
import type { GMWData } from "~/types/bro-data";
import type { TranslateFunction } from "~/util/plot-config";
import { Card, CardTitle } from "~/components/card";
import { Legend, LegendItem } from "~/components/legend-item";
import { PlotDownloadButtons } from "~/components/plot-download-buttons";
import { PlotFigure } from "~/components/plot-figure";
import {
  buildGmwSchematic,
  ELECTRODE_COLOR,
  PLAIN_TUBE_COLOR,
  SCREEN_COLOR,
  SEDIMENT_SUMP_COLOR,
} from "./gmw-schematic-render";

interface GmwSchematicProps {
  data: GMWData;
  baseFilename: string;
  height?: number;
}

export function GmwSchematic({
  data,
  baseFilename,
  height = 640,
}: GmwSchematicProps) {
  const { t } = useTranslation();
  const containerRef = useRef<HTMLDivElement>(null);

  // Give each tube its own column; keep a sensible minimum for single-tube wells.
  const tubeCount = data.monitoringTube.length;
  const width = Math.max(360, tubeCount * 120 + 140);

  function render() {
    const plot = buildGmwSchematic({
      data,
      t: t as TranslateFunction,
      width,
      height,
    });
    return plot;
  }

  const hasElectrodes = data.monitoringTube.some((tube) =>
    tube.geoOhmCable.some((cable) => cable.electrode.length > 0),
  );

  const legendEntries: Array<{ color: string; label: string }> = [
    { color: PLAIN_TUBE_COLOR, label: t("plainTubePart") },
    { color: SCREEN_COLOR, label: t("screen") },
    { color: SEDIMENT_SUMP_COLOR, label: t("sedimentSump") },
    ...(hasElectrodes
      ? [{ color: ELECTRODE_COLOR, label: t("electrodes") }]
      : []),
  ];

  return (
    <Card>
      <CardTitle>{t("wellSchematic")}</CardTitle>

      <PlotFigure
        render={render}
        deps={[data, width, height, t]}
        containerRef={containerRef}
      />

      <Legend className="mbs-2">
        {legendEntries.map((entry) => (
          <LegendItem
            key={entry.label}
            color={entry.color}
            label={entry.label}
          />
        ))}
      </Legend>

      <PlotDownloadButtons
        containerRef={containerRef}
        filename={`${baseFilename}-putschema`}
      />
    </Card>
  );
}

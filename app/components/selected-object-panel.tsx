import { lazy, memo, Suspense, useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
  type LoadedData,
  getDissipationTests,
  getGroundwaterDepth,
  getRemovedLayers,
  getSurfaceLevel,
  isBHRGData,
  isBHRGTData,
  isAnyCPTData,
  isCPTData,
  isGefFile,
  isGLDData,
  isGMWData,
} from "~/types/bro-data";
import { detectChartAxes } from "~/util/chart-axes";
import { translateWarnings } from "~/util/parse-warnings";
import {
  CompactBHRGHeader,
  DetailedBHRGHeaders,
} from "./bhr-g/bhr-g-header-items";
import { BHRGPlot } from "./bhr-g/bhr-g-plot";
import { BoreIntervalCoverage } from "./bore-interval-coverage";
import {
  CompactBHRGTHeader,
  DetailedBoreHeaders,
} from "./bhr-gt/bhr-gt-header-items";
import { BHRGTPlot } from "./bhr-gt/bhr-gt-plot";
import { LaboratoryAnalysis } from "./bhr-gt/laboratory-analysis";
import { CompactCptHeader, DetailedCptHeaders } from "./cpt/cpt-header-items";
import { CptPlots } from "./cpt/cpt-plot";
import { DissipationTestPlots } from "./cpt/dissipation-test-plot";
import { RemovedLayersPlot } from "./cpt/removed-layers-plot";
import { GldChart } from "./gld/gld-chart";
import { CompactGldHeader, DetailedGldHeaders } from "./gld/gld-header-items";
import { CompactGmwHeader, DetailedGmwHeaders } from "./gmw/gmw-header-items";
import { GmwSchematic } from "./gmw/gmw-schematic";

// GEF views load with the GEF parser's spec tables, only once a GEF file is open
const GefFileView = lazy(() => import("./gef/gef-file-view"));

interface SelectedObjectPanelProps {
  file: LoadedData;
  filename: string;
  /** Every loaded file, for the dissipation tests of a GEF CPT */
  files: Record<string, LoadedData>;
}

/**
 * The detail view of the selected object: parse warnings plus the
 * type-specific headers, plots, and tables. Memoized so the heavy plot
 * subtrees don't re-render on unrelated App state changes (the pending
 * indicator, failed-files list, etc.); the props have stable identities.
 */
export const SelectedObjectPanel = memo(function SelectedObjectPanel({
  file,
  filename,
  files,
}: SelectedObjectPanelProps) {
  const { t } = useTranslation();
  const baseFilename = filename.replace(/\.(xml|gef)$/i, "");

  // Memoized because detectChartAxes maps the measurement rows (adding the
  // derived NAP elevation column); a fresh array every render would remake
  // the plots.
  const chartAxes = useMemo(
    () => (isAnyCPTData(file) ? detectChartAxes(file, t) : null),
    [file, t],
  );

  const warnings = useMemo(() => translateWarnings(file, t), [file, t]);

  // Shared by BRO and GEF CPTs
  const removedLayers = isAnyCPTData(file) ? getRemovedLayers(file) : [];
  const cptPlots = (
    <>
      {chartAxes?.xAxis && chartAxes.yAxis && (
        <CptPlots
          data={chartAxes.data}
          xAxis={chartAxes.xAxis}
          yAxis={chartAxes.yAxis}
          availableChartColumns={chartAxes.availableColumns}
          yAxisOptions={chartAxes.yAxisOptions}
          baseFilename={baseFilename}
        />
      )}
      {removedLayers.length > 0 && (
        <RemovedLayersPlot layers={removedLayers} baseFilename={baseFilename} />
      )}
    </>
  );

  return (
    <div className="space-y-6 max-w-full">
      {warnings.length > 0 && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-sm">
          <h2 className="text-amber-800 font-semibold mbe-2">
            {t("warning", { count: warnings.length })}
          </h2>

          <ul className="space-y-1">
            {warnings.map((warning, index) => (
              <li key={index} className="text-sm text-amber-700">
                {warning}
              </li>
            ))}
          </ul>
        </div>
      )}

      {isGefFile(file) && (
        <Suspense fallback={null}>
          <GefFileView
            file={file}
            filename={filename}
            baseFilename={baseFilename}
            files={files}
            cptPlots={cptPlots}
          />
        </Suspense>
      )}

      {isCPTData(file) && (
        <>
          <CompactCptHeader filename={filename} data={file} />

          {cptPlots}

          {getDissipationTests(file).length > 0 && (
            <DissipationTestPlots
              // A level entered for one CPT doesn't carry over to the next
              key={filename}
              tests={getDissipationTests(file)}
              baseFilename={baseFilename}
              groundwaterDepth={getGroundwaterDepth(file)}
            />
          )}

          <DetailedCptHeaders data={file} />
        </>
      )}

      {isBHRGTData(file) && (
        <>
          <CompactBHRGTHeader filename={filename} data={file} />
          <BHRGTPlot
            data={file}
            baseFilename={baseFilename}
            analysis={file.boreholeSampleAnalysis}
            groundwaterLevel={file.boring.groundwaterLevel}
            surfaceNap={getSurfaceLevel(file)}
          />
          {file.boreholeSampleAnalysis && (
            <LaboratoryAnalysis
              analysis={file.boreholeSampleAnalysis}
              baseFilename={baseFilename}
            />
          )}
          <BoreIntervalCoverage data={file} baseFilename={baseFilename} />
          <DetailedBoreHeaders data={file} />
        </>
      )}

      {isBHRGData(file) && (
        <>
          <CompactBHRGHeader filename={filename} data={file} />
          <BHRGPlot data={file} baseFilename={baseFilename} />
          <BoreIntervalCoverage data={file} baseFilename={baseFilename} />
          <DetailedBHRGHeaders data={file} />
        </>
      )}

      {isGMWData(file) && (
        <>
          <CompactGmwHeader filename={filename} data={file} />
          <GmwSchematic data={file} baseFilename={baseFilename} />
          <DetailedGmwHeaders data={file} />
        </>
      )}

      {isGLDData(file) && (
        <>
          <CompactGldHeader filename={filename} data={file} />
          <GldChart
            observations={file.observation}
            baseFilename={baseFilename}
          />
          <DetailedGldHeaders data={file} />
        </>
      )}
    </div>
  );
});

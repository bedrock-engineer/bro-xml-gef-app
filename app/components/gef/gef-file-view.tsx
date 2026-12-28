import { type ReactNode, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { DissipationTestPlots } from "~/components/cpt/dissipation-test-plot";
import {
  type LoadedData,
  getGroundwaterDepth,
  getSurfaceLevel,
  getVerticalDatum,
} from "~/types/bro-data";
import { findLinkedDissipationTests, type GefFile } from "~/types/gef";
import { GefBorePlot } from "./gef-bore-plot";
import { CompactGefHeader } from "./gef-compact-header";
import { DetailedGefHeaders } from "./gef-header-items";
import { SpecimenTable } from "./specimen-table";

interface GefFileViewProps {
  file: GefFile;
  filename: string;
  baseFilename: string;
  /** Every loaded file, to find a CPT's dissipation tests among them */
  files: Record<string, LoadedData>;
  /** The CPT charts and pre-excavation plot, shared with BRO CPTs */
  cptPlots: ReactNode;
}

/**
 * Detail view of a GEF file. Loaded on demand: it pulls in gef-parser's spec
 * tables, which only matter once a GEF file is open.
 */
export default function GefFileView({
  file,
  filename,
  baseFilename,
  files,
  cptPlots,
}: GefFileViewProps) {
  const { t } = useTranslation();
  const linkedTests = useMemo(
    () =>
      file.dataType === "GEF-CPT"
        ? findLinkedDissipationTests(file, filename, files)
        : null,
    [file, filename, files],
  );

  return (
    <>
      <CompactGefHeader filename={filename} file={file} />

      {file.dataType === "GEF-CPT" && (
        <>
          {cptPlots}
          {linkedTests &&
            (linkedTests.loaded.length > 0 ||
              linkedTests.missing.length > 0) && (
              <DissipationTestPlots
                // A level entered for one CPT doesn't carry over to the next
                key={filename}
                tests={linkedTests.loaded}
                baseFilename={baseFilename}
                groundwaterDepth={getGroundwaterDepth(file)}
                note={
                  linkedTests.missing.length > 0 &&
                  t("dissipationTestsNotLoaded", {
                    count: linkedTests.missing.length,
                    references: linkedTests.missing
                      .map((child) => child.reference)
                      .join(", "),
                  })
                }
              />
            )}
        </>
      )}

      {file.dataType === "GEF-BORE" && (
        <>
          <GefBorePlot
            layers={file.gef.layers}
            columns={file.gef.raw.columns}
            specimens={file.gef.specimens}
            groundwaterLevel={
              file.gef.measurements.groundwaterLevelDuringDrilling?.value ??
              null
            }
            surfaceNap={
              // The NAP toggle needs a NAP surface level (not e.g. Belgian TAW)
              getVerticalDatum(file) === "NAP" ? getSurfaceLevel(file) : null
            }
            baseFilename={baseFilename}
          />
          <SpecimenTable
            specimens={file.gef.specimens}
            remarks={file.gef.specimenRemarks}
          />
        </>
      )}

      {file.dataType === "GEF-DISS" && (
        <DissipationTestPlots
          key={filename}
          tests={[file.test]}
          baseFilename={baseFilename}
          groundwaterDepth={getGroundwaterDepth(file)}
        />
      )}

      <DetailedGefHeaders file={file} files={files} />
    </>
  );
}

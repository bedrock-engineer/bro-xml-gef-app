// gef-parser's submodules build zod schemas when they load, so zod must be
// configured first (see zod-config.ts). Keep this import first.
import "~/util/zod-config";
import { type ReactNode, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { DissipationTestPlots } from "~/components/cpt/dissipation-test-plot";
import {
  type LoadedData,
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
                tests={linkedTests.loaded}
                baseFilename={baseFilename}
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
            specimens={file.gef.processed.specimens}
            groundwaterLevel={
              file.gef.processed.measurements.grondwaterstandTijdensBoren
                ?.value ?? null
            }
            surfaceNap={
              // The NAP toggle needs a NAP surface level (not e.g. Belgian TAW)
              getVerticalDatum(file) === "NAP" ? getSurfaceLevel(file) : null
            }
            baseFilename={baseFilename}
          />
          <SpecimenTable specimens={file.gef.processed.specimens} />
        </>
      )}

      {file.dataType === "GEF-DISS" && (
        <DissipationTestPlots tests={[file.test]} baseFilename={baseFilename} />
      )}

      <DetailedGefHeaders file={file} />
    </>
  );
}

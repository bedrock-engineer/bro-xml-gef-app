import { useTranslation } from "react-i18next";
import {
  CompactHeaderWrapper,
  DepthRow,
  FilenameRow,
  HeaderColumn,
  HeaderRow,
  LocationDisplay,
  SurfaceLevelRow,
  WaterLevelRow,
} from "~/components/compact-header-parts";
import {
  getFileType,
  getFinalDepth,
  getLocation,
  getSurfaceLevel,
  getVerticalDatum,
} from "~/types/bro-data";
import type { GefFile } from "~/types/gef";
import { formatDate } from "~/util/format-date";
import { gefToCsv } from "~/util/gef-csv";
import { CsvDownloadButton } from "~/components/csv-download-button";

interface CompactGefHeaderProps {
  filename: string;
  file: GefFile;
}

/**
 * Summary header of a GEF file, with its data as CSV download. Rows follow
 * the BRO compact headers: who and when on the left, where and how deep on
 * the right.
 */
export function CompactGefHeader({ filename, file }: CompactGefHeaderProps) {
  const { t } = useTranslation();
  const { processed } = file.gef;

  const dataType = {
    "GEF-CPT": t("gefConePenetrationTest"),
    "GEF-BORE": t("gefBorehole"),
    "GEF-DISS": t("gefDissipationTest"),
  }[file.dataType];

  return (
    <CompactHeaderWrapper
      testId={processed.testId ?? null}
      actions={
        <CsvDownloadButton
          filename={filename}
          fileType={getFileType(file)}
          getCsv={() => gefToCsv(file)}
        />
      }
    >
      <HeaderColumn>
        <FilenameRow filename={filename} />
        <HeaderRow
          label={t("projectId")}
          value={processed.projectId}
          copyable
          copyField="project_id"
        />
        <HeaderRow label={t("operator")} value={processed.company?.name} />
        <HeaderRow
          label={t("startDate")}
          value={processed.startDate && formatDate(processed.startDate)}
        />
        <HeaderRow label={t("dataType")} value={dataType} />
      </HeaderColumn>

      <HeaderColumn>
        <LocationDisplay location={getLocation(file)} />
        <SurfaceLevelRow
          offset={getSurfaceLevel(file)}
          datum={getVerticalDatum(file)}
          localReference={file.gef.processed.elevation?.localReference}
        />
        <DepthRow
          label={
            file.dataType === "GEF-BORE" ? t("finalBoreDepth") : t("finalDepth")
          }
          depth={getFinalDepth(file)}
        />
        <TypeSpecificRows file={file} />
      </HeaderColumn>
    </CompactHeaderWrapper>
  );
}

function TypeSpecificRows({ file }: { file: GefFile }) {
  const { t } = useTranslation();

  switch (file.dataType) {
    case "GEF-CPT": {
      // Usually dissipation tests, as separate GEF files
      const linkedFiles = file.gef.headers.CHILD?.length ?? 0;
      return (
        <HeaderRow
          label={t("childGefFiles")}
          value={linkedFiles > 0 ? linkedFiles : null}
        />
      );
    }
    case "GEF-BORE": {
      const { texts, measurements } = file.gef.processed;
      const waterLevel = measurements.grondwaterstandTijdensBoren;
      return (
        <>
          <WaterLevelRow
            level={
              waterLevel && (waterLevel.unit === "m" || !waterLevel.unit)
                ? waterLevel.value
                : null
            }
          />
          <HeaderRow
            label={t("placeName")}
            value={texts.plaatsUitvoering?.value}
          />
          <HeaderRow
            label={t("drillingCompany")}
            value={texts.boorfirma?.value}
          />
        </>
      );
    }
    case "GEF-DISS": {
      return (
        <>
          <HeaderRow
            label={t("parentCpt")}
            value={file.gef.processed.parent?.reference}
          />
          <DepthRow
            label={t("dissipationDepth")}
            depth={file.test.penetrationLength}
          />
        </>
      );
    }
  }
}

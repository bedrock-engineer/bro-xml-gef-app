import { analytics } from "~/util/analytics";
import type { Feature, FeatureCollection } from "geojson";
import { DownloadIcon } from "lucide-react";
import { Button } from "react-aria-components";
import { useTranslation } from "react-i18next";
import type { LoadedData } from "~/types/bro-data";
import {
  getBroId,
  getFileType,
  getFinalDepth,
  getFormat,
  getLocation,
  getQualityRegime,
  getReportDate,
  getSurfaceLevel,
  getVerticalDatum,
} from "~/types/bro-data";
import type { ToWgs84 } from "~/util/coordinates";
import { downloadFile } from "~/util/download";
import { formatDate } from "~/util/format-date";

function createGeoJSON(
  broData: Record<string, LoadedData>,
  toWgs84: ToWgs84,
): FeatureCollection {
  const features: Array<Feature> = [];

  for (const [filename, data] of Object.entries(broData)) {
    const location = getLocation(data);
    if (!location) {
      continue;
    }

    const wgs84 = toWgs84(location);
    if (!wgs84) {
      continue;
    }
    const finalDepth = getFinalDepth(data);
    const reportDate = getReportDate(data);

    features.push({
      type: "Feature" as const,
      geometry: {
        type: "Point" as const,
        coordinates: [wgs84.lon, wgs84.lat],
      },
      properties: {
        filename,
        broId: getBroId(data),
        format: getFormat(data),
        fileType: getFileType(data),
        qualityRegime: getQualityRegime(data),
        reportDate: reportDate ? formatDate(reportDate) : null,
        surfaceElevation: getSurfaceLevel(data),
        verticalDatum: getVerticalDatum(data),
        coordinateSystem: location.epsg,
        easting: location.x,
        northing: location.y,
        finalDepth,
      },
    });
  }

  return {
    type: "FeatureCollection" as const,
    features,
  };
}

/** Builds and downloads the GeoJSON; returns the number of located points. */
async function downloadAsGeoJSON(
  broData: Record<string, LoadedData>,
): Promise<number> {
  // proj4 loads on demand: nothing else on first load needs it
  const { toWgs84 } = await import("~/util/coordinates");
  const geojson = createGeoJSON(broData, toWgs84);
  const geojsonString = JSON.stringify(geojson, null, 2);
  downloadFile(geojsonString, "bro-locations.geojson", "application/geo+json");
  return geojson.features.length;
}

interface DownloadGeoJSONButtonProps {
  broData: Record<string, LoadedData>;
}

export function DownloadGeoJSONButton({ broData }: DownloadGeoJSONButtonProps) {
  const { t } = useTranslation();

  return (
    <Button
      className="button mbs-2 ms-auto"
      onPress={() => {
        const files = Object.values(broData);
        downloadAsGeoJSON(broData)
          .then((locationCount) => {
            analytics.capture("locations_geojson_downloaded", {
              file_count: files.length,
              location_count: locationCount,
              file_types: [...new Set(files.map((file) => getFileType(file)))],
            });
          })
          .catch((error: unknown) => {
            console.error("GeoJSON download failed:", error);
          });
      }}
      isDisabled={Object.keys(broData).length === 0}
    >
      {t("downloadLocationsGeoJson")} <DownloadIcon size={14} />{" "}
    </Button>
  );
}

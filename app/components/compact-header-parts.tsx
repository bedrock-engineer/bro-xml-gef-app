import type { Location } from "@bedrock-engineer/bro-xml-parser";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  getCoordSystemName,
  normalizeEpsg,
  useToWgs84,
} from "~/util/coordinates";
import { bronhouderNames } from "~/util/bronhouders-data";
import { formatMetres } from "~/util/format";
import { formatDate, knownDate } from "~/util/format-date";
import { CopyButton } from "./copy-button";

interface CompactHeaderWrapperProps {
  testId: string | null;
  children: ReactNode;
  /** Buttons below the summary, e.g. data downloads */
  actions?: ReactNode;
}

export function CompactHeaderWrapper({
  testId,
  children,
  actions,
}: CompactHeaderWrapperProps) {
  const { t } = useTranslation();

  return (
    <div className="bg-gray-1 border border-gray-5 rounded-sm p-4 mbe-6">
      {/* The object's name heads the detail column; card titles are h3 */}
      <div className="flex items-center gap-1 mbe-3">
        <h2 className="heading-4">{testId ?? t("unknownTest")}</h2>
        {testId && (
          <CopyButton value={testId} label={t("copyTestId")} field="test_id" />
        )}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-sm">
        {children}
      </div>
      {actions && <div className="flex flex-wrap gap-2 mbs-4">{actions}</div>}
    </div>
  );
}

interface HeaderColumnProps {
  children: ReactNode;
}

export function HeaderColumn({ children }: HeaderColumnProps) {
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 items-baseline">
      {children}
    </dl>
  );
}

interface HeaderRowProps {
  label: string;
  value: string | number | null | undefined;
  copyable?: boolean;
  copyLabel?: string;
  /** Analytics name for the copy button; required when copyable. */
  copyField?: string;
}

export function HeaderRow({
  label,
  value,
  copyable,
  copyLabel,
  copyField = "other",
}: HeaderRowProps) {
  if (value === null || value === undefined) {
    return null;
  }

  return (
    <>
      <dt className="text-gray-11">{label}</dt>
      <dd className={copyable ? "flex items-center gap-1" : undefined}>
        {value}
        {copyable && (
          <CopyButton
            value={value}
            label={copyLabel ?? label}
            field={copyField}
          />
        )}
      </dd>
    </>
  );
}

/**
 * Filename row
 */
interface FilenameRowProps {
  filename: string;
}

export function FilenameRow({ filename }: FilenameRowProps) {
  const { t } = useTranslation();
  return (
    <>
      <dt className="text-gray-11">{t("filename")}</dt>
      <dd className="font-medium break-all">{filename}</dd>
    </>
  );
}

/**
 * BRO ID row with copy button
 */
interface BroIdRowProps {
  broId: string | null | undefined;
}

export function BroIdRow({ broId }: BroIdRowProps) {
  const { t } = useTranslation();

  if (!broId) {
    return null;
  }

  return (
    <>
      <dt className="text-gray-11">BRO ID</dt>
      <dd className="flex items-center gap-1">
        {broId}
        <CopyButton value={broId} label={t("copyBroId")} field="bro_id" />
      </dd>
    </>
  );
}

interface QualityRegimeRowProps {
  qualityRegime: string | null | undefined;
}

export function QualityRegimeRow({ qualityRegime }: QualityRegimeRowProps) {
  const { t } = useTranslation();

  if (!qualityRegime) {
    return null;
  }

  return (
    <>
      <dt className="text-gray-11">{t("qualityRegime")}</dt>
      <dd>{qualityRegime}</dd>
    </>
  );
}

interface KvkPartyRowProps {
  label: string;
  kvkNumber: string | null | undefined;
}

/** Organization identified by KvK number, shown by name when known. */
function KvkPartyRow({ label, kvkNumber }: KvkPartyRowProps) {
  if (!kvkNumber) {
    return null;
  }

  const name = bronhouderNames[kvkNumber];

  return (
    <>
      <dt className="text-gray-11">{label}</dt>
      <dd>
        {name ?? kvkNumber}
        {name && (
          <span className="text-gray-9 text-sm"> (KvK {kvkNumber})</span>
        )}
      </dd>
    </>
  );
}

interface KvkNumberProps {
  kvkNumber: string | null | undefined;
}

export function BronhouderRow({ kvkNumber }: KvkNumberProps) {
  const { t } = useTranslation();
  return <KvkPartyRow label={t("bronhouder")} kvkNumber={kvkNumber} />;
}

export function OperatorRow({ kvkNumber }: KvkNumberProps) {
  const { t } = useTranslation();
  return <KvkPartyRow label={t("operator")} kvkNumber={kvkNumber} />;
}

interface ReportDateRowProps {
  /** A BRO date, which can give the reason it is unknown instead */
  date: string | { voidReason: string } | null | undefined;
}

export function ReportDateRow({ date: value }: ReportDateRowProps) {
  const { t } = useTranslation();
  const date = knownDate(value);

  if (!date) {
    return null;
  }

  return (
    <>
      <dt className="text-gray-11">{t("reportDate")}</dt>
      <dd>{formatDate(date)}</dd>
    </>
  );
}

interface LocationDisplayProps {
  location: Location | null | undefined;
}

export function LocationDisplay({ location }: LocationDisplayProps) {
  const { t } = useTranslation();
  // Re-renders once the RDNAPTRANS datum grid activates, so the WGS84
  // digits upgrade from ~0.5 m to cm accuracy.
  const toWgs84 = useToWgs84();

  if (!location) {
    return null;
  }

  const coordSystem = getCoordSystemName(location.epsg);
  const epsgCode = normalizeEpsg(location.epsg);
  const wgs84 = toWgs84(location);
  const originalCoords = `${location.x.toFixed(2)}, ${location.y.toFixed(2)}`;

  return (
    <>
      <dt className="text-gray-11">{t("locationLabel")}</dt>
      <dd>
        <div>
          <span className="font-semibold">{coordSystem}</span>
          <span className="text-gray-9 text-sm"> (EPSG:{epsgCode})</span>
        </div>
        <div className="flex items-center gap-1">
          {originalCoords}
          <CopyButton
            value={originalCoords}
            label={t("copyCoordinates")}
            field="coordinates"
          />
        </div>

        {wgs84 && (
          <>
            <div className="mbs-2">
              <span className="font-semibold">WGS84</span>
              <span className="text-gray-9 text-sm"> (EPSG:4326)</span>
            </div>
            <div className="flex items-center gap-1">
              {wgs84.lat.toFixed(6)}, {wgs84.lon.toFixed(6)}
              <CopyButton
                value={`${wgs84.lat.toFixed(6)}, ${wgs84.lon.toFixed(6)}`}
                label={t("copyWgs84")}
                field="coordinates_wgs84"
              />
            </div>
          </>
        )}
      </dd>
    </>
  );
}

interface SurfaceLevelRowProps {
  /** In metres */
  offset: number | null;
  datum: string | null | undefined;
  /** The file's own reference level, for heights without a standard datum */
  localReference?: string | undefined;
}

export function SurfaceLevelRow({
  offset,
  datum,
  localReference,
}: SurfaceLevelRowProps) {
  const { t } = useTranslation();

  if (offset === null) {
    return null;
  }

  return (
    <>
      <dt className="text-gray-11">{t("surfaceLevel")}</dt>
      <dd>
        {formatMetres(offset, 2)} {datum?.toLocaleUpperCase() ?? ""}
        {localReference && (
          <span className="text-gray-11"> ({localReference})</span>
        )}
      </dd>
    </>
  );
}

interface WaterLevelRowProps {
  /** In metres */
  level: number | null;
}

export function WaterLevelRow({ level }: WaterLevelRowProps) {
  const { t } = useTranslation();

  if (level === null) {
    return null;
  }

  return (
    <>
      <dt className="text-gray-11">{t("waterLevel")}</dt>
      <dd className="flex items-center gap-1">
        {formatMetres(level, 2)}
        <CopyButton
          value={level.toFixed(2)}
          label={t("copyWaterLevel")}
          field="water_level"
        />
      </dd>
    </>
  );
}

interface DepthRowProps {
  label: string;
  /** In metres */
  depth: number | null;
}

export function DepthRow({ label, depth }: DepthRowProps) {
  if (depth === null) {
    return null;
  }

  return (
    <>
      <dt className="text-gray-11">{label}</dt>
      <dd>{formatMetres(depth, 2)}</dd>
    </>
  );
}
